# CI/CD w GitHub Actions – propozycja i samouczek

Ten dokument opisuje proponowany proces CI/CD dla HomeLabUI i prowadzi krok po kroku przez jego utworzenie w GitHub Actions. Gotowe pliki są już w repozytorium (`.github/workflows/ci.yml`, `.github/workflows/images.yml`, `.github/workflows/release.yml`, `.github/release.yml`, `.github/dependabot.yml`) – samouczek tłumaczy, skąd się wzięły, jak je włączyć i jak je dalej rozwijać.

Spis treści:

1. [Cel i założenia](#1-cel-i-założenia)
2. [Przegląd procesu](#2-przegląd-procesu)
3. [Podstawy GitHub Actions w pigułce](#3-podstawy-github-actions-w-pigułce)
4. [Krok 1 – workflow CI (testy przy każdym PR)](#4-krok-1--workflow-ci-testy-przy-każdym-pr)
5. [Krok 2 – workflow Release (obrazy w GHCR i wydania)](#5-krok-2--workflow-release-obrazy-w-ghcr-i-wydania)
6. [Krok 3 – ustawienia repozytorium i rejestru](#6-krok-3--ustawienia-repozytorium-i-rejestru)
7. [Krok 4 – Dependabot](#7-krok-4--dependabot)
8. [Jak wydać nową wersję](#8-jak-wydać-nową-wersję)
9. [Rozszerzenia (opcjonalne)](#9-rozszerzenia-opcjonalne)
10. [Najczęstsze problemy](#10-najczęstsze-problemy)

---

## 1. Cel i założenia

HomeLabUI ma być projektem open source, który każdy może łatwo i bezpiecznie zainstalować u siebie. CI/CD ma więc:

- **pilnować jakości** – każdy pull request przechodzi testy agenta (Go), backendu (z prawdziwą bazą PostgreSQL), testy i produkcyjny build frontendu, budowę obrazów Dockera i test całego stosu (start po HTTPS + logowanie);
- **automatycznie budować i publikować obrazy** `homelabui-backend` (z programami agentów) i `homelabui-web` (Caddy z aplikacją) w GitHub Container Registry (ghcr.io) – dla `amd64` i `arm64` (np. Raspberry Pi);
- **tworzyć wydania (releases)** z tagów `vX.Y.Z` – z programami agentów, `install.sh`, `proxmox-lxc.sh`, `compose.yaml`, przykładowym `.env` i sumami `SHA256SUMS`;
- **dbać o bezpieczeństwo łańcucha dostaw** – minimalne uprawnienia tokenu, atestacja pochodzenia obrazów (provenance), SBOM, skan podatności, automatyczne aktualizacje zależności;
- **nie wymagać żadnych sekretów** – wszystko działa na wbudowanym `GITHUB_TOKEN`.

Projekt nie wdraża się sam na jeden „produkcyjny” serwer – to użytkownicy instalują go u siebie. Dlatego „CD” oznacza tu **ciągłe dostarczanie obrazów i wydań**. Automatyczne wdrożenie na *Twój własny* serwer opisuje [rozdział 9](#9-rozszerzenia-opcjonalne).

## 2. Przegląd procesu

```
 pull request ──▶ CI ─┬─ Agent (Go)                         ─┐
                      ├─ Backend (Maven + PostgreSQL)        │
                      ├─ Frontend (testy + build)            ├─▶ wymagane do scalenia (branch protection)
                      └─ Docker stack (obrazy + test stosu) ─┘

 push na main ──▶ CI (jak wyżej)
              └─▶ Images ─▶ obrazy :edge i :sha-abc1234 w ghcr.io  (wersja rozwojowa)

 tag v1.2.3   ──▶ Images  ─▶ obrazy :1.2.3 :1.2 :1 :latest w ghcr.io
              └─▶ Release ─▶ testy, potem GitHub Release z agentami, install.sh, proxmox-lxc.sh,
                             compose.yaml, homelabui.env.example i SHA256SUMS

 co tydzień   ──▶ Dependabot ─▶ PR-y z aktualizacjami (Maven, npm, Go, obrazy bazowe, akcje)
```

| Plik | Kiedy działa | Co robi |
|---|---|---|
| `.github/workflows/ci.yml` | PR, push na `main`, ręcznie | testy, buildy, test stosu; niczego nie publikuje |
| `.github/workflows/images.yml` | push na `main`, tag `v*`, ręcznie | buduje i publikuje obrazy (amd64 + arm64), atestacja, SBOM, skan |
| `.github/workflows/release.yml` | tag `vX.Y.Z` | ponownie uruchamia testy i tworzy GitHub Release z plikami |
| `.github/release.yml` | przy tworzeniu wydania | grupuje scalone PR-y w notatkach wydania według etykiet |
| `.github/dependabot.yml` | co tydzień | PR-y z aktualizacjami zależności |

## 3. Podstawy GitHub Actions w pigułce

- **Workflow** – plik YAML w `.github/workflows/`. GitHub uruchamia go sam przy zdarzeniach z sekcji `on:`.
- **Job** – grupa kroków na jednej maszynie (`runs-on: ubuntu-latest`). Joby działają równolegle, chyba że `needs:` mówi inaczej.
- **Step** – pojedyncze polecenie (`run:`) albo gotowa akcja (`uses: actions/checkout@v4`).
- **`GITHUB_TOKEN`** – token tworzony automatycznie dla każdego uruchomienia. Jego uprawnienia ustawia się sekcją `permissions:` – zasada: **domyślnie tylko `contents: read`, więcej tylko tam, gdzie trzeba**.
- **Services** – kontenery uruchamiane obok joba (u nas PostgreSQL do testów).
- **Matrix** – ten sam job dla kilku wartości (u nas: `backend` i `frontend`).
- **Cache** – `setup-java`/`setup-node` (`cache: maven`/`npm`) i cache warstw Dockera (`type=gha`) przyspieszają kolejne uruchomienia.

Wyniki są w zakładce **Actions** repozytorium. Każdy krok ma pełne logi.

## 4. Krok 1 – workflow CI (testy przy każdym PR)

**Cel:** nic, co psuje testy, build albo obrazy, nie trafi na `main`.

### 4.1. Utwórz plik

W repozytorium utwórz `.github/workflows/ci.yml` (przez edytor albo w przeglądarce: *Add file → Create new file*, wpisując ścieżkę z katalogami). Pełna treść jest w repozytorium; poniżej omówienie części.

### 4.2. Kiedy ma działać i z jakimi uprawnieniami

```yaml
name: CI
on:
  pull_request:
  push:
    branches: [main]
  workflow_dispatch:          # przycisk "Run workflow" w zakładce Actions

permissions:
  contents: read              # CI tylko czyta kod

concurrency:                  # nowy push anuluje stare uruchomienie tego samego PR
  group: ci-${{ github.workflow }}-${{ github.event.pull_request.number || github.ref }}
  cancel-in-progress: true
```

### 4.3. Job backendu z bazą PostgreSQL

Test `BackendApplicationTests.contextLoads` uruchamia całą aplikację, łącznie z migracjami Flyway, więc potrzebuje bazy. Dajemy ją jako *service container*, a backend konfigurujemy zmiennymi środowiskowymi – tymi samymi, których używa `deploy/compose.yaml`:

```yaml
  backend:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:17-alpine
        env:
          POSTGRES_DB: homelabdb
          POSTGRES_USER: homelabui
          POSTGRES_PASSWORD: ci-only-password
        ports: ['5432:5432']
        options: >-
          --health-cmd "pg_isready -U homelabui -d homelabdb"
          --health-interval 5s --health-timeout 5s --health-retries 20
    env:
      SPRING_DATASOURCE_URL: jdbc:postgresql://localhost:5432/homelabdb
      POSTGRES_USER: homelabui
      POSTGRES_PASSWORD: ci-only-password
      JWT_SECRET: <Base64 z 64 bajtów – jednorazowa wartość tylko dla testów>
      ENCRYPTION_KEY: ci-only-encryption-key-32-chars!
    defaults:
      run:
        working-directory: backend
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '21'
          cache: maven
          cache-dependency-path: backend/pom.xml
      - run: mvn -B -ntp verify
```

Uwagi:

- Wartości `JWT_SECRET`/`ENCRYPTION_KEY` w CI są **jawne i jednorazowe** – służą tylko testom, nigdzie nie są używane produkcyjnie. Prawdziwe sekrety generuje instalator na serwerze użytkownika.
- `mvnw` jest w `.gitignore`, dlatego używamy `mvn` z obrazu runnera.
- Krok `upload-artifact` z `if: failure()` zapisuje raporty testów, gdy coś padnie.

### 4.4. Job frontendu

```yaml
  frontend:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: frontend
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: npm
          cache-dependency-path: frontend/package-lock.json
      - run: npm ci --no-audit --no-fund
      - run: npx ng test --watch=false
      - run: npx ng build --configuration production
```

`npm ci` wymaga, by `package-lock.json` był zgodny z `package.json` – po każdej zmianie zależności commituj też lockfile.

### 4.5. Job agenta

Agent to osobny program w Go (`agent/`), wbudowywany w obraz backendu. Job uruchamia `go vet ./...` i `go test ./...` z `actions/setup-go`.

### 4.6. Job „Docker stack”

Ten job sprawdza to, czego użytkownik faktycznie użyje:

1. `bash -n` i `shellcheck` na `deploy/install.sh`, `deploy/proxmox-lxc.sh` i `frontend/docker-entrypoint.sh`;
2. tworzy `deploy/.env` z `deploy/.env.example` z losowymi sekretami i sprawdza `docker compose config`;
3. `docker compose build` – buduje oba obrazy dokładnie tak, jak `deploy/compose.yaml` z `--build`;
4. **uruchamia cały stos** (Caddy z HTTPS), czeka, aż `https://localhost/api/auth/features` odpowie, loguje się domyślnym administratorem i sprawdza, że przed ustawieniem własnych danych API odpowiada `403`, a certyfikat główny Caddy jest dostępny.

Dzięki temu PR, który np. psuje Caddyfile, migrację bazy albo instalator, nie przejdzie, nawet jeśli testy jednostkowe są zielone.

### 4.7. Sprawdź działanie

1. Wypchnij gałąź i otwórz pull request.
2. W PR pojawią się cztery checki: *Agent (Go)*, *Backend (Maven)*, *Frontend (Angular)*, *Docker stack*.
3. Kliknij *Details*, aby zobaczyć logi.

## 5. Krok 2 – workflowy Images i Release (obrazy w GHCR i wydania)

**Cel:** każdy push na `main` publikuje obrazy `edge`, a każdy tag `vX.Y.Z` – obrazy wydania i GitHub Release.

### 5.1. Images – wyzwalacze i uprawnienia

```yaml
on:
  push:
    branches: [main]
    tags: ["v*"]
  workflow_dispatch:

permissions:
  contents: read
```

Job publikujący dostaje więcej uprawnień **tylko dla siebie**:

```yaml
    permissions:
      contents: read
      packages: write        # wypychanie obrazów do ghcr.io
      id-token: write        # podpis atestacji (OIDC)
      attestations: write
```

### 5.2. Budowa wieloarchitekturowa i tagi

```yaml
    strategy:
      matrix:
        include:
          - name: backend          # kontekst to katalog główny: obraz zawiera też agenta z agent/
            context: .
            file: backend/Dockerfile
          - name: web
            context: frontend
            file: frontend/Dockerfile
    steps:
      - uses: actions/checkout@v4
      - name: Image name                       # nazwy obrazów muszą być małymi literami
        id: name
        run: echo "image=ghcr.io/${GITHUB_REPOSITORY_OWNER,,}/homelabui-${{ matrix.name }}" >> "$GITHUB_OUTPUT"
      - uses: docker/setup-qemu-action@v3      # obrazy arm64
      - uses: docker/setup-buildx-action@v3
      - uses: docker/login-action@v3
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }} # żadnych własnych sekretów
      - uses: docker/metadata-action@v5
        id: meta
        with:
          images: ${{ steps.name.outputs.image }}
          flavor: |
            latest=false
          tags: |
            type=edge,branch=main
            type=sha,prefix=sha-,format=short,enable={{is_default_branch}}
            type=semver,pattern={{version}}
            type=semver,pattern={{major}}.{{minor}}
            type=semver,pattern={{major}}
            type=raw,value=latest,enable=${{ github.ref_type == 'tag' && !contains(github.ref_name, '-') }}
      - uses: docker/build-push-action@v6
        id: build
        with:
          context: ${{ matrix.context }}
          file: ${{ matrix.file }}
          platforms: linux/amd64,linux/arm64
          build-args: |
            AGENT_VERSION=${{ github.ref_type == 'tag' && steps.meta.outputs.version || github.sha }}
            APP_VERSION=${{ github.ref_type == 'tag' && steps.meta.outputs.version || 'dev' }}
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          provenance: mode=max
          sbom: true
          cache-from: type=gha,scope=${{ matrix.name }}
          cache-to: type=gha,mode=max,scope=${{ matrix.name }}
```

`metadata-action` zamienia ref na tagi obrazu:

| Zdarzenie | Tagi |
|---|---|
| push na `main` (commit `abc1234`) | `edge`, `sha-abc1234` |
| tag `v1.2.3` | `1.2.3`, `1.2`, `1`, `latest` |
| tag `v1.3.0-rc.1` | `1.3.0-rc.1` (wersje przedpremierowe nie dostają `latest`) |

`APP_VERSION` trafia do aplikacji (numer w menu bocznym i porównanie z najnowszym wydaniem), a `AGENT_VERSION` do agentów, którym strona *Agenci* proponuje aktualizację.

Etapy kompilacji w Dockerfile’ach mają `FROM --platform=$BUILDPLATFORM`. Agent jest kompilowany krzyżowo, a jar i paczka frontendu są takie same dla każdej platformy, więc emulacja QEMU dotyczy tylko końcowych, lekkich warstw. Bez tego budowa arm64 trwałaby kilkakrotnie dłużej.

### 5.3. Atestacja i skan podatności

```yaml
      - uses: actions/attest-build-provenance@v2
        with:
          subject-name: ${{ steps.name.outputs.image }}
          subject-digest: ${{ steps.build.outputs.digest }}
          push-to-registry: true
      - uses: aquasecurity/trivy-action@0.28.0
        with:
          image-ref: ${{ steps.name.outputs.image }}@${{ steps.build.outputs.digest }}
          severity: CRITICAL,HIGH
          ignore-unfixed: true
          exit-code: '0'    # tylko raport; '1' zatrzyma publikację przy znaleziskach
```

Każdy może sprawdzić, że obraz pochodzi z tego repozytorium:

```bash
gh attestation verify oci://ghcr.io/p-michalski/homelabui-backend:latest --owner P-Michalski
```

### 5.4. Release – GitHub Release z plikami

`release.yml` startuje tylko z tagu `vX.Y.Z`. Najpierw ponownie uruchamia testy agenta, backendu (z PostgreSQL) i frontendu. Potem buduje programy agenta dla amd64 i arm64, kopiuje pliki instalacyjne, liczy `SHA256SUMS` i tworzy wydanie:

```yaml
      - name: GitHub release
        env:
          GH_TOKEN: ${{ github.token }}
        run: gh release create "$GITHUB_REF_NAME" dist/* --verify-tag --generate-notes --title "HomeLabUI $version"
```

Notatki powstają ze scalonych PR-ów pogrupowanych według etykiet (`.github/release.yml`: `feature`, `integration`, `bug`, `security`, `documentation`). Wersje `-rc` są oznaczane jako przedpremierowe i instalator ich nie wybiera.

Instalator bez `HOMELABUI_REF` pyta API GitHuba o najnowsze wydanie i pobiera `compose.yaml` z jego tagu, a w `.env` ustawia `HOMELABUI_VERSION` na ten numer. Pliki wdrożeniowe i obrazy zawsze więc do siebie pasują.

## 6. Krok 3 – ustawienia repozytorium i rejestru

Jednorazowo, w ustawieniach GitHub:

1. **Uprawnienia Actions:** *Settings → Actions → General*:
   - *Actions permissions*: „Allow all actions…” (albo lista dozwolonych: `actions/*`, `docker/*`, `softprops/action-gh-release`, `aquasecurity/trivy-action`);
   - *Workflow permissions*: **„Read repository contents and packages permissions”** (workflowy same proszą o więcej przez `permissions:`);
   - *Fork pull request workflows*: zostaw wymaganie zatwierdzenia dla nowych kontrybutorów.
2. **Publiczne repozytorium:** *Settings → General → Danger Zone → Change visibility*. Instalacja jednym poleceniem pobiera `install.sh` z `raw.githubusercontent.com`, co wymaga publicznego repozytorium.
3. **Publiczne obrazy:** po pierwszym uruchomieniu *Images* w profilu właściciela pojawią się paczki `homelabui-backend` i `homelabui-web` (*Your profile → Packages*). Dla każdej: *Package settings → Change visibility → Public*. Bez tego `docker compose pull` u użytkowników zakończy się błędem `unauthorized`. Sprawdź też, że w *Manage Actions access* repozytorium ma rolę *Write* (ustawia się samo, bo obraz ma etykietę `org.opencontainers.image.source`).
4. **Ochrona gałęzi `main`:** *Settings → Rules → Rulesets → New branch ruleset* (lub *Branches → Add classic branch protection rule*):
   - target: `main`;
   - *Require a pull request before merging* (min. 1 zatwierdzenie, jeśli pracujecie w kilka osób);
   - *Require status checks to pass*: dodaj `Agent (Go)`, `Backend (Maven)`, `Frontend (Angular)`, `Docker stack` (pojawią się na liście po pierwszym uruchomieniu CI);
   - *Block force pushes*.
5. **Ochrona tagów wydań** (opcjonalnie): ruleset dla tagów `v*`, by tylko maintainerzy mogli je tworzyć.

## 7. Krok 4 – Dependabot

Plik `.github/dependabot.yml` co tydzień otwiera PR-y z aktualizacjami:

| Ekosystem | Katalog | Co aktualizuje |
|---|---|---|
| `maven` | `/backend` | Spring Boot, biblioteki Javy |
| `npm` | `/frontend` | Angular (zgrupowany), PrimeNG (zgrupowany), reszta |
| `docker` | `/backend`, `/frontend` | obrazy bazowe w Dockerfile (Go, Maven/Temurin, Node, Caddy) |
| `docker-compose` | `/deploy` | `postgres:17-alpine` w `deploy/compose.yaml` |
| `gomod` | `/agent` | moduły Go agenta |
| `github-actions` | `/` | wersje akcji w workflowach |

Każdy taki PR przechodzi przez CI, więc wystarczy go przejrzeć i scalić. Dodatkowo w *Settings → Code security* włącz **Dependabot alerts** i **Dependabot security updates** oraz **Secret scanning** z *Push protection*.

> Aktualizacja `postgres` do nowej wersji **głównej** (np. 17 → 18) wymaga migracji danych (`pg_dump`/`pg_restore`) – takiego PR nie scalaj bez instrukcji migracji w notatkach wydania.

## 8. Jak wydać nową wersję

1. Upewnij się, że `main` jest zielony w CI.
2. Nadaj scalonym PR-om etykiety (`feature`, `integration`, `bug`, `security`, `documentation`) – według nich grupowane są notatki wydania. Szczegóły zasad wersjonowania: [releasing.md](releasing.md).
3. Utwórz i wypchnij tag zgodny z [SemVer](https://semver.org/lang/pl/):

```bash
git checkout main && git pull
```

```bash
git tag -a v1.0.0 -m "HomeLabUI 1.0.0"
```

```bash
git push origin v1.0.0
```

   Wydania nie twórz ręcznie w przeglądarce – zrobi to workflow *Release* (`gh release create` nie nadpisze istniejącego wydania).
4. W zakładce *Actions* obserwuj *Release* (testy + wydanie) i *Images* (obrazy dla dwóch architektur, ok. 10–20 minut).
5. Sprawdź wydanie w *Releases* i obrazy w *Packages*.
6. Użytkownicy aktualizują się, uruchamiając ponownie instalator (przenosi `HOMELABUI_VERSION` na nowe wydanie), a administratorzy widzą w aplikacji powiadomienie o nowej wersji.

Konwencja wersji: `MAJOR.MINOR.PATCH` – `PATCH` poprawki, `MINOR` nowe funkcje zgodne wstecz, `MAJOR` zmiany wymagające działań użytkownika (opisz je w notatkach wydania).

## 9. Rozszerzenia (opcjonalne)

### 9.1. Automatyczne wdrożenie na własny serwer

Jeśli chcesz, by każdy push na `main` (albo każde wydanie) od razu aktualizował **Twoją** instancję:

**Wariant A – self-hosted runner (zalecany w homelabie, serwer nie musi być dostępny z internetu):**

1. Na serwerze: *Settings → Actions → Runners → New self-hosted runner* i wykonaj pokazane polecenia (runner łączy się z GitHubem tylko ruchem wychodzącym). Nadaj mu etykietę `homelab`.
2. Dodaj użytkownika runnera do grupy `docker`.
3. Utwórz `.github/workflows/deploy.yml`:

```yaml
name: Deploy to my server
on:
  workflow_run:
    workflows: [Release]
    types: [completed]
    branches: [main]
permissions:
  contents: read
jobs:
  deploy:
    if: github.event.workflow_run.conclusion == 'success' && github.repository == 'P-Michalski/HomeLabUI'
    runs-on: [self-hosted, homelab]
    environment: production
    steps:
      - run: |
          cd /opt/homelabui
          docker compose pull
          docker compose up -d --remove-orphans
          docker image prune -f
```

4. *Settings → Environments → New environment* `production` – możesz wymagać ręcznego zatwierdzenia (*Required reviewers*) przed każdym wdrożeniem.

> Self-hosted runnerów **nie używaj** do uruchamiania kodu z PR-ów z forków w publicznym repozytorium – warunek `workflow_run` + `environment` powyżej uruchamia tylko kod już scalony do `main`.

**Wariant B – przez SSH** (serwer dostępny z internetu): dodaj sekrety środowiska `production` (`DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`) i w kroku użyj `ssh` z kluczem zapisanym do pliku tymczasowego. Utwórz na serwerze osobnego użytkownika z dostępem tylko do Dockera.

**Wariant C – bez CI:** Watchtower albo Diun na serwerze obserwują tag `latest`/`edge` i same aktualizują (Watchtower) lub powiadamiają (Diun).

### 9.2. CodeQL (analiza bezpieczeństwa kodu)

*Settings → Code security → Code scanning → Set up → Default* – GitHub sam włączy CodeQL dla Javy i TypeScriptu, bez pisania workflowu.

### 9.3. Testy end-to-end w przeglądarce

Job w `ci.yml` po starcie stosu może uruchomić Playwrighta (`npx playwright test`) na `http://127.0.0.1:8080` – np. scenariusz: logowanie domyślnym adminem → ustawienie własnych danych → dashboard.

### 9.4. Automatyczne notatki wydań i wersjonowanie

[release-please](https://github.com/googleapis/release-please-action) na podstawie commitów w konwencji *Conventional Commits* (`feat:`, `fix:`) sam otwiera PR podnoszący wersję i tworzy tag po jego scaleniu.

### 9.5. Obrazy w Docker Hub

Dodaj sekrety `DOCKERHUB_USERNAME` i `DOCKERHUB_TOKEN`, drugi `docker/login-action` i drugą nazwę w `images:` w `metadata-action` – `build-push-action` wypchnie te same obrazy do obu rejestrów.

## 10. Najczęstsze problemy

| Problem | Rozwiązanie |
|---|---|
| `denied: permission_denied: write_package` przy push do ghcr.io | Brak `packages: write` w jobie albo paczka istnieje i nie ma przypisanego repozytorium – *Package settings → Manage Actions access → Add repository* z rolą *Write*. |
| Użytkownicy dostają `unauthorized` przy `docker compose pull` | Paczka w ghcr.io jest prywatna – zmień widoczność na *Public* ([rozdział 6](#6-krok-3--ustawienia-repozytorium-i-rejestru)). |
| `repository name must be lowercase` | Nazwa obrazu z wielkimi literami – używaj `${GITHUB_REPOSITORY_OWNER,,}` jak w workflow. |
| `npm ci` – `package.json and package-lock.json are not in sync` | Uruchom lokalnie `npm install` w `frontend/` i scommituj `package-lock.json`. |
| Budowa arm64 bardzo wolna | To emulacja QEMU – cache `type=gha` przyspiesza kolejne buildy; ewentualnie runnery `ubuntu-24.04-arm` i budowa per architektura z łączeniem manifestu. |
| `contextLoads` pada: `Connection refused` | Service `postgres` nie zdążył wstać lub zmienna `SPRING_DATASOURCE_URL` jest zła – sprawdź health-check i sekcję `env`. |
| Check nie pojawia się na liście wymaganych | Lista wypełnia się po pierwszym uruchomieniu workflowu – otwórz dowolny PR. |
