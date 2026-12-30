// Share in-flight downloads between the main player and all four slots.
const engineURLs = {
  Hls: 'lib/hls.min.js',
  shaka: 'lib/shaka-player.compiled.js',
  mpegts: 'lib/mpegts.js'
};
const downloads = {};
function loadEngine(name) {
  if (!downloads[name]) {
    downloads[name] = new Promise(resolve => {
      const script = document.createElement('script');
      script.src = engineURLs[name];
      script.onload = script.onerror = () => {
        if (!window[name]) {
          delete downloads[name]; // Allow retry on the next selection.
          script.remove();
        }
        resolve(); // Existing support checks handle native fallback.
      };
      document.head.appendChild(script);
    });
  }
  return downloads[name];
}
