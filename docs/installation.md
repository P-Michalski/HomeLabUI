# Instalacja i wdrożenie HomeLabUI na serwerze

Ten dokument opisuje krok po kroku, jak uruchomić HomeLabUI na własnym serwerze w kontenerach Dockera. Omawia też aktualizacje, HTTPS, kopie zapasowe, sekrety i rozwiązywanie problemów. Ustawienia i funkcje aplikacji opisuje szczegółowo [deployment.md](deployment.md), a agentów hostów – [agents.md](agents.md).

Spis treści:

1. [Jak to jest zbudowane](#1-jak-to-jest-zbudowane)
2. [Wymagania](#2-wymagania)
3. [Instalacja jednym poleceniem](#3-instalacja-jednym-poleceniem)
4. [Instalacja na Proxmox VE (kontener LXC)](#4-instalacja-na-proxmox-ve-kontener-lxc)
5. [Instalacja ręczna](#5-instalacja-ręczna)
6. [Pierwsze logowanie](#6-pierwsze-logowanie)
7. [Konfiguracja – plik `.env`](#7-konfiguracja--plik-env)
8. [HTTPS: certyfikat własny, Let's Encrypt albo własny reverse proxy](#8-https-certyfikat-własny-lets-encrypt-albo-własny-reverse-proxy)
9. [Serwer poczty (SMTP)](#9-serwer-poczty-smtp)
10. [Aktualizacje i wersje](#10-aktualizacje-i-wersje)
11. [Kopie zapasowe i odtwarzanie](#11-kopie-zapasowe-i-odtwarzanie)
12. [Sekrety – co generuje instalator i jak je wymienić](#12-sekrety--co-generuje-instalator-i-jak-je-wymienić)
13. [Budowanie obrazów ze źródeł](#13-budowanie-obrazów-ze-źródeł)
14. [Rozwiązywanie problemów](#14-rozwiązywanie-problemów)
15. [Odinstalowanie](#15-odinstalowanie)

---

## 1. Jak to jest zbudowane

Aplikację tworzą dwa kontenery opisane w `deploy/compose.yaml` – baza i jeden obraz z całą aplikacją:

```
 przeglądarka ──HTTPS──▶ app ┌ Caddy (porty 80/443)
                              │   /        → aplikacja Angular (pliki statyczne)
                              │   /api/*   → backend (127.0.0.1:8080)
                              └ backend (Spring Boot + programy agentów; port 8080 tylko wewnątrz kontenera)
                           │
                           ▼
                        db (PostgreSQL 17; tylko w sieci wewnętrznej, dane w wolumenie)
```

| Kontener | Obraz | Rola |
|---|---|---|
| `app` | `ghcr.io/p-michalski/homelabui` | Cała aplikacja w jednym obrazie (`Dockerfile` w katalogu głównym repozytorium). **Caddy** serwuje aplikację Angular po **HTTPS** (domyślnie własny urząd certyfikacji, opcjonalnie Let's Encrypt), przekazuje `/api` do backendu (strumień `/api/live` bez buforowania) i udostępnia certyfikat główny do zaufania na urządzeniach. **Backend** – API (Java 21, Spring Boot) razem z programami agentów (amd64/arm64), które wydaje hostom; przy starcie sam zakłada i migruje schemat bazy (Flyway). Oba procesy działają jako użytkownik bez uprawnień roota; gdy jeden się zatrzyma, kontener kończy pracę i Docker uruchamia go od nowa. Jedyny kontener z opublikowanymi portami. |
| `db` | `postgres:17-alpine` | Baza danych, dane w wolumenie `db`. |

Najważniejsze cechy:

- **Baza i backend nie są dostępne z zewnątrz** – porty ma tylko Caddy, a backend nasłuchuje wyłącznie wewnątrz kontenera `app`.
- **Każda instalacja ma własne sekrety**: hasło do bazy, klucz podpisu tokenów i klucz szyfrowania. Generuje je instalator. Ten sam plik `.env` zasila kontener bazy i aplikacji, więc baza od razu powstaje z wygenerowanym hasłem.
- **Pierwszy administrator jest taki sam wszędzie** (`Admin` / `Zaq12wsxcde3!`). Przy pierwszym logowaniu aplikacja wymusza ustawienie własnego loginu, e-maila i hasła – do tego czasu konto nie może nic innego.
- **Konta zakłada wyłącznie administrator** (strona *Użytkownicy*) albo osoba z jednorazowym linkiem zaproszenia od administratora. Samodzielnej rejestracji nie ma.
- **Logowanie** odbywa się loginem i hasłem (+ opcjonalnie kod z aplikacji TOTP) albo kluczem dostępu (passkey), także sprzętowym kluczem bezpieczeństwa, np. YubiKey (dodawanym na stronie **Bezpieczeństwo**). Logowania przez GitHub i Google nie ma.
- **Serwer poczty ustawia się w aplikacji**, a nie w zmiennych środowiskowych ([rozdział 9](#9-serwer-poczty-smtp)).

## 2. Wymagania

- Linux na **amd64** lub **arm64** (Debian, Ubuntu, Raspberry Pi OS 64-bit, maszyna wirtualna albo kontener LXC na Proxmoksie).
- **Docker** z wtyczką **Compose v2**. Na Debianie i Ubuntu instalator doinstaluje go sam; na innych systemach zainstaluj go wcześniej: <https://docs.docker.com/engine/install/>.
- Ok. **2 GB RAM** i **10 GB** dysku (tyle przydziela skrypt dla Proxmoksa).
- Wolne porty **80** i **443** (można je zmienić, [rozdział 7](#7-konfiguracja--plik-env)).
- Dostęp do internetu podczas instalacji (obrazy z `ghcr.io`).

## 3. Instalacja jednym poleceniem

Na dowolnym hoście z Debianem lub Ubuntu, jako root:

```bash
curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/install.sh | sudo bash
```

Instalator:

1. doinstalowuje brakujące narzędzia i Dockera (Debian/Ubuntu);
2. wybiera najnowsze wydanie (release) albo – przed pierwszym wydaniem – gałąź `main`, i pobiera z niej `compose.yaml` do `/opt/homelabui`;
3. **przy pierwszym uruchomieniu** zapisuje `/opt/homelabui/.env` z sekretami wygenerowanymi dla tego serwera (uprawnienia `600`), adresem hosta i strefą czasową;
4. pobiera obrazy, uruchamia stos i czeka, aż aplikacja odpowie;
5. wypisuje adres i dane pierwszego logowania.

Ponowne uruchomienie **nie nadpisuje** `.env` (sekrety i dane zostają): pobiera nowy `compose.yaml` i obrazy, czyli **aktualizuje** aplikację.

Opcje to zmienne środowiskowe podawane przed `bash`:

```bash
curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/install.sh | sudo HOMELABUI_HOST=homelab.lan bash
```

| Zmienna | Znaczenie | Domyślnie |
|---|---|---|
| `HOMELABUI_HOST` | Nazwa, pod którą aplikacja będzie otwierana, np. `homelab.lan`. Adres IP działa dodatkowo. | adres IP hosta |
| `HOMELABUI_TLS` | `internal` (własny urząd certyfikacji Caddy), adres e-mail (certyfikat Let's Encrypt dla domeny publicznej) albo `off` (samo HTTP za Twoim reverse proxy) – patrz [rozdział 8](#8-https-certyfikat-własny-lets-encrypt-albo-własny-reverse-proxy). | `internal` |
| `HOMELABUI_TRUSTED_PROXIES` | Przy `HOMELABUI_TLS=off`: adres Twojego reverse proxy, np. `192.168.1.5`. | – |
| `HOMELABUI_REF` | Gałąź albo tag do zainstalowania, np. `v1.2.0`. | najnowsze wydanie |
| `HOMELABUI_SOURCE` | `1` buduje obrazy ze źródeł na serwerze zamiast je pobierać. | `0` |
| `HOMELABUI_DIR` | Katalog instalacji. | `/opt/homelabui` |

> **Wolisz przeczytać skrypt przed uruchomieniem?**
> ```bash
> curl -fsSLO https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/install.sh
> ```
> ```bash
> less install.sh
> ```
> ```bash
> sudo bash install.sh
> ```
> Każde wydanie zawiera też `install.sh` i plik `SHA256SUMS` do sprawdzenia sumy kontrolnej.

## 4. Instalacja na Proxmox VE (kontener LXC)

W powłoce węzła Proxmoksa (jako root):

```bash
bash -c "$(curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/proxmox-lxc.sh)"
```

Skrypt tworzy nieuprzywilejowany kontener Debian 13 z Dockerem w środku (2 rdzenie, 2 GB RAM, 10 GB dysku, DHCP) i uruchamia w nim instalator. Ustawienia zmieniasz zmiennymi, np.:

```bash
CTID=150 RAM=3072 STORAGE=local-zfs IP=192.168.1.50/24 GATEWAY=192.168.1.1 HOMELABUI_HOST=homelab.lan bash -c "$(curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/proxmox-lxc.sh)"
```

Pełna lista zmiennych jest w nagłówku `deploy/proxmox-lxc.sh`. Aktualizacja później (w miejsce `150` wpisz numer kontenera):

```bash
pct exec 150 -- bash -c "curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/install.sh | bash"
```

Bez dostępu do GitHuba (np. prywatna kopia) można przekazać archiwum źródeł: `HOMELABUI_ARCHIVE=/root/homelabui.tar.gz` – obrazy zostaną zbudowane w kontenerze.

## 5. Instalacja ręczna

Dla osób, które chcą wszystko kontrolować (Portainer, Dockge, inny system niż Debian).

**Krok 1 – katalog i pliki:**

```bash
sudo mkdir -p /opt/homelabui && cd /opt/homelabui
```

```bash
sudo curl -fsSLO https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/compose.yaml
```

```bash
sudo curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/.env.example -o .env
```

```bash
sudo chmod 600 .env
```

**Krok 2 – wygeneruj sekrety** i wpisz je w `.env` w miejsce `CHANGE_ME`:

```bash
echo "POSTGRES_PASSWORD=$(openssl rand -hex 24)"
```

```bash
echo "JWT_SECRET=$(openssl rand -base64 64 | tr -d '\n')"
```

```bash
echo "ENCRYPTION_KEY=$(openssl rand -hex 16)"
```

`JWT_SECRET` to Base64 z co najmniej 32 bajtów (zalecane 64), `ENCRYPTION_KEY` ma dokładnie 16, 24 lub 32 znaki.

**Krok 3 – adresy.** Ustaw w `.env` co najmniej `HOMELABUI_SITE`, `HOMELABUI_DEFAULT_SNI`, `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS` i `TZ` (opis w [rozdziale 7](#7-konfiguracja--plik-env)), np.:

```dotenv
HOMELABUI_SITE=homelab.lan, 192.168.1.50
HOMELABUI_DEFAULT_SNI=192.168.1.50
FRONTEND_URL=https://homelab.lan
CORS_ALLOWED_ORIGINS=https://192.168.1.50
TZ=Europe/Warsaw
```

**Krok 4 – uruchom i sprawdź:**

```bash
sudo docker compose up -d
```

```bash
sudo docker compose ps
```

Oba kontenery powinny mieć status `healthy` (pierwszy start trwa 1–2 minuty, bo backend zakłada schemat bazy). Na koniec sprawdź odpowiedź API:

```bash
curl -sk https://127.0.0.1/api/auth/features
```

Odpowiedź `{"passwordResetByEmail":false}` oznacza, że Caddy, backend i baza działają.

## 6. Pierwsze logowanie

1. Otwórz adres z `FRONTEND_URL` (np. `https://192.168.1.50`). Przy `HOMELABUI_TLS=internal` przeglądarka ostrzeże o certyfikacie – patrz [rozdział 8](#8-https-certyfikat-własny-lets-encrypt-albo-własny-reverse-proxy).
2. Zaloguj się danymi domyślnymi:
   - login: **`Admin`**
   - hasło: **`Zaq12wsxcde3!`**
3. Aplikacja od razu przeniesie Cię na ekran **„Ustaw swoje konto administratora”**. Podaj własny login, adres e-mail i hasło: min. 8 znaków, wielka i mała litera, cyfra oraz jeden ze znaków `@$!%*?&`. Domyślne wartości (`admin`, `admin@homelabui.local`, `Zaq12wsxcde3!`) nie zostaną przyjęte.
4. Po zapisaniu domyślne dane przestają działać, inne sesje tego konta zostają wylogowane, a Ty trafiasz na dashboard.

Dopóki dane nie zostaną zmienione, serwer odrzuca każde inne żądanie tego konta (`403 CREDENTIALS_CHANGE_REQUIRED`). Nawet ktoś znający domyślne hasło nie odczyta ani nie zmieni niczego poza samym ustawieniem danych. **Zrób to od razu po instalacji**, zanim udostępnisz aplikację w sieci.

Dalej warto:

- **Bezpieczeństwo** (menu konta): włączyć logowanie dwuetapowe albo dodać klucz dostępu (passkey).
- **Powiadomienia → Serwer poczty**: ustawić SMTP ([rozdział 9](#9-serwer-poczty-smtp)).
- **Użytkownicy**: założyć konta domownikom albo utworzyć linki zaproszeń.
- **Agenci**: zainstalować agenta na hostach, które mają być monitorowane ([agents.md](agents.md)).

## 7. Konfiguracja – plik `.env`

Wszystkie ustawienia są w `/opt/homelabui/.env` (opisany wzór: `deploy/.env.example`). Zmiany zastosujesz poleceniem:

```bash
cd /opt/homelabui && sudo docker compose up -d
```

| Zmienna | Opis | Domyślnie |
|---|---|---|
| `HOMELABUI_SITE` | Nazwy i adresy, na które odpowiada Caddy, po przecinku. | adres hosta |
| `HOMELABUI_TLS` | `internal`, adres e-mail (Let's Encrypt) albo `off`. | `internal` |
| `HOMELABUI_DEFAULT_SNI` | Certyfikat dla połączeń po samym adresie IP (przeglądarka nie podaje wtedy nazwy). | IP hosta |
| `HOMELABUI_TRUSTED_PROXIES` | Przy `off`: adresy/sieci Twojego reverse proxy, którego nagłówkom `X-Forwarded-*` Caddy wierzy. | puste |
| `FRONTEND_URL` | Adres otwierany w przeglądarce (zawsze `https://`). Wskazują na niego linki w e-mailach i powiadomieniach; passkeys działają tylko na nim. | `https://<host>` |
| `CORS_ALLOWED_ORIGINS` | Inne adresy, pod którymi otwierana jest aplikacja, po przecinku. | `https://<IP>` |
| `HOMELABUI_HTTP_PORT`, `HOMELABUI_HTTPS_PORT` | Porty na hoście. | `80`, `443` |
| `HOMELABUI_BIND` | Interfejs nasłuchu: `0.0.0.0` (wszystkie) albo `127.0.0.1` (tylko reverse proxy na tym hoście). | `0.0.0.0` |
| `HOMELABUI_IMAGE` | Obraz aplikacji – zmień, żeby użyć własnego buildu albo innego rejestru. | `ghcr.io/p-michalski/homelabui` |
| `HOMELABUI_VERSION` | Wersja obrazu: `edge`, `latest`, `1.2.3` albo `1.2` ([rozdział 10](#10-aktualizacje-i-wersje)). | wersja z instalacji |
| `TZ` | Strefa czasowa, np. `Europe/Warsaw` – używają jej automatyzacje „o godzinie”. | wykryta / `UTC` |
| `POSTGRES_PASSWORD`, `JWT_SECRET`, `ENCRYPTION_KEY` | Sekrety ([rozdział 12](#12-sekrety--co-generuje-instalator-i-jak-je-wymienić)). | generowane |
| `ENCRYPTION_KEYS_PREVIOUS` | Poprzednie klucze szyfrowania podczas ich wymiany. | puste |
| `PASSKEYS_RP_ID` | Domena kluczy dostępu, np. `example.lan`, gdy mają działać w subdomenach. Zmiana unieważnia istniejące klucze. | host z `FRONTEND_URL` |
| `AUDIT_RETENTION_DAYS` | Ile dni trzymać dziennik audytu (`0` = zawsze). | `365` |
| `AGENT_CA` | Skąd backend bierze certyfikat główny dla agentów; puste, gdy certyfikat jest publicznie zaufany. | plik urzędu Caddy w `/data` |

`.env` trafia w całości do kontenera aplikacji (`env_file`), więc można w nim ustawić także zaawansowane opcje z [deployment.md](deployment.md), np. `HOMELAB_PROBLEMS_INTERVAL=PT2M`.

> `POSTGRES_PASSWORD` jest czytane przez obraz PostgreSQL **tylko przy tworzeniu bazy**. Zmiana w `.env` po instalacji nie zmienia hasła w istniejącej bazie – instrukcja jest w [rozdziale 12](#12-sekrety--co-generuje-instalator-i-jak-je-wymienić).

## 8. HTTPS: certyfikat własny, Let's Encrypt albo własny reverse proxy

Aplikacja zawsze działa po HTTPS: tego wymagają klucze dostępu (passkeys), instalacja jako aplikacja (PWA) na telefonie i bezpieczne ciasteczka sesji. Do wyboru są trzy tryby (`HOMELABUI_TLS`).

### `internal` – sieć domowa (domyślnie)

Caddy tworzy własny urząd certyfikacji i wystawia nim certyfikat. Przeglądarki ostrzegają, dopóki nie zaufasz certyfikatowi głównemu:

1. Pobierz `https://<adres>/homelabui-ca.crt`.
2. Zainstaluj go jako zaufany certyfikat główny na każdym urządzeniu (Windows: *Zaufane główne urzędy certyfikacji*; macOS: Pęk kluczy → *Zawsze ufaj*; Android: *Ustawienia → Zabezpieczenia → Zainstaluj certyfikat CA*; iOS: zainstaluj profil i włącz go w *Ogólne → To urządzenie → Zaufanie certyfikatom*).

Wolumenu `caddy-data` nie usuwaj – zawiera klucz urzędu; nowy urząd oznacza ponowną instalację certyfikatu na urządzeniach. Passkeys wymagają **nazwy**, nie adresu IP: ustaw `HOMELABUI_HOST` (albo `FRONTEND_URL` i `HOMELABUI_SITE`) na nazwę rozwiązywaną przez lokalny DNS.

### Adres e-mail – domena publiczna z Let's Encrypt

Dla domeny dostępnej z internetu (porty 80 i 443 przekierowane na serwer):

```bash
curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/install.sh | sudo HOMELABUI_HOST=homelab.example.com HOMELABUI_TLS=ty@example.com bash
```

### `off` – za Twoim własnym reverse proxy

Gdy masz już Nginx Proxy Managera, Traefika, Caddy na innym hoście albo Cloudflare Tunnel, który obsługuje HTTPS, HomeLabUI może nasłuchiwać po samym HTTP na porcie 80:

```dotenv
HOMELABUI_TLS=off
# adres Twojego reverse proxy (albo sieć, np. 172.18.0.0/16, gdy działa w Dockerze na tym samym hoście):
HOMELABUI_TRUSTED_PROXIES=192.168.1.5
# publiczny adres, pod którym proxy wystawia aplikację:
FRONTEND_URL=https://homelab.example.com
CORS_ALLOWED_ORIGINS=https://homelab.example.com
# opcjonalnie: inny port i tylko lokalny dostęp, gdy proxy działa na tym samym hoście
HOMELABUI_HTTP_PORT=8080
HOMELABUI_BIND=127.0.0.1
```

Potem uruchom `sudo docker compose up -d`. W reverse proxy kieruj ruch na `http://<serwer>:<HOMELABUI_HTTP_PORT>` i:

- przekazuj nagłówki `X-Forwarded-For` i `X-Forwarded-Proto` (wszystkie popularne proxy robią to domyślnie);
- wyłącz buforowanie odpowiedzi dla `/api/live` (aktualizacje na żywo). W Nginx Proxy Managerze dodaj w *Advanced* `proxy_buffering off;`, w Caddy `flush_interval -1`.

Tylko adresy z `HOMELABUI_TRUSTED_PROXIES` mogą podać adres klienta. Do backendu trafia zawsze jeden, sprawdzony adres, więc klient nie może podrobić swojego IP, żeby obejść limit 5 prób logowania na minutę.

## 9. Serwer poczty (SMTP)

Poczty **nie** konfiguruje się w `.env`. Robi to administrator w aplikacji: **Powiadomienia → Serwer poczty**.

| Pole | Przykład |
|---|---|
| Serwer SMTP | `smtp.gmail.com`, `smtp.mailgun.org`, `192.168.1.10` |
| Port / szyfrowanie | `587` + STARTTLS (najczęściej), `465` + SSL/TLS, `25` + brak (przekaźnik w LAN) |
| Login / hasło | Dane konta SMTP. Hasło jest szyfrowane kluczem `ENCRYPTION_KEY` i nigdy nie wraca do przeglądarki. |
| Adres nadawcy | `homelab@twojadomena.pl` |

Po zapisaniu użyj **„Wyślij test”**. Poczta służy do:

- linków ustawienia hasła dla kont założonych przez administratora;
- linków zaproszeń (gdy podano e-mail);
- resetu hasła przez samego użytkownika – link **„Nie pamiętasz hasła?” pojawia się na stronie logowania tylko wtedy, gdy poczta jest włączona**;
- powiadomień e-mail.

Bez poczty wszystko działa dalej: administrator widzi linki w aplikacji i przekazuje je sam. Przy Gmailu potrzebne jest **hasło aplikacji** (wymaga włączonej weryfikacji dwuetapowej na koncie Google); zwykłe hasło nie zadziała.

## 10. Aktualizacje i wersje

Obraz `ghcr.io/p-michalski/homelabui` (amd64 i arm64):

| Tag | Zawartość |
|---|---|
| `latest` | najnowsze wydanie |
| `1.2.3`, `1.2`, `1` | konkretne wydanie / najnowsza poprawka 1.2 / najnowsze 1.x |
| `edge` | bieżący stan gałęzi `main` (wersja rozwojowa) |

Instalator ustawia `HOMELABUI_VERSION` na najnowsze wydanie (albo `edge`, dopóki nie ma żadnego). Uruchomiony ponownie przenosi instalację na nowsze wydanie. To zalecany sposób aktualizacji:

```bash
curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/install.sh | sudo bash
```

Ręcznie (pobiera obrazy wersji ustawionej w `.env`):

```bash
cd /opt/homelabui && sudo docker compose pull && sudo docker compose up -d
```

**Instalacje sprzed połączenia obrazów** (osobne kontenery `web` i `backend`, obrazy `homelabui-web` i `homelabui-backend`) przenosi na jeden kontener `app` samo ponowne uruchomienie instalatora – pobiera nowy `compose.yaml`, a `--remove-orphans` usuwa stare kontenery. Przy ręcznej aktualizacji pobierz najpierw nowy `compose.yaml` i dodaj `--remove-orphans` do `docker compose up -d`. Wolumeny z bazą i certyfikatami Caddy zostają te same.

Administrator widzi w menu bocznym numer wersji i powiadomienie, gdy wyjdzie nowsze wydanie. Migracje bazy wykonują się same przy starcie backendu. **Przed aktualizacją zrób kopię bazy** ([rozdział 11](#11-kopie-zapasowe-i-odtwarzanie)) – powrót do starszej wersji po migracji wymaga odtworzenia kopii.

## 11. Kopie zapasowe i odtwarzanie

Do pełnego odtworzenia potrzebujesz **zrzutu bazy** i **pliku `.env`** – bez `ENCRYPTION_KEY` zaszyfrowane sekrety integracji są nie do odczytania. Warto też zachować wolumen `caddy-data` (urząd certyfikacji).

Kopia bazy:

```bash
cd /opt/homelabui && sudo docker compose exec -T db pg_dump -U homelabui -d homelabdb -Fc > homelabui-$(date +%F).dump
```

Kopia ustawień:

```bash
sudo cp /opt/homelabui/.env /bezpieczne/miejsce/homelabui.env
```

Codzienna kopia o 3:15 z przechowywaniem przez 14 dni – wpis do `sudo crontab -e`:

```cron
15 3 * * * cd /opt/homelabui && docker compose exec -T db pg_dump -U homelabui -d homelabdb -Fc > /var/backups/homelabui-$(date +\%F).dump && find /var/backups -name 'homelabui-*.dump' -mtime +14 -delete
```

**Odtwarzanie** (na tym samym albo nowym serwerze, z tym samym `.env`). Najpierw zatrzymaj aplikację i zostaw działającą tylko bazę:

```bash
cd /opt/homelabui && sudo docker compose stop app
```

```bash
sudo docker compose up -d db
```

Wczytaj zrzut (w miejsce daty wpisz nazwę swojego pliku):

```bash
sudo docker compose exec -T db pg_restore -U homelabui -d homelabdb --clean --if-exists --no-owner < homelabui-2026-12-01.dump
```

Uruchom resztę stosu:

```bash
sudo docker compose up -d
```

Niezależnie od tego administrator może pobrać kopię **konfiguracji** (integracje, dashboardy, automatyzacje) jako plik JSON na stronie **Kopia zapasowa**. To wygodne przy przenosinach, ale nie zastępuje zrzutu bazy.

## 12. Sekrety – co generuje instalator i jak je wymienić

| Sekret | Do czego służy | Skutek zmiany |
|---|---|---|
| `POSTGRES_PASSWORD` | hasło użytkownika bazy | trzeba je zmienić także w samej bazie (poniżej) |
| `JWT_SECRET` | podpis tokenów logowania | wszyscy zostaną wylogowani |
| `ENCRYPTION_KEY` | szyfrowanie sekretów integracji, kanałów powiadomień, 2FA i hasła SMTP | **bez procedury wymiany dane staną się nieczytelne** |

Instalator generuje je przez `openssl rand` osobno dla każdej instalacji i zapisuje wyłącznie w `.env` (uprawnienia `600`). Nie trafiają do obrazów ani do repozytorium.

**Wymiana hasła do bazy** – wygeneruj nowe hasło:

```bash
cd /opt/homelabui && NEW=$(openssl rand -hex 24)
```

Zmień je w bazie:

```bash
sudo docker compose exec -T db psql -U homelabui -d homelabdb -c "ALTER USER homelabui PASSWORD '$NEW'"
```

Zapisz je w `.env` i uruchom ponownie stos:

```bash
sudo sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$NEW/" .env && sudo docker compose up -d
```

**Wymiana `JWT_SECRET`:** wpisz nową wartość i uruchom `sudo docker compose up -d`.

**Wymiana `ENCRYPTION_KEY`:**

1. Przenieś obecny klucz do `ENCRYPTION_KEYS_PREVIOUS`, a w `ENCRYPTION_KEY` wpisz nowy (`openssl rand -hex 16`).
2. Uruchom `sudo docker compose up -d`.
3. W aplikacji kliknij **Sekrety → Zaszyfruj ponownie** i sprawdź, że wszystko jest na nowym kluczu.
4. Usuń stary klucz z `ENCRYPTION_KEYS_PREVIOUS` i ponownie uruchom `up -d`.

**Zapomniane hasło administratora.** Najprościej: inny administrator generuje link resetu na stronie *Użytkownicy*, albo – gdy poczta jest włączona – użyj „Nie pamiętasz hasła?”. Gdy żadna z tych dróg nie jest dostępna, utwórz link resetu (ważny 30 minut) bezpośrednio w bazie. Najpierw wygeneruj token:

```bash
cd /opt/homelabui && TOKEN=$(openssl rand -hex 24)
```

Zapisz go w bazie – w miejsce `TWOJ_LOGIN` wpisz login konta:

```bash
sudo docker compose exec -T db psql -U homelabui -d homelabdb -c "INSERT INTO password_reset_tokens (id, token, expiry_date, user_id) SELECT gen_random_uuid(), '$TOKEN', now() + interval '30 minutes', id FROM users WHERE username = 'TWOJ_LOGIN'"
```

Wypisz link:

```bash
echo "$(grep ^FRONTEND_URL= .env | cut -d= -f2-)/reset-password?token=$TOKEN"
```

Otwórz go i ustaw nowe hasło.

## 13. Budowanie obrazów ze źródeł

Na serwerze, bez rejestru obrazów:

```bash
curl -fsSL https://raw.githubusercontent.com/P-Michalski/HomeLabUI/main/deploy/install.sh | sudo HOMELABUI_SOURCE=1 HOMELABUI_REF=main bash
```

W klonie repozytorium (z własnym `deploy/.env`):

```bash
cd deploy && docker compose up -d --build
```

Sam obraz – z katalogu głównego repozytorium (agent, backend i frontend budują się razem):

```bash
docker build -t homelabui .
```

Żeby compose uruchamiał ten obraz, ustaw w `.env` `HOMELABUI_IMAGE=homelabui` i `HOMELABUI_VERSION=latest`.

## 14. Rozwiązywanie problemów

Logi aplikacji (Caddy i backend):

```bash
cd /opt/homelabui && sudo docker compose logs -f app
```

| Objaw | Przyczyna i rozwiązanie |
|---|---|
| `Set POSTGRES_PASSWORD in .env` | Brak `.env` obok `compose.yaml` albo brak wartości – uruchom instalator albo uzupełnij `.env`. |
| Backend restartuje się, w logach `password authentication failed` | `POSTGRES_PASSWORD` zmieniono w `.env` po utworzeniu bazy – przywróć poprzednie albo zmień hasło w bazie ([rozdział 12](#12-sekrety--co-generuje-instalator-i-jak-je-wymienić)). |
| Ostrzeżenie o certyfikacie w przeglądarce | Tryb `internal` – zaufaj `https://<adres>/homelabui-ca.crt` ([rozdział 8](#8-https-certyfikat-własny-lets-encrypt-albo-własny-reverse-proxy)). |
| Połączenie po IP zrywa się z błędem TLS | `HOMELABUI_DEFAULT_SNI` musi być adresem IP hosta. |
| Logowanie odrzucone (403), gdy aplikacja jest otwierana pod innym adresem | Dopisz ten adres do `CORS_ALLOWED_ORIGINS` i `HOMELABUI_SITE`. |
| Za własnym proxy: wszyscy dzielą limit logowań, w audycie widać adres proxy | Ustaw `HOMELABUI_TRUSTED_PROXIES` na adres proxy. |
| Widżety odświeżają się co 30 s zamiast na żywo | Reverse proxy buforuje `/api/live` – wyłącz buforowanie ([rozdział 8](#8-https-certyfikat-własny-lets-encrypt-albo-własny-reverse-proxy)). |
| Passkeys nie działają | Wymagają zaufanego certyfikatu, nazwy (nie IP) i otwierania aplikacji dokładnie pod `FRONTEND_URL`. |
| Brak „Nie pamiętasz hasła?” | To celowe, dopóki poczta nie jest włączona w *Powiadomienia → Serwer poczty*. |
| Port 80/443 zajęty | Zmień `HOMELABUI_HTTP_PORT` / `HOMELABUI_HTTPS_PORT` albo użyj trybu `off`. |

Stan kontenerów i ich health-checków:

```bash
sudo docker compose ps
```

## 15. Odinstalowanie

Zatrzymanie i usunięcie kontenerów (dane zostają w wolumenach):

```bash
cd /opt/homelabui && sudo docker compose down
```

Usunięcie **wszystkiego łącznie z danymi i urzędem certyfikacji** (nieodwracalne – najpierw zrób kopię):

```bash
cd /opt/homelabui && sudo docker compose down -v
```

```bash
sudo rm -r /opt/homelabui
```
