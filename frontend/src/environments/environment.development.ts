export const environment = {
  production: false,
  // ng serve forwards /api to the backend on port 8080 (proxy.conf.json), so the app and API share an origin.
  apiUrl: '/api',
  // OAuth sign-in goes straight to the backend, because GitHub and Google redirect back to it.
  backendUrl: 'http://localhost:8080',
};
