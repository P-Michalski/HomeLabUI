# Contributing

Bug reports, ideas and pull requests are welcome. Report security problems privately, as [SECURITY.md](SECURITY.md) describes.

## Setting up

You need Java 21, Maven, Node 22 and Docker; Go 1.27 only for the agent.

1. Start the development database (port 5438):

   ```bash
   docker compose -f backend/compose.yaml up -d
   ```

2. Create the backend settings and fill in the values:

   ```bash
   cp backend/.env.example backend/.env
   ```

3. Run the backend:

   ```bash
   cd backend && mvn spring-boot:run
   ```

4. Run the frontend at http://localhost:4200:

   ```bash
   cd frontend && npm ci && npx ng serve
   ```

## Tests

| Part | Command |
|---|---|
| Backend (the development database must run) | `cd backend && mvn verify` |
| Frontend | `cd frontend && npx ng test --watch=false && npx ng build` |
| Agent | `cd agent && go vet ./... && go test ./...` |

CI runs all of them on every pull request, and also starts the whole Docker stack and signs in to it.

## Pull requests

- Work on a branch and open a pull request to `main`. Keep it to one topic.
- Write code, commit messages and pull requests in English.
- Add or update tests for what you change.
- Texts in the app exist in seven languages. A test lists missing translations.
- Change the database only with a new Flyway migration; never edit one that is already on `main`.
- Never commit passwords, tokens or `.env` files.

To add support for a service, follow [Adding an integration](docs/architecture.md#6-adding-an-integration). If it only needs a few REST calls, a [plugin](docs/plugins.md) may be enough.

By contributing you agree that your work is published under the [AGPL-3.0](LICENSE).
