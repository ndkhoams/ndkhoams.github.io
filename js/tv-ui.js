/**
 * TV Play — điều khiển bằng remote (D-pad) cho Smart TV.
 * Chỉ chạy khi <html> có class "tv" (đoạn nhận diện nằm đầu index.html).
 * Phím Samsung: 10009 Back, 427/428 kênh +/-, 65376/65385 đóng bàn phím ảo.
 */
class TvUI {
  constructor() {
    this.cur = null;        // phần tử đang focus
    this.root = null;       // vùng đang giữ focus
    this.openers = [];      // nơi quay về khi đóng từng lớp
    this.lastSide = null;   // mục cuối cùng ở cột phải
    this.playing = null;    // mục đã bấm phát, bấm OK lần nữa thì toàn màn hình
    this.lastMove = 0;
    this.held = null;       // phím mũi tên đang giữ
    this.heldAt = 0;
    this.poppedAt = 0;
    this.closedAt = 0;

    document.body.insertAdjacentHTML('beforeend',
      '<div id="tvHint"><span><b>OK</b>Chọn</span><span><b>OK lần nữa</b>Toàn màn hình</span><span><b>Back</b>Quay lại</span></div>');
    // Nằm trong playerSection để vẫn thấy khi chỉ phần này phủ màn hình.
    document.getElementById('playerSection').insertAdjacentHTML('beforeend', '<div id="tvToast"></div>');

    document.body.insertAdjacentHTML('beforeend',
      '<div id="tvExit" class="hidden"><div><p>Thoát TV Play?</p>' +
      '<button onclick="tvUI.exitApp()">Thoát</button><button onclick="tvUI.closeExit()">Ở lại</button></div></div>');

    this.wrapManagers();
    this.registerKeys();
    if (window.tizen) this.followTv();
    window.addEventListener('keydown', e => this.onKey(e), true);
    window.addEventListener('keyup', () => { this.held = null; }, true);
    window.addEventListener('blur', () => { this.held = null; });
    window.addEventListener('popstate', () => this.onPop());
    document.addEventListener('mousemove', e => this.onMouse(e));
    const onFs = () => {
      const on = !!(document.fullscreenElement || document.webkitFullscreenElement);
      if (this.nativeFs && !on) this.exitFull();
      this.nativeFs = on;
    };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    // Danh sách tự vẽ lại (3 phút một lần, khi lịch tải xong): giữ focus ở chỗ cũ.
    new MutationObserver(() => this.sync()).observe(document.body, { childList: true, subtree: true });
    this.sync();
  }

  get full() { return document.body.classList.contains('tv-full'); }
  get multi() { return window.multiStreamManager.isActive; }

  registerKeys() {
    try {
      ['ChannelUp', 'ChannelDown', 'MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaStop']
        .forEach(k => window.tizen.tvinputdevice.registerKey(k));
    } catch (e) { /* Trình duyệt thường không có API này. */ }
  }

  wrapManagers() {
    const player = window.player;
    const play = player.playStream.bind(player);
    player.playStream = (url, info) => { this.lastStream = [url, info]; this.playCount = (this.playCount || 0) + 1; return play(url, info); };
    player.toggleFullscreen = () => (this.full ? this.exitFull() : this.enterFull());

    const multi = window.multiStreamManager;
    const enter = multi.enterMultiView.bind(multi);
    multi.enterMultiView = () => { enter(); multi.toggleWindowFill(true); };
  }

  // ---------- Vùng focus ----------
  layer() {
    return ['tvExit', 'mixedContentNotice', 'msSelectorModal', 'settingsModal', 'categoryDropdownMenu', 'timelineCategoryDropdownMenu', 'ytSettingsMenu']
      .map(id => document.getElementById(id))
      .find(el => el && this.visible(el)) || null;
  }

  findRoot() {
    const layer = this.layer();
    if (layer) return layer;
    if (this.full) return document.getElementById('ytControlBar');
    if (this.multi) return document.getElementById('multiViewSection');
    return document.body;
  }

  visible(el) {
    return el.isConnected && el.getClientRects().length > 0;
  }

