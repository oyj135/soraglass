import { onPageDispose, pageInterval, pageOn, pageTimeout } from './lifecycle';

let previousPage: string | null = null;

/** Categorize in memory; raw referring URLs are never sent or stored. */
function source(referrer: string): string {
  if (!referrer) return 'direct';
  try {
    const ref = new URL(referrer);
    if (ref.origin === location.origin) return 'internal';
    const host = ref.hostname.toLowerCase();
    if (/(^|\.)(google\.[a-z.]+|bing\.com|baidu\.com|sogou\.com|so\.com|duckduckgo\.com)$/.test(host)) return 'search';
    if (/(^|\.)(weibo\.(com|cn)|zhihu\.com|xiaohongshu\.com|douyin\.com|bilibili\.com|twitter\.com|x\.com|facebook\.com|instagram\.com|t\.co)$/.test(host)) return 'social';
    return 'other';
  } catch { return 'direct'; }
}

/** Once per mounted page (including PJAX), with cumulative visible article time. */
export function initAnalytics(): void {
  const cfg = window.SG?.analytics;
  const referrer = previousPage ?? document.referrer;
  previousPage = location.href;
  const privacy = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (!cfg?.enabled || navigator.doNotTrack === '1' || privacy.globalPrivacyControl || !globalThis.crypto?.getRandomValues) return;
  let endpoint: URL;
  try { endpoint = new URL(cfg.endpoint, location.href); } catch { return; }
  if (endpoint.origin !== location.origin) return;
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const page = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  const cid = Number.isSafeInteger(cfg.cid) && cfg.cid > 0 ? cfg.cid : 0;
  let day: string | null = null;
  let visibleSince = document.visibilityState === 'visible' ? performance.now() : null;
  let elapsed = 0;
  let lastSent = 0;
  let disposed = false;
  const post = (body: Record<string, unknown>): Promise<Response> => fetch(endpoint, {
    method: 'POST', credentials: 'same-origin', keepalive: true, referrerPolicy: 'no-referrer',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, page, cid }),
  });
  const accumulate = (): void => {
    const now = performance.now();
    if (visibleSince !== null) elapsed = Math.min(1800000, elapsed + Math.max(0, now - visibleSince));
    visibleSince = !disposed && document.visibilityState === 'visible' ? now : null;
  };
  const flush = (): void => {
    accumulate();
    const seconds = Math.floor(elapsed / 1000);
    if (!cid || !day || seconds < 5 || seconds <= lastSent) return;
    lastSent = seconds;
    // The server stores the highest cumulative duration, so retries cannot double count.
    void post({ event: 'reading', day, seconds }).then(response => {
      if (!response.ok) lastSent = 0;
    }).catch(() => { lastSent = 0; });
  };
  let started = false;
  let attempts = 0;
  const start = (): void => {
    if (disposed || started || attempts >= 3 || document.visibilityState !== 'visible') return;
    started = true;
    attempts += 1;
    void post({ event: 'pageview', source: source(referrer) })
      .then(async response => {
        if (response.status >= 500) throw new Error('analytics-unavailable');
        return response.ok ? response.json() as Promise<{ ok?: boolean; day?: string }> : null;
      })
      .then(result => {
        if (result?.ok && typeof result.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(result.day)) {
          day = result.day;
          if (disposed || document.visibilityState !== 'visible') flush();
        }
      }).catch(() => {
        // Reuse the page token, so a lost response cannot count a retry twice.
        started = false;
        if (!disposed && attempts < 3) pageTimeout(start, 1000 * 2 ** (attempts - 1));
      });
  };
  start();
  pageOn(document, 'visibilitychange', () => {
    flush();
    if (document.visibilityState === 'visible') start();
  });
  pageOn(window, 'online', start);
  pageOn(window, 'pagehide', () => { flush(); visibleSince = null; });
  pageOn(window, 'pageshow', () => { if (document.visibilityState === 'visible') visibleSince = performance.now(); });
  if (cid) pageInterval(flush, 30000);
  onPageDispose(() => { disposed = true; flush(); visibleSince = null; });
}
