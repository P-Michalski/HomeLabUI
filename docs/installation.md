# Instalacja i wdrożenie HomeLabUI na serwerze

Ten dokument opisuje krok po kroku, jak uruchomić HomeLabUI na własnym serwerze w kontenerach Dockera, jak je aktualizować, zabezpieczyć, wykonywać kopie zapasowe i rozwiązywać problemy.

Spis treści:

1. [Jak to jest zbudowane](#1-jak-to-jest-zbudowane)
2. [Wymagania](#2-wymagania)
3. [Instalacja jednym poleceniem](#3-instalacja-jednym-poleceniem)
4. [Instalacja ręczna (krok po kroku)](#4-instalacja-ręczna-krok-po-kroku)
5. [Pierwsze logowanie](#5-pierwsze-logowanie)
6. [Konfiguracja – plik `.env`](#6-konfiguracja--plik-env)
7. [Serwer poczty (SMTP)](#7-serwer-poczty-smtp)
8. [HTTPS i reverse proxy](#8-https-i-reverse-proxy)
9. [Aktualizacje i wersje](#9-aktualizacje-i-wersje)
10. [Kopie zapasowe i odtwarzanie](#10-kopie-zapasowe-i-odtwarzanie)
11. [Sekrety – co generuje instalator i jak je wymienić](#11-sekrety--co-generuje-instalator-i-jak-je-wymienić)
12. [Budowanie obrazów ze źródeł](#12-budowanie-obrazów-ze-źródeł)
13. [Rozwiązywanie problemów](#13-rozwiązywanie-problemów)
14. [Odinstalowanie](#14-odinstalowanie)

---

## 1. Jak to jest zbudowane

Aplikacja działa jako trzy kontenery uruchamiane przez Docker Compose (`docker-compose.yml` w katalogu głównym repozytorium):

```
 przeglądarka ──HTTP──▶ frontend (nginx, port HTTP_PORT, domyślnie 8080)
                           │  /        → aplikacja Angular (pliki statyczne)
                           │  /api/*   → backend
                           ▼
                        backend (Spring Boot, port 8080 – tylko w sieci wewnętrznej)
                           │
                           ▼
                        postgres (PostgreSQL 17 – tylko w sieci wewnętrznej, dane w wolumenie)
```

| Kontener | Obraz | Rola |
|---|---|---|
| `frontend` | `ghcr.io/p-michalski/homelabui-frontend` | nginx bez uprawnień roota; serwuje aplikację i przekazuje `/api` do backendu (również strumień SSE `/api/live` bez buforowania). Jedyny kontener z opublikowanym portem. |
| `backend` | `ghcr.io/p-michalski/homelabui-backend` | API (Java 21, Spring Boot), działa jako użytkownik `homelabui` (UID 10001). Przy starcie sam zakłada i migruje schemat bazy (Flyway). |
| `postgres` | `postgres:17-alpine` | Baza danych. Dane leżą w wolumenie `homelabui-postgres-data`. |

Ważne cechy:

- **Baza i backend nie są dostępne z zewnątrz** – tylko nginx ma opublikowany port.
- **Każda instalacja ma własne sekrety** (hasło do bazy, klucz podpisu tokenów, klucz szyfrowania). Generuje je instalator; ten sam plik `.env` zasila i kontener bazy, i backend, więc baza od razu powstaje z wygenerowanym hasłem.
- **Pierwszy administrator jest taki sam wszędzie** (`Admin` / `Zaq12wsxcde3!`), ale przy pierwszym logowaniu aplikacja wymusza ustawienie własnego loginu, e-maila i hasła – do tego czasu nie da się zrobić nic innego.
- **Konta zakłada wyłącznie administrator** (zakładka *Użytkownicy*) albo osoba z jednorazowym linkiem zaproszenia wygenerowanym przez administratora. Samodzielnej rejestracji nie ma.
- **Logowanie przez GitHub/Google zostało usunięte** – logowanie odbywa się loginem i hasłem (+ opcjonalnie kod 2FA) albo kluczem dostępu (passkey).
- **Serwer poczty ustawia się w aplikacji**, a nie w zmiennych środowiskowych (patrz [rozdział 7](#7-serwer-poczty-smtp)).

## 2. Wymagania

- Serwer z Linuksem (Debian, Ubuntu, Fedora, Raspberry Pi OS 64-bit…), architektura **amd64** lub **arm64**.
- **Docker Engine 24+** z wtyczką **Docker Compose v2** (polecenie `docker compose`, nie `docker-compose`).
  Instalacja Dockera: <https://docs.docker.com/engine/install/> (np. na Debianie/Ubuntu: `curl -fsSL https://get.docker.com | sh`).
- Około **1 GB RAM** wolnej pamięci (backend ~400–600 MB, baza ~100 MB, nginx ~10 MB) i **2 GB** miejsca na dysku na obrazy i dane.
- `curl` lub `wget` (dla instalatora).
- Wolny port na serwerze (domyślnie **8080**).

Sprawdzenie:

```bash
docker --version
```

```bash
docker compose version
```

## 3. Instalacja jednym poleceniem

```bash
curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/install.sh | sudo bash
```

Instalator:

1. sprawdza, czy jest Docker i Docker Compose v2;
2. tworzy katalog `/opt/homelabui` i pobiera do niego `docker-compose.yml`;
3. **przy pierwszym uruchomieniu** zapisuje `/opt/homelabui/.env` z sekretami wygenerowanymi dla tego serwera (uprawnienia `600`), pyta o port i adres, pod którym aplikacja będzie otwierana, wykrywa strefę czasową i wybiera wolną podsieć dla sieci Dockera;
4. pobiera obrazy, uruchamia stos i czeka, aż aplikacja odpowie;
5. wypisuje adres i dane pierwszego logowania.

Ponowne uruchomienie instalatora **nie nadpisuje** `.env` (sekrety zostają) – pobiera najnowszy `docker-compose.yml` i obrazy, czyli działa jak aktualizacja.

Opcje (przy uruchamianiu przez potok dodaj je po `bash -s --`):

```bash
curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/install.sh | sudo bash -s -- --port 80 --url https://homelab.example.lan --version 1.0.0 --yes
```

| Opcja | Znaczenie | Domyślnie |
|---|---|---|
| `--dir KATALOG` | katalog instalacji | `/opt/homelabui` |
| `--port PORT` | port na serwerze | `8080` |
| `--url ADRES` | adres otwierany w przeglądarce (linki w e-mailach, passkeys) | `http://<IP serwera>:<port>` |
| `--version WERSJA` | wersja obrazów, np. `1.0.0` | `latest` |
| `--ref GAŁĄŹ/TAG` | skąd pobrać `docker-compose.yml` | `main` lub `v<WERSJA>` |
| `--build` | zbuduj obrazy z lokalnego klonu repozytorium zamiast je pobierać | – |
| `--no-start` | tylko przygotuj pliki, nie uruchamiaj | – |
| `-y`, `--yes` | nie zadawaj pytań | – |

> **Bezpieczeństwo potoku `curl | bash`:** jeśli wolisz najpierw przeczytać skrypt, pobierz go i uruchom osobno:
> ```bash
> curl -fsSLO https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/install.sh
> ```
> ```bash
> less install.sh
> ```
> ```bash
> sudo bash install.sh
> ```

## 4. Instalacja ręczna (krok po kroku)

Dla osób, które chcą zrobić wszystko samodzielnie (np. pod Portainerem, Dockge lub w istniejącym katalogu ze stosami).

**Krok 1 – katalog i pliki:**

```bash
sudo mkdir -p /opt/homelabui && cd /opt/homelabui
```

```bash
sudo curl -fsSLO https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/docker-compose.yml
```

```bash
sudo curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/.env.example -o .env
```

```bash
sudo chmod 600 .env
```

**Krok 2 – wygeneruj sekrety** i wpisz je w `.env` w miejsce `CHANGE_ME`:

```bash
echo "POSTGRES_PASSWORD=$(head -c 48 /dev/urandom | base64 | tr -d '\n/+=' | cut -c1-40)"
```

```bash
echo "JWT_SECRET=$(head -c 66 /dev/urandom | base64 | tr -d '\n')"
```

```bash
echo "ENCRYPTION_KEY=$(head -c 24 /dev/urandom | base64)"
```

Wymagania formatów: `JWT_SECRET` to Base64 z co najmniej 64 bajtów (dla HS512), `ENCRYPTION_KEY` ma dokładnie 16, 24 lub 32 znaki (AES), hasło do bazy najlepiej bez znaków specjalnych.

**Krok 3 – adres i port.** Ustaw w `.env` co najmniej:

```dotenv
FRONTEND_URL=http://192.168.1.50:8080
CORS_ALLOWED_ORIGINS=http://192.168.1.50:8080
HTTP_PORT=8080
TZ=Europe/Warsaw
```

**Krok 4 – uruchom:**

```bash
sudo docker compose pull
```

```bash
sudo docker compose up -d
```

**Krok 5 – sprawdź stan** (wszystkie trzy kontenery powinny mieć status `healthy`; pierwszy start trwa do ~1–2 minut, bo backend zakłada schemat bazy):

```bash
sudo docker compose ps
```

```bash
curl -s http://127.0.0.1:8080/api/auth/features
```

Odpowiedź `{"passwordResetByEmail":false}` oznacza, że frontend, backend i baza działają.

## 5. Pierwsze logowanie

1. Otwórz adres z `FRONTEND_URL` (np. `http://192.168.1.50:8080`).
2. Zaloguj się danymi domyślnymi:
   - login: **`Admin`**
   - hasło: **`Zaq12wsxcde3!`**
3. Aplikacja od razu przeniesie Cię na ekran **„Ustaw swoje konto administratora”**. Podaj własny login, adres e-mail i hasło (min. 8 znaków, wielka i mała litera, cyfra i jeden ze znaków `@$!%*?&`). Login `admin`, e-mail `admin@homelabui.local` ani domyślne hasło nie zostaną przyjęte.
4. Po zapisaniu domyślne dane przestają działać, inne sesje tego konta są wylogowane, a Ty trafiasz na dashboard.

Dopóki dane nie zostaną zmienione, serwer odrzuca każde inne żądanie tego konta (`403 CREDENTIALS_CHANGE_REQUIRED`), więc nawet znając domyślne hasło nie da się nic odczytać ani zmienić – poza samym ustawieniem danych. **Zrób to od razu po instalacji**, zanim udostępnisz aplikację w sieci.

Następne kroki po zalogowaniu:

- **Bezpieczeństwo** (menu konta): włącz logowanie dwuetapowe (aplikacja TOTP) lub dodaj klucz dostępu (passkey).
- **Powiadomienia → Serwer poczty**: ustaw SMTP, jeśli chcesz wysyłać e-maile ([rozdział 7](#7-serwer-poczty-smtp)).
- **Użytkownicy**: zakładaj konta dla domowników (lub twórz linki zaproszeń).

## 6. Konfiguracja – plik `.env`

Wszystkie ustawienia stosu są w `/opt/homelabui/.env`. Po zmianie zastosuj je poleceniem:

```bash
cd /opt/homelabui && sudo docker compose up -d
```

| Zmienna | Opis | Domyślnie |
|---|---|---|
| `POSTGRES_PASSWORD` | Hasło do bazy (używa go kontener bazy **i** backend). | generowane |
| `JWT_SECRET` | Klucz podpisu tokenów logowania (Base64, ≥ 64 bajty). | generowany |
| `ENCRYPTION_KEY` | Klucz AES szyfrujący sekrety w bazie (16/24/32 znaki). | generowany |
| `ENCRYPTION_KEYS_PREVIOUS` | Poprzednie klucze szyfrowania podczas ich wymiany. | puste |
| `FRONTEND_URL` | Adres otwierany w przeglądarce, bez `/` na końcu. Na niego wskazują linki w e-mailach i powiadomieniach; passkeys działają tylko na tym adresie. | `http://localhost:8080` |
| `CORS_ALLOWED_ORIGINS` | Dodatkowe adresy, pod którymi otwierana jest aplikacja (po przecinku). | jak `FRONTEND_URL` |
| `HTTP_PORT` | Port na serwerze. | `8080` |
| `HTTP_BIND` | Interfejs nasłuchu: `0.0.0.0` (wszystkie) lub `127.0.0.1` (tylko lokalny reverse proxy). | `0.0.0.0` |
| `COOKIE_SECURE` | `true`, gdy aplikacja jest dostępna przez HTTPS. Przy `true` i zwykłym HTTP logowanie nie zadziała. | `false` (instalator ustawia `true` dla adresu `https://`) |
| `EXTRA_TRUSTED_PROXIES` | Adresy/sieci (CIDR) Twojego reverse proxy przed stosem, żeby dziennik audytu i limit logowań widziały prawdziwe adresy klientów. | `127.0.0.1` |
| `HOMELABUI_SUBNET` | Podsieć wewnętrznej sieci stosu (nginx z tej sieci jest zaufanym proxy). Zmień tylko przy kolizji. | `172.30.231.0/24` |
| `PASSKEYS_RP_ID` | Domena kluczy dostępu (np. `example.lan`, by działały w subdomenach). Zmiana unieważnia istniejące klucze. | host z `FRONTEND_URL` |
| `HOMELABUI_VERSION` | Wersja obrazów: `latest`, `1.2.3`, `1.2`, `edge`. | `latest` |
| `HOMELABUI_REGISTRY` | Rejestr obrazów. | `ghcr.io/p-michalski` |
| `TZ` | Strefa czasowa (np. `Europe/Warsaw`) – używają jej automatyzacje „o godzinie”. | wykryta / `UTC` |
| `AUDIT_RETENTION_DAYS` | Ile dni trzymać dziennik audytu (`0` = zawsze). | `365` |
| `POSTGRES_DB`, `POSTGRES_USER` | Nazwa bazy i użytkownik. Nie zmieniaj po instalacji. | `homelabdb`, `homelabui` |

> `POSTGRES_PASSWORD`, `POSTGRES_USER` i `POSTGRES_DB` są czytane przez obraz PostgreSQL **tylko przy pierwszym utworzeniu bazy**. Zmiana w `.env` po instalacji nie zmienia hasła w istniejącej bazie – patrz [rozdział 11](#11-sekrety--co-generuje-instalator-i-jak-je-wymienić).

Ustawienia zaawansowane backendu (opisane w [deployment.md](deployment.md), np. `HOMELAB_PROBLEMS_INTERVAL`) można dopisać w `docker-compose.yml` w sekcji `backend.environment` – najlepiej w osobnym pliku `docker-compose.override.yml`, którego instalator nie nadpisze:

```yaml
# /opt/homelabui/docker-compose.override.yml
services:
  backend:
    environment:
      HOMELAB_PROBLEMS_INTERVAL: PT2M
```

## 7. Serwer poczty (SMTP)

Poczta **nie jest** konfigurowana w `.env`. Administrator ustawia ją w aplikacji: **Powiadomienia → Serwer poczty**.

| Pole | Przykład |
|---|---|
| Serwer SMTP | `smtp.gmail.com`, `smtp.mailgun.org`, `192.168.1.10` |
| Port / szyfrowanie | `587` + STARTTLS (najczęściej), `465` + SSL/TLS, `25` + brak (przekaźnik w LAN) |
| Login / hasło | dane konta SMTP; hasło jest szyfrowane kluczem `ENCRYPTION_KEY` i nigdy nie wraca do przeglądarki |
| Adres nadawcy | `homelab@twojadomena.pl` |

Po zapisaniu użyj **„Wyślij test”**. Poczta służy do:

- linków ustawienia hasła dla kont założonych przez administratora,
- linków zaproszeń (gdy podano adres e-mail),
- resetu hasła przez użytkownika („Nie pamiętasz hasła?” – **link pojawia się na stronie logowania tylko, gdy poczta jest włączona**),
- powiadomień e-mail.

Bez poczty wszystko działa dalej: administrator widzi linki (ustawienia hasła, resetu, zaproszeń) w aplikacji i przekazuje je samodzielnie.

Gmail: włącz weryfikację dwuetapową na koncie Google i wygeneruj **hasło aplikacji** – zwykłe hasło nie zadziała.

## 8. HTTPS i reverse proxy

Do pracy w LAN wystarczy HTTP. **HTTPS jest potrzebny** do: kluczy dostępu (passkeys) spoza `localhost`, instalacji jako PWA na telefonie i dostępu z internetu.

Zasada: reverse proxy z certyfikatem kieruje ruch na `http://<serwer>:8080`. Potem w `.env`:

```dotenv
FRONTEND_URL=https://homelab.example.com
CORS_ALLOWED_ORIGINS=https://homelab.example.com
COOKIE_SECURE=true
# adres reverse proxy, jeśli działa na innym hoście lub w innym kontenerze:
EXTRA_TRUSTED_PROXIES=192.168.1.5
# gdy proxy działa na tym samym serwerze – nie wystawiaj portu na zewnątrz:
HTTP_BIND=127.0.0.1
```

i `sudo docker compose up -d`.

**Caddy** (automatyczny certyfikat Let's Encrypt):

```caddyfile
homelab.example.com {
    reverse_proxy 127.0.0.1:8080 {
        flush_interval -1
    }
}
```

**Nginx Proxy Manager:** nowy *Proxy Host* → Forward `http`, host serwera, port `8080`; zaznacz *Websockets Support*; w zakładce *SSL* wybierz certyfikat i *Force SSL*. W *Advanced* dodaj `proxy_buffering off;` (dla strumienia aktualizacji na żywo).

**Traefik** (w tym samym `docker-compose.override.yml`, gdy Traefik działa w Dockerze w sieci `proxy`):

```yaml
services:
  frontend:
    labels:
      - traefik.enable=true
      - traefik.http.routers.homelabui.rule=Host(`homelab.example.com`)
      - traefik.http.routers.homelabui.entrypoints=websecure
      - traefik.http.routers.homelabui.tls.certresolver=letsencrypt
      - traefik.http.services.homelabui.loadbalancer.server.port=8080
    networks: [homelabui, proxy]
networks:
  proxy:
    external: true
```

Wtedy dopisz podsieć sieci `proxy` do `EXTRA_TRUSTED_PROXIES` (sprawdzisz ją: `docker network inspect proxy`).

**Cloudflare Tunnel / Tailscale:** kieruj tunel na `http://localhost:8080`, ustaw `FRONTEND_URL` na publiczny adres https i `COOKIE_SECURE=true`.

## 9. Aktualizacje i wersje

Obrazy są publikowane w GitHub Container Registry:

| Tag | Co zawiera |
|---|---|
| `latest` | najnowsze wydanie (release) |
| `1.2.3` / `1.2` / `1` | konkretne wydanie / najnowsza poprawka 1.2 / najnowsze 1.x |
| `edge` | bieżący stan gałęzi `main` (wersja rozwojowa) |

Aktualizacja (dane i sekrety zostają):

```bash
cd /opt/homelabui && sudo docker compose pull && sudo docker compose up -d
```

albo ponowne uruchomienie instalatora. Przejście na konkretną wersję: ustaw `HOMELABUI_VERSION=1.2.3` w `.env`, potem `pull` i `up -d`. Zaleca się przypięcie wersji (np. `1.2`) na serwerach, na których zależy Ci na przewidywalności.

Migracje bazy wykonują się automatycznie przy starcie backendu. **Przed aktualizacją zrób kopię bazy** ([rozdział 10](#10-kopie-zapasowe-i-odtwarzanie)) – powrót do starszej wersji po migracji wymaga odtworzenia kopii.

Sprzątanie starych obrazów:

```bash
sudo docker image prune -f
```

## 10. Kopie zapasowe i odtwarzanie

Do pełnego odtworzenia potrzebujesz **dwóch rzeczy**: zrzutu bazy i pliku `.env` (bez `ENCRYPTION_KEY` zaszyfrowane sekrety integracji są nie do odczytania).

**Kopia bazy:**

```bash
cd /opt/homelabui && sudo docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > homelabui-$(date +%F).dump
```

**Kopia ustawień:**

```bash
sudo cp /opt/homelabui/.env /bezpieczne/miejsce/homelabui.env
```

Przykładowy wpis crona (codziennie o 3:15, 14 dni wstecz) – w `sudo crontab -e`:

```cron
15 3 * * * cd /opt/homelabui && docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > /var/backups/homelabui-$(date +\%F).dump && find /var/backups -name 'homelabui-*.dump' -mtime +14 -delete
```

**Odtwarzanie** (na tym samym lub nowym serwerze, z tym samym `.env`) – najpierw zatrzymaj aplikację i zostaw działającą tylko bazę:

```bash
cd /opt/homelabui && sudo docker compose stop frontend backend
```

```bash
sudo docker compose up -d postgres
```

```bash
sudo docker compose exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner' < homelabui-2026-11-28.dump
```

```bash
sudo docker compose up -d
```

Niezależnie od tego administrator może pobrać kopię **konfiguracji** (integracje, dashboardy, automatyzacje) jako plik JSON na stronie **Kopia zapasowa** w aplikacji – to wygodne przy przenosinach, ale nie zastępuje zrzutu bazy (historia, dziennik problemów i audytu nie są w pliku).

## 11. Sekrety – co generuje instalator i jak je wymienić

| Sekret | Do czego służy | Skutek zmiany |
|---|---|---|
| `POSTGRES_PASSWORD` | hasło użytkownika bazy | trzeba zmienić też w samej bazie (poniżej) |
| `JWT_SECRET` | podpis tokenów logowania | wszyscy zostaną wylogowani – nic więcej |
| `ENCRYPTION_KEY` | szyfrowanie sekretów integracji, kanałów powiadomień, 2FA i hasła SMTP | **bez procedury wymiany dane staną się nieczytelne** |

Instalator generuje je z `/dev/urandom` osobno dla każdej instalacji i zapisuje wyłącznie w `.env` (uprawnienia `600`). Nie trafiają do obrazów ani do repozytorium.

**Wymiana hasła do bazy:**

```bash
cd /opt/homelabui && NEW=$(head -c 48 /dev/urandom | base64 | tr -d '\n/+=' | cut -c1-40)
```

```bash
sudo docker compose exec -T postgres sh -c "psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -c \"ALTER USER \\\"\$POSTGRES_USER\\\" PASSWORD '$NEW'\""
```

```bash
sudo sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$NEW/" .env && sudo docker compose up -d
```

**Wymiana `JWT_SECRET`:** wpisz nową wartość i `sudo docker compose up -d`.

**Wymiana `ENCRYPTION_KEY`:**

1. Przenieś obecny klucz do `ENCRYPTION_KEYS_PREVIOUS`, a w `ENCRYPTION_KEY` wpisz nowy (`head -c 24 /dev/urandom | base64`).
2. `sudo docker compose up -d`.
3. W aplikacji: **Sekrety → Zaszyfruj ponownie**; sprawdź, że wszystko jest na nowym kluczu.
4. Usuń stary klucz z `ENCRYPTION_KEYS_PREVIOUS` i ponownie `up -d`.

**Zapomniane hasło administratora.** Najprościej: inny administrator generuje link resetu na stronie *Użytkownicy*, albo – gdy poczta jest włączona – „Nie pamiętasz hasła?” na stronie logowania. Gdy żadna z tych dróg nie jest dostępna, link resetu (ważny 30 minut) można utworzyć bezpośrednio w bazie – w miejsce `TWOJ_LOGIN` wpisz login konta:

```bash
cd /opt/homelabui && TOKEN=$(head -c 24 /dev/urandom | base64 | tr -d '/+=')
```

```bash
sudo docker compose exec -T postgres sh -c "psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\" -c \"INSERT INTO password_reset_tokens (id, token, expiry_date, user_id) SELECT gen_random_uuid(), '$TOKEN', now() + interval '30 minutes', id FROM users WHERE username = 'TWOJ_LOGIN'\""
```

```bash
echo "$(grep ^FRONTEND_URL= .env | cut -d= -f2-)/reset-password?token=$TOKEN"
```

Otwórz wypisany adres i ustaw nowe hasło. Warto mieć dwa konta administratorów albo włączoną pocztę, żeby nie było to potrzebne.

## 12. Budowanie obrazów ze źródeł

Bez rejestru, np. do testowania zmian:

```bash
git clone https://github.com/P-Michalski/HomeLabUI.git && cd HomeLabUI
```

```bash
sudo bash install.sh --build --dir /opt/homelabui
```

albo bezpośrednio w klonie (z własnym `.env` obok):

```bash
docker compose -f docker-compose.yml -f docker-compose.build.yml up -d --build
```

Obrazy osobno:

```bash
docker build -t homelabui-backend backend
```

```bash
docker build -t homelabui-frontend frontend
```

## 13. Rozwiązywanie problemów

Logi:

```bash
cd /opt/homelabui && sudo docker compose logs -f backend
```

| Objaw | Przyczyna i rozwiązanie |
|---|---|
| `POSTGRES_PASSWORD is not set` przy `docker compose up` | Brak `.env` obok `docker-compose.yml` albo brak wartości – uruchom instalator lub uzupełnij `.env`. |
| Backend restartuje się, w logach `password authentication failed` | Zmieniono `POSTGRES_PASSWORD` w `.env` po utworzeniu bazy – przywróć poprzednie hasło albo zmień je w bazie ([rozdział 11](#11-sekrety--co-generuje-instalator-i-jak-je-wymienić)). |
| `Encryption keys must be 16, 24 or 32 characters long` | Zły format `ENCRYPTION_KEY`. |
| Logowanie „nic nie robi”, a w przeglądarce widać 403 | Aplikacja otwierana pod adresem innym niż `FRONTEND_URL` za reverse proxy z HTTPS – dopisz ten adres do `CORS_ALLOWED_ORIGINS`. |
| Po zalogowaniu od razu wylogowuje | `COOKIE_SECURE=true` przy dostępie przez HTTP – ustaw `false` albo używaj HTTPS. |
| `Pool overlaps with other one on this address space` | Podsieć `HOMELABUI_SUBNET` koliduje z inną siecią Dockera – zmień ją w `.env`. |
| Port zajęty (`address already in use`) | Zmień `HTTP_PORT` w `.env`. |
| Widżety odświeżają się co 30 s zamiast na żywo | Reverse proxy buforuje SSE – wyłącz buforowanie dla `/api/live` (patrz [rozdział 8](#8-https-i-reverse-proxy)). |
| Wszyscy użytkownicy dzielą limit 5 logowań/min, w audycie widać adres proxy | Dodaj adres reverse proxy do `EXTRA_TRUSTED_PROXIES`. |
| Passkeys nie działają | Wymagają HTTPS (lub `localhost`) i otwierania aplikacji dokładnie pod `FRONTEND_URL`. |
| Brak „Nie pamiętasz hasła?” na stronie logowania | To celowe, dopóki poczta nie jest włączona w *Powiadomienia → Serwer poczty*. |

Stan kontenerów i ich health-check:

```bash
sudo docker compose ps
```

## 14. Odinstalowanie

Zatrzymanie i usunięcie kontenerów (dane zostają w wolumenie):

```bash
cd /opt/homelabui && sudo docker compose down
```

Usunięcie **wszystkiego łącznie z danymi** (nieodwracalne – najpierw zrób kopię):

```bash
cd /opt/homelabui && sudo docker compose down -v
```

```bash
sudo rm -r /opt/homelabui
```