  items(root = this.root) {
    const all = root.querySelectorAll('button, a[href], input:not([type="file"]):not([type="range"]), [onclick], #playerSection');
    return Array.prototype.filter.call(all, el => {
      if (el.disabled || !this.visible(el)) return false;
      const click = el.getAttribute('onclick') || '';
      if (click.startsWith('event.stopPropagation()') && el.tagName === 'DIV') return false;
      if (el.classList.contains('inset-0')) return false; // nền mờ của hộp thoại
      return root !== document.body || el.id === 'playerSection' || !el.closest('#playerSection');
    });
  }

  // Dấu nhận dạng còn đúng sau khi innerHTML được vẽ lại.
  sign(el) {
    const match = el.closest('[data-match]');
    let id = el.id || el.getAttribute('onclick') || el.textContent.trim();
    if (match) id = id.replace(/\(\d+/, '('); // số thứ tự trận đổi được, tên trận thì không
    return [id, match ? match.dataset.match : ''];
  }

  find(sign) {
    if (!sign) return null;
    const list = this.items();
    // Trận đấu nhận theo tên, vì số thứ tự có thể đổi sau khi làm mới.
    const inMatch = sign[1] && list.filter(el => this.sign(el)[1] === sign[1]);
    if (inMatch && inMatch.length) {
      return inMatch.find(el => this.sign(el)[0] === sign[0]) || inMatch[0];
    }
    return list.find(el => { const s = this.sign(el); return s[0] === sign[0] && !s[1] === !sign[1]; }) || null;
  }

  firstIn(root) {
    if (root === document.body) return this.activeTab();
    if (root.id === 'ytControlBar') return document.getElementById('ytPlayBtn');
    const list = this.items(root);
    if (root.id === 'msSelectorModal') return list.find(el => el.closest('#msItemsList')) || list[0];
    if (root.id === 'settingsModal') return list.find(el => el.closest('#savedPlaylistsList')) || list[0];
    if (root.id === 'multiViewSection') return list.find(el => el.closest('.ms-frame')) || list[0];
    if (root.id === 'ytSettingsMenu') return list[1] || list[0]; // bỏ qua nút ✕
    return list.find(el => /(^|\s)bg-white\/(15|20)(\s|$)/.test(el.className)) || list[0];
  }

  activeTab() {
    return document.querySelector('[id^="side-tab-"].bg-white\\/20') || document.getElementById('side-tab-sports');
  }

  // Đưa focus về trạng thái hợp lệ sau mọi thay đổi giao diện.
  sync() {
    const root = this.findRoot();
    if (root !== this.root) {
      const known = this.openers.findIndex(o => o.root === root);
      const back = known >= 0 ? this.openers[known].sign : null;
      if (known >= 0) this.openers.length = known;
      else if (this.root) this.openers.push({ root: this.root, sign: this.curSign });
      this.root = root;
      if (root !== document.body) this.guardHistory();
      if (this.full && !this.layer() && !this.hudOn()) return this.clear();
      return this.focus(this.find(back) || this.firstIn(root));
    }
    if (!this.cur) return;
    if (!this.visible(this.cur) || !root.contains(this.cur)) {
      const next = this.find(this.curSign) || this.nearest(this.curRect) || this.firstIn(root);
      if (next) this.focus(next); else this.clear();
    } else if (!this.cur.classList.contains('tv-focus')) {
      this.cur.classList.add('tv-focus'); // switchTab ghi đè className
    }
  }

  nearest(rect) {
    if (!rect) return null;
    let best = null, min = Infinity;
    this.items().forEach(el => {
      const r = el.getBoundingClientRect();
      const d = Math.abs(r.top - rect.top) + Math.abs(r.left - rect.left);
      if (d < min) { min = d; best = el; }
    });
    return best;
  }

  clear() {
    if (this.cur) {
      this.cur.classList.remove('tv-focus');
      this.cur.blur();
    }
    this.cur = null;
  }

  focus(el, scroll = true) {
    if (!el) return;
    if (this.cur && this.cur !== el) this.cur.classList.remove('tv-focus');
    this.cur = el;
    if (el.tagName === 'INPUT') el.readOnly = true; // chỉ mở bàn phím ảo khi bấm OK
    else if (!el.hasAttribute('tabindex') && el.tagName !== 'BUTTON' && el.tagName !== 'A') el.tabIndex = -1;
    // Đứng ở khung phát: thu gọn danh sách. Duyệt: danh sách phủ lên mép video.
    document.body.classList.toggle('tv-watch', el.id === 'playerSection');
    el.classList.add('tv-focus');
    el.focus({ preventScroll: true });
    if (el.classList.contains('channel-row')) this.loadMoreRows(el);
    if (scroll) this.reveal(el);
    this.curSign = this.sign(el);
    this.curRect = el.getBoundingClientRect();
    if (el.closest('#sidebarStickyWrapper')) this.lastSide = this.curSign;
  }

  loadMoreRows(row) {
    let next = row;
    for (let i = 0; i < 8 && next; i++) next = next.nextElementSibling;
    if (!next) window.channelManager.renderMoreRows();
  }

  reveal(el) {
    const box = el.closest('#sidebarContentScroll, .overflow-y-auto');
    if (!box || box === el) return;
    const r = this.rect(el), b = box.getBoundingClientRect();
    // Giữ mục đang chọn ở khoảng 1/3 khung để luôn thấy mục kế tiếp.
    box.scrollTop += r.top - b.top - (b.height - (r.bottom - r.top)) / 3;
  }

  // ---------- Di chuyển theo không gian ----------
  // Thẻ trận đấu chứa nút luồng: chỉ tính phần phía trên các nút.
  rect(el) {
    const r = el.getBoundingClientRect();
    let bottom = r.bottom;
    if (el.tagName === 'DIV' && el.id !== 'playerSection') {
      const inner = el.querySelector('button, [onclick]:not([onclick^="event.stop"])');
      if (inner && this.visible(inner)) bottom = Math.max(r.top + 1, inner.getBoundingClientRect().top);
    }
    return { left: r.left, right: r.right, top: r.top, bottom };
  }

  move(dir) {
    if (!this.cur) return this.focus(this.firstIn(this.root));
    if (dir === 'Right' && this.cur.id === 'playerSection') {
      const side = this.find(this.lastSide);
      if (side) return this.focus(side);
    }
    const vertical = dir === 'Up' || dir === 'Down';
    const sign = dir === 'Down' || dir === 'Right' ? 1 : -1;
    const [a, b, c, d] = vertical ? ['top', 'bottom', 'left', 'right'] : ['left', 'right', 'top', 'bottom'];
    const from = this.rect(this.cur);
    // Mục đã cuộn khuất không phải đích đến khi đang đứng ngoài danh sách.
    const list = document.getElementById('sidebarContentScroll');
    const view = list.contains(this.cur) ? null : list.getBoundingClientRect();
    let best = null, min = Infinity;
    this.items().forEach(el => {
      if (el === this.cur) return;
      const r = this.rect(el);
      if (view && list.contains(el) && (r.bottom <= view.top || r.top >= view.bottom)) return;
      const ahead = sign > 0 ? r[a] - from[b] : from[a] - r[b];
      if (ahead < -4) return;
      const side = Math.max(0, r[c] - from[d], from[c] - r[d]);
      if (!vertical && side > 0) return; // trái/phải chỉ đi trong cùng hàng
      const drift = Math.abs(r[c] + r[d] - from[c] - from[d]) / 2;
      const score = Math.max(0, ahead) + side * 4 + drift * 0.1;
      if (score < min) { min = score; best = el; }
    });
    if (!best && dir === 'Left' && this.cur.closest('#sidebarStickyWrapper')) best = document.getElementById('playerSection');
    this.focus(best);
  }

  // ---------- Phím ----------
  onKey(e) {
    const code = e.keyCode;
    const arrow = { 37: 'Left', 38: 'Up', 39: 'Right', 40: 'Down' }[code];
    const editing = this.cur && this.cur.tagName === 'INPUT' && !this.cur.readOnly;
    const isBack = code === 10009 || code === 27;

    if (editing) {
      if (!(isBack || code === 13 || code === 65376 || code === 65385 || arrow === 'Up' || arrow === 'Down')) return;
      this.cur.readOnly = true;
      if (!arrow) return this.take(e);
    }

    if (arrow) {
      this.take(e);
      const now = performance.now();
      if (this.held !== arrow) {
        this.held = arrow;
        this.heldAt = now;
      } else if (now - this.lastMove < 150) {
        return;
      }
      this.lastMove = now;
      this.onArrow(arrow, now - this.heldAt > 600);
    } else if (code === 13) {
      this.take(e);
      if (!e.repeat) this.onOk();
    } else if (isBack) {
      if (performance.now() - this.poppedAt < 300 || this.back()) this.take(e);
      this.closedAt = performance.now();
    } else if (code === 427 || code === 428) {
      this.take(e);
      if (!this.multi) this.zap(code === 427 ? 1 : -1);
    } else if ([415, 19, 413, 10252].includes(code)) {
      this.take(e);
      const paused = window.player.video.paused;
      if (code === 10252 || (code === 415) === paused) window.player.togglePlay();
    } else {
      return;
    }
    this.sync();
  }

  take(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  onArrow(dir, fast) {
    if (this.full && !this.layer()) {
      if (dir === 'Up' || dir === 'Down') return this.zap(dir === 'Down' ? 1 : -1);
      if (!this.hudOn()) return this.showHud();
      window.player.showHUD();
    }
    if (!(fast && this.jump(dir))) this.move(dir);
  }

  // Giữ phím quá 600 ms: nhảy 5 hàng một lần trong danh sách kênh.
  jump(dir) {
    const next = { Up: 'previousElementSibling', Down: 'nextElementSibling' }[dir];
    if (!next || !this.cur || !this.cur.classList.contains('channel-row')) return false;
    let row = this.cur;
    for (let i = 0; i < 5 && row[next]; i++) row = row[next];
    if (row === this.cur) return false;
    this.focus(row);
    return true;
  }

  onOk() {
    if (this.full && !this.layer()) {
      if (!this.hudOn() || !this.cur) return this.showHud();
      window.player.showHUD();
    }
    const el = this.cur;
    if (!el) return;
    if (el.id === 'playerSection') return this.enterFull();
    if (el.tagName === 'INPUT') {
      el.readOnly = false;
      el.blur();
      el.focus();
      return;
    }
    const id = this.sign(el).join('|');
    if (this.playing === id && !this.multi) return this.enterFull();
    const before = this.playCount;
    el.click();
    if (this.playCount !== before) this.playing = id;
  }

  back() {
    const layer = this.layer();
    if (layer) {
      const close = {
        tvExit: () => this.closeExit(),
        mixedContentNotice: () => layer.remove(),
        msSelectorModal: () => window.multiStreamManager.closeSelector(),
        settingsModal: () => window.closeSettingsModal(),
        categoryDropdownMenu: () => window.channelManager.closeCategoryDropdown(),
        timelineCategoryDropdownMenu: () => window.timelineManager.closeCategoryDropdown(),
        ytSettingsMenu: () => window.player.toggleSettingsMenu()
      };
      close[layer.id]();
    } else if (this.full) {
      this.exitFull();
    } else if (this.multi) {
      window.multiStreamManager.exitMultiView();
    } else if (this.cur && this.cur.closest('#sidebarContentScroll')) {
      this.focus(this.activeTab());
    } else {
      if (!window.tizen) return false; // trình duyệt tự xử lý
      document.getElementById('tvExit').classList.remove('hidden');
    }
    return true;
  }

  closeExit() {
    document.getElementById('tvExit').classList.add('hidden');
  }

  exitApp() {
    window.tizen.application.getCurrentApplication().exit();
  }

  // Ứng dụng Tizen: nhả luồng khi bị ẩn (bấm Home), mở lại khi quay về; chặn màn hình chờ khi đang phát.
  followTv() {
    const player = window.player, multi = window.multiStreamManager;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        clearTimeout(this.zapTimer);
        this.zapTo = undefined;
        this.resume = [].filter.call(document.querySelectorAll('video'), v => !v.paused);
        this.resume.forEach(v => v.pause());
        if (player.hls) player.hls.stopLoad();
        if (player.mpegtsPlayer) player.mpegtsPlayer.unload();
        Object.keys(multi.slots).forEach(i => multi.slots[i].hls && multi.slots[i].hls.stopLoad());
      } else if (this.resume) {
        Object.keys(multi.slots).forEach(i => multi.slots[i].hls && multi.slots[i].hls.startLoad(-1));
        this.resume.forEach(v => {
          if (v === player.video) player.playStream(...this.lastStream);
          else v.play().catch(() => {});
        });
        // Kênh đang tạm dừng: nối lại phần tải để bấm Phát là chạy tiếp.
        if (!this.resume.includes(player.video)) {
          if (player.hls) player.hls.startLoad(-1);
          if (player.mpegtsPlayer) player.mpegtsPlayer.load();
        }
        this.resume = null;
      }
    });
    const saver = () => {
      try {
        const busy = [].some.call(document.querySelectorAll('video'), v => !v.paused);
        const state = window.webapis.appcommon.AppCommonScreenSaverState;
        window.webapis.appcommon.setScreenSaver(busy ? state.SCREEN_SAVER_OFF : state.SCREEN_SAVER_ON);
      } catch (e) { /* Máy không có webapis. */ }
    };
    ['playing', 'pause', 'emptied'].forEach(n => document.addEventListener(n, saver, true));
  }

  // Một số trình duyệt TV biến Back thành history.back() thay vì gửi phím.
  guardHistory() {
    if (!history.state || !history.state.tv) history.pushState({ tv: 1 }, '');
  }

  onPop() {
    this.poppedAt = performance.now();
    if (this.poppedAt - this.closedAt < 300) return;
    if (this.back()) this.sync();
    if (this.root !== document.body) this.guardHistory();
  }

  onMouse(e) {
    if (e.screenX === this.mx && e.screenY === this.my) return;
    this.mx = e.screenX;
    this.my = e.screenY;
    const el = e.target.closest && e.target.closest('button, a[href], input, [onclick], #playerSection');
    if (el && el !== this.cur && this.items().includes(el)) this.focus(el, false);
  }

  // ---------- Toàn màn hình ----------
  hudOn() {
    return !document.getElementById('playerHUDOverlay').classList.contains('player-hud-hidden');
  }

  showHud() {
    window.player.showHUD();
    this.focus(document.getElementById('ytPlayBtn'));
  }

  enterFull() {
    if (this.full || this.multi) return;
    document.body.classList.add('tv-full');
    document.getElementById('playerHUDOverlay').classList.add('player-hud-hidden');
    window.player.updateFullscreenIcon(true);
    const el = document.documentElement;
    const ask = el.requestFullscreen || el.webkitRequestFullscreen;
    try {
      const p = ask && ask.call(el);
      if (p && p.catch) p.catch(() => {}); // CSS đã phủ kín, API chỉ ẩn thanh trình duyệt
    } catch (e) { /* như trên */ }
    this.toast('▲▼ Đổi kênh · OK Điều khiển · Back Thoát');
    this.sync();
  }

  exitFull() {
    if (!this.full) return;
    document.body.classList.remove('tv-full');
    document.getElementById('ytSettingsMenu').classList.add('hidden');
    window.player.updateFullscreenIcon(false);
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else if (document.webkitFullscreenElement) document.webkitExitFullscreen();
    this.sync();
  }

  toast(text) {
    const el = document.getElementById('tvToast');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('show'), 3000);
  }

  // Lướt nhanh qua nhiều kênh: hiện tên ngay, chỉ mở luồng khi dừng tay 350 ms.
  zap(step) {
    const cm = window.channelManager;
    const n = cm.channels.length;
    if (!n) return;
    const at = this.zapTo === undefined ? cm.currentIndex : this.zapTo;
    this.zapTo = (at + step + n) % n;
    const ch = cm.channels[this.zapTo];
    this.toast(`${this.zapTo + 1}  ${ch.name}`);
    clearTimeout(this.zapTimer);
    this.zapTimer = setTimeout(() => {
      this.zapTo = undefined;
      cm.selectChannel(ch.id, true);
      this.playing = `window.channelManager.selectChannel(${ch.id}, true)|`;
    }, 350);
  }
}
