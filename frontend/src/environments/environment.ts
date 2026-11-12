export const environment = {
  production: true,
  // Same origin as the app: a reverse proxy in front of both sends /api to the backend (see docs/deployment.md).
  apiUrl: '/api',
  // Where the OAuth sign-in starts. Empty means the same host as the app, behind the same reverse proxy.
  backendUrl: '',
};
