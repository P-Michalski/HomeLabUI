# Frontend

The HomeLabUI web app: Angular 21, PrimeNG and Tailwind CSS.

```bash
npm ci
npx ng serve
```

The app runs at http://localhost:4200 and expects the backend on port 8080. [CONTRIBUTING.md](../CONTRIBUTING.md) describes the whole setup.

| Command | What it does |
|---|---|
| `npx ng test --watch=false` | Runs the unit tests (Vitest) |
| `npx ng build` | Makes the production build in `dist/` |
| `npm run serve:pwa` | Serves that build at http://localhost:4300, to test the [installable app](../docs/pwa.md) |
| `npm run integration-help` | Generates the setup help shown in the app from `docs/integration-notes.md` |

| Folder in `src/app` | Contents |
|---|---|
| `core` | Services used everywhere: API access, sign-in, live updates, themes |
| `features` | One folder per page or area, such as dashboards, agents and the map |
| `shared` | Components, directives and the page layout |
