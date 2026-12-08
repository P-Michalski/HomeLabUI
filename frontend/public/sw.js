// The service worker the app registers (see PwaService). It hands everything to Angular's service worker, which keeps
// the app's own files for offline start and fast updates, except what has to reach the backend untouched:
// - /api/*: data, sign-in and the live stream (/api/live), which must never be cached or held by a worker;
// - /oauth2/* and /login/oauth2/*: the GitHub and Google sign-in redirects, which the backend answers, not the app.
// Stopping the event here, without respondWith, leaves those requests to the browser as if there were no worker.
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin === self.location.origin && /^\/(api|oauth2|login\/oauth2)(\/|$)/.test(url.pathname)) {
    event.stopImmediatePropagation();
  }
});

importScripts('./ngsw-worker.js');
