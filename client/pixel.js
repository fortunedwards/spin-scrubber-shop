const id = import.meta.env.VITE_META_PIXEL_ID;

// Loads the Meta Pixel only when an ID is set in .env
export function startPixel() {
  if (!id || window.fbq) return;
  const fbq = (...args) => (fbq.callMethod ? fbq.callMethod(...args) : fbq.queue.push(args));
  Object.assign(fbq, { push: fbq, loaded: true, version: '2.0', queue: [] });
  window.fbq = window._fbq = fbq;
  const script = document.createElement('script');
  script.async = true;
  script.src = 'https://connect.facebook.net/en_US/fbevents.js';
  document.head.appendChild(script);
  window.fbq('init', id);
  window.fbq('track', 'PageView');
}

export const track = (event, data) => window.fbq?.('track', event, data);
