// Cookieless, first-party visit counting. Sends one small beacon per page view to our own /api/v/ (no third
// party, nothing stored in the browser). Visitors with Global Privacy Control or Do Not Track on are not counted.
// What is collected and why: privacy policy sections 5, 10 and 13.
const ENDPOINT = '/api/v/';
const optedOut = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1';
const live = /(^|\.)zephyrconsulting\.co\.za$/.test(location.hostname);

function send(data) {
  if (optedOut || !live) return;
  const body = JSON.stringify(data);
  try {
    if (navigator.sendBeacon?.(ENDPOINT, new Blob([body], { type: 'text/plain' }))) return;
  } catch { /* fall through */ }
  fetch(ENDPOINT, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'text/plain' } }).catch(() => {});
}

/** Record a goal: 'contact_submit' or 'app_download'. */
export function track(name) {
  send({ e: name, p: location.pathname });
}

function pageview() {
  const q = new URLSearchParams(location.search);
  const u = {};
  for (const k of ['source', 'medium', 'campaign']) if (q.get(`utm_${k}`)) u[k] = q.get(`utm_${k}`);
  send({ p: location.pathname, r: document.referrer || '', w: window.innerWidth, u });
}

// Count pages opened in a background tab only once they are actually seen.
if (document.visibilityState === 'prerender' || document.visibilityState === 'hidden') {
  const onShow = () => { if (document.visibilityState === 'visible') { document.removeEventListener('visibilitychange', onShow); pageview(); } };
  document.addEventListener('visibilitychange', onShow);
} else {
  pageview();
}
