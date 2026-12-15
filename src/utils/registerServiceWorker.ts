/**
 * Registers the offline cache (sw.js, emitted by the build) on a normal
 * top-level https or localhost page. Embedded copies (iframes, sandboxed
 * previews) skip it: there the worker would cache under someone else's page,
 * and opaque-origin sandboxes throw on the mere access to serviceWorker.
 */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD) return;
  try {
    if (window.top !== window.self || !window.isSecureContext || !('serviceWorker' in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        /* private mode, disabled storage, etc.: the game still works online */
      });
    };
    if (document.readyState === 'complete') register();
    else window.addEventListener('load', register, { once: true });
  } catch {
    /* SecurityError in sandboxed frames */
  }
}
