#!/usr/bin/env python3
"""Đóng gói TV Play thành .wgt CHƯA KÝ. Ở gốc repo, sau build.sh:
npm install --no-save --no-package-lock hls.js@1.7.5 mpegts.js@1.7.3 shaka-player@4.7.11
python3 pack-wgt.py <tệp ra.wgt>"""
import sys, zipfile, xml.dom.minidom
N = 'node_modules/'
files = [('config.xml', 'config.xml'), ('icon.png', 'icons/icon-512.png'), ('index.html', 'index.html'),
         ('css/app.min.css', 'css/app.min.css'), ('js/tv.min.js', 'js/tv.min.js'),
         ('icons/favicon.png', 'icons/favicon.png'), ('icons/apple-touch-icon.png', 'icons/apple-touch-icon.png'),
         ('lib/hls.min.js', N + 'hls.js/dist/hls.min.js'), ('lib/hls.LICENSE.txt', N + 'hls.js/LICENSE'),
         ('lib/mpegts.js', N + 'mpegts.js/dist/mpegts.js'), ('lib/mpegts.LICENSE.txt', N + 'mpegts.js/LICENSE'),
         ('lib/shaka-player.compiled.js', N + 'shaka-player/dist/shaka-player.compiled.js'), ('lib/shaka.LICENSE.txt', N + 'shaka-player/LICENSE')]
xml.dom.minidom.parse('config.xml')
with zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for name, src in files:
        info = zipfile.ZipInfo(name, (2026, 12, 30, 0, 0, 0))  # mốc cố định để build lại ra đúng từng byte
        info.compress_type = zipfile.ZIP_DEFLATED
        info.external_attr = 0o644 << 16
        z.writestr(info, open(src, 'rb').read())
