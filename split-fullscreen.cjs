// Chromium 69 chưa biết :fullscreen và bỏ cả luật nếu nó nằm chung danh sách selector.
// Tách selector có :fullscreen thành luật riêng.
const postcss = require('postcss');
const css = postcss.parse(require('fs').readFileSync(0, 'utf8'));
css.walkRules(rule => {
  const fs = rule.selectors.filter(s => s.includes(':fullscreen'));
  const rest = rule.selectors.filter(s => !s.includes(':fullscreen'));
  if (!fs.length || !rest.length) return;
  // :-webkit-full-screen cũng tách riêng để engine bỏ tiền tố này không mất phần còn lại.
  const prefixed = rest.filter(s => s.includes(':-webkit-full-screen'));
  const plain = rest.filter(s => !s.includes(':-webkit-full-screen'));
  [fs, prefixed, plain].filter(g => g.length).forEach(g => rule.before(rule.clone({ selectors: g })));
  rule.remove();
});
process.stdout.write(css.toString());
