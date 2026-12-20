/**
 * Registers public/sw.js, which saves the app's files so it opens without network after the first
 * visit. Not in development, where saved bundles would hide changes.
 */
export function registerServiceWorker(): void {
  if (__DEV__ || !('serviceWorker' in navigator)) return;
  const register = () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined); // online, the app works without it
  };
  // The root layout is loaded in its own chunk, often after the page's load event has fired.
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register, { once: true });
}
