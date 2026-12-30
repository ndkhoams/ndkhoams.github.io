#!/bin/sh
set -eu
# npm install --no-save --no-package-lock tailwindcss@3.4.17 esbuild@0.28.2
export PATH="./node_modules/.bin:$PATH"
set -- js/engines.js js/player.js js/channels.js js/timeline.js js/sports.js js/multistream.js js/tv-ui.js js/app.js
cat "$@" | esbuild --target=chrome63 --minify > js/tv.min.js
# Gộp CSS và hạ cú pháp (inset, ...) để Chromium 69 trên TV đọc được.
{ cat css/base-compat.css; tailwindcss --content "index.html,$(echo "$*" | tr ' ' ',')" --minify; cat css/strand.css css/tv.css; } \
  | esbuild --loader=css --target=chrome63,safari12 --minify | node split-fullscreen.cjs > css/app.min.css
