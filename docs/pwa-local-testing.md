# Lokalne testowanie aplikacji instalowalnej (PWA)

Instrukcja krok po kroku: jak na własnym komputerze (i telefonie) sprawdzić, że HomeLabUI instaluje się jako aplikacja,
działa jej service worker, startuje bez sieci i pokazuje komunikat o nowej wersji. Opis samej funkcji: [docs/pwa.md](pwa.md).

Spis treści:

1. [Dlaczego nie `ng serve`](#1-dlaczego-nie-ng-serve)
2. [Przygotowanie: backend i build produkcyjny](#2-przygotowanie-backend-i-build-produkcyjny)
3. [Uruchomienie: `npm run serve:pwa`](#3-uruchomienie-npm-run-servepwa)
4. [Sprawdzenie w Chrome / Edge (DevTools)](#4-sprawdzenie-w-chrome--edge-devtools)
5. [Instalacja na komputerze](#5-instalacja-na-komputerze)
6. [Telefon z Androidem](#6-telefon-z-androidem)
7. [iPhone i iPad](#7-iphone-i-ipad)
8. [Tryb offline](#8-tryb-offline)
9. [Aktualizacja do nowej wersji](#9-aktualizacja-do-nowej-wersji)
10. [Ikony i logo](#10-ikony-i-logo)
11. [Pełny stos jak na serwerze (Docker + Caddy)](#11-pełny-stos-jak-na-serwerze-docker--caddy)
12. [Sprzątanie: odinstalowanie i reset](#12-sprzątanie-odinstalowanie-i-reset)
13. [Lista kontrolna](#13-lista-kontrolna)
14. [Najczęstsze problemy](#14-najczęstsze-problemy)

---

## 1. Dlaczego nie `ng serve`

Service worker jest rejestrowany **tylko w buildzie produkcyjnym** (`provideServiceWorker(..., {enabled: !isDevMode()})`
w `app.config.ts`), a plik `ngsw.json`, z którego korzysta, powstaje dopiero przy `ng build`. Serwer deweloperski
(`ng serve`, port 4200) nadaje się do pracy nad kodem, ale nie do testowania PWA: nie ma tam service workera, trybu
offline ani komunikatu o aktualizacji.

Do testów służy więc build produkcyjny serwowany tak, jak robi to Caddy w obrazie `web`:

- pliki z `frontend/dist/frontend/browser`,
- `index.html` dla adresów aplikacji (`/dashboard`, `/widget-builder`…), żeby działało odświeżanie na podstronie,
- te same nagłówki `Cache-Control` (`no-cache` dla `index.html`, `sw.js`, `ngsw-worker.js`, `ngsw.json`, manifestu;
  rok dla plików z hashem w nazwie),
- `/api/*` przekazywane do backendu (z natychmiastowym przekazywaniem strumienia `/api/live`).

Robi to skrypt `frontend/scripts/serve-pwa.mjs` (sam Node, bez zależności).

> Przeglądarki instalują aplikacje i uruchamiają service workery **tylko na HTTPS albo na `localhost`**. Na komputerze
> wystarczy więc `http://localhost`. Telefon potrzebuje albo przekierowania portu na swój `localhost` (Android, rozdz. 6),
> albo zaufanego HTTPS (iPhone, rozdz. 7).

## 2. Przygotowanie: backend i build produkcyjny

Baza i backend jak przy zwykłym developmencie (README, sekcja *Development*):

```bash
docker compose -f backend/compose.yaml up -d
```

```bash
cd backend && mvn spring-boot:run
```

Backend słucha na `http://localhost:8080`. Ciasteczko sesji ma lokalnie `Secure=false` (`COOKIE_SECURE` domyślnie
`false`), więc logowanie działa także po zwykłym HTTP.

Build produkcyjny frontendu:

```bash
cd frontend && npm ci && npm run build
```

Po buildzie w `frontend/dist/frontend/browser` muszą być m.in. `index.html`, `sw.js`, `ngsw-worker.js`, `ngsw.json`,
`manifest.webmanifest`, `favicon.ico`, `favicon.png`, `icons/` i `brand/`.

## 3. Uruchomienie: `npm run serve:pwa`

```bash
cd frontend && npm run serve:pwa
```

Aplikacja jest pod **http://localhost:4300**. Opcje (po `--`):

| Opcja | Domyślnie | Znaczenie |
| --- | --- | --- |
| `--port` | `4300` | port serwera |
| `--host` | `localhost` | `0.0.0.0`, żeby inne urządzenia w sieci mogły się połączyć |
| `--api` | `http://localhost:8080` | adres backendu, np. `http://192.168.1.20:8080` |
| `--dir` | `dist/frontend/browser` | katalog z buildem |
| `--cert`, `--key` | brak | pliki certyfikatu i klucza PEM: serwer działa wtedy po HTTPS (rozdz. 7) |

Przykład z backendem na innej maszynie:

```bash
npm run serve:pwa -- --port 4400 --api http://192.168.1.20:8080
```

Jeśli w konsoli pojawi się ostrzeżenie *This build has no ngsw.json*, zbudowano wersję deweloperską: uruchom ponownie
`npm run build` (bez `--configuration development`).

Service worker rejestruje się, gdy aplikacja się „uspokoi”, najpóźniej po 30 sekundach (`registerWhenStable:30000`).
Po pierwszym wejściu odczekaj chwilę, zanim zaczniesz testy offline.

## 4. Sprawdzenie w Chrome / Edge (DevTools)

Otwórz `http://localhost:4300`, potem DevTools (F12), zakładka **Application**:

1. **Manifest**: nazwa *HomeLabUI*, kolor motywu, ikony (wszystkie `icon-*` i `maskable-*` muszą się wczytać, bez
   czerwonych błędów), skróty *Dashboard*, *Problems*, *Uptime*. Sekcja *Installability* nie może zgłaszać problemów.
   Przy ikonach maskowalnych można włączyć *Show only the minimum safe area for maskable icons*: znak logo musi zmieścić
   się w kółku.
2. **Service workers**: `sw.js` ze statusem *activated and is running*. Przydatne pola:
   - *Offline*: symulacja braku sieci,
   - *Update on reload*: przy każdym odświeżeniu nowy service worker (wyłącz przy testowaniu aktualizacji, rozdz. 9),
   - *Unregister*: usunięcie service workera.
3. **Cache storage**: wpisy `ngsw:/:…:data:…` i `ngsw:/:…:assets:…` z plikami aplikacji. Nie ma tam żadnych odpowiedzi
   z `/api/*`: te żądania przechodzą obok service workera (patrz `frontend/public/sw.js`).
4. **Storage → Clear site data**: pełny reset (rozdz. 12).

Stan workera Angulara: `http://localhost:4300/ngsw/state` (wersja, sumy kontrolne, ostatnie błędy).

### Lighthouse

DevTools → **Lighthouse** → tryb *Navigation*, urządzenie *Mobile*, kategorie *Performance* i *Best practices*
(w nowych wersjach Chrome audyt PWA zastąpiła sekcja *Installability* w zakładce Application, patrz punkt 1). Testuj
w oknie incognito albo w świeżym profilu, bo rozszerzenia przeglądarki zaniżają wyniki.

## 5. Instalacja na komputerze

- **Chrome / Edge**: ikona instalacji na końcu paska adresu albo menu → *Zainstaluj HomeLabUI…*. W aplikacji przycisk
  instalacji jest na stronie **Wygląd** (`/options`), a karta PWA pokazuje urządzenie, sposób otwarcia, stan instalacji,
  HTTPS i service workera.
- Po instalacji aplikacja otwiera się we własnym oknie bez paska adresu. Sprawdź:
  - ikonę w oknie, na pasku zadań / w Docku i w menu Start / Launchpadzie (sam znak logo, bez napisu),
  - logo w aplikacji: poziome w pasku bocznym, pionowe na ekranie logowania, wersję ciemną w motywie ciemnym,
  - skróty pod prawym przyciskiem na ikonie (*Dashboard*, *Problems*, *Uptime*),
  - że przycisk *Zainstaluj* zniknął w aplikacji i w karcie przeglądarki na tym samym komputerze.
- **Firefox** na komputerze nie instaluje aplikacji webowych: tam sprawdzasz tylko service workera i offline
  (`about:debugging#/runtime/this-firefox`).
- **Safari na macOS (Sonoma i nowsze)**: Plik → *Dodaj do Docka*.

## 6. Telefon z Androidem

Najprostsza droga, bez certyfikatów: przekierowanie portu po USB. Na telefonie adres to wtedy `localhost`, który
przeglądarka traktuje jako bezpieczny.

1. Na telefonie: *Opcje programisty* → *Debugowanie USB*. Podłącz kabel.
2. Na komputerze (Android Platform Tools):

   ```bash
   adb reverse tcp:4300 tcp:4300
   ```

3. Na telefonie w Chrome otwórz `http://localhost:4300`, zaloguj się i zainstaluj aplikację (przycisk na ekranie
   logowania, w menu konta albo menu Chrome → *Zainstaluj aplikację*).
4. Podgląd i DevTools telefonu na komputerze: `chrome://inspect/#devices` → *inspect*.

Sprawdź ikonę na ekranie głównym (maskowalna, w kółku lub zaokrąglonym kwadracie zależnie od launchera), ekran startowy
(kolor tła i ikona z manifestu), pasek stanu w kolorze motywu, pracę w orientacji pionowej i poziomej.

Bez kabla, w tej samej sieci Wi-Fi: uruchom serwer z `--host 0.0.0.0` i użyj zaufanego HTTPS jak w rozdziale 7
(certyfikat `mkcert` zainstalowany na telefonie: *Ustawienia → Bezpieczeństwo → Szyfrowanie i dane logowania →
Zainstaluj certyfikat → Certyfikat CA*). Awaryjnie, tylko do testów: w Chrome na telefonie
`chrome://flags/#unsafely-treat-insecure-origin-as-secure` z adresem `http://<IP-komputera>:4300`.

## 7. iPhone i iPad

Safari nie ma przekierowania portów jak `adb reverse`, więc potrzebny jest HTTPS z certyfikatem, któremu urządzenie
ufa. Lokalnie najwygodniej z [mkcert](https://github.com/FiloSottile/mkcert):

1. Na komputerze:

   ```bash
   mkcert -install
   ```

   ```bash
   mkcert -cert-file lan.pem -key-file lan-key.pem homelab.local 192.168.1.10 localhost
   ```

   (wpisz IP swojego komputera i ewentualnie nazwę, którą rozwiązuje lokalny DNS).
2. Serwer po HTTPS, dostępny w sieci:

   ```bash
   cd frontend && npm run serve:pwa -- --host 0.0.0.0 --cert ../lan.pem --key ../lan-key.pem
   ```

3. Certyfikat główny mkcert na iPhone: plik `rootCA.pem` z katalogu pokazanego przez `mkcert -CAROOT` wyślij na telefon
   (AirDrop, mail), otwórz go, potem *Ustawienia → Pobrany profil → Zainstaluj*, a następnie włącz zaufanie w
   *Ustawienia → Ogólne → To urządzenie → Ustawienia zaufania certyfikatów*.
4. W Safari otwórz `https://192.168.1.10:4300` (albo nazwę z certyfikatu), zaloguj się, potem *Udostępnij → Do ekranu
   początkowego*. Przycisk instalacji w aplikacji pokazuje te same kroki.

Na iOS sprawdź: ikonę na ekranie początkowym (`apple-touch-icon.png`, znak na białym tle), nazwę pod ikoną, start bez
paska Safari, obszar pod notchem i paskiem gestów, motyw ciemny. Instalacja i Safari mają na iOS osobne dane, więc w
zainstalowanej aplikacji trzeba zalogować się ponownie, a przycisk *Zainstaluj* w Safari nie znika (opis w `docs/pwa.md`).

Debugowanie: Safari na Macu → *Programowanie → [iPhone]* (na iPhonie włącz *Ustawienia → Safari → Zaawansowane →
Inspektor www*).

## 8. Tryb offline

1. Wejdź do aplikacji, odczekaj ok. 30 s (rejestracja service workera), odśwież stronę raz.
2. DevTools → Application → Service workers → zaznacz *Offline* (albo tryb samolotowy na telefonie).
3. Odśwież stronę albo uruchom zainstalowaną aplikację.

Oczekiwane: aplikacja startuje z zapisanych plików (logo, wygląd, tłumaczenia, ikony), a dane nie przychodzą, bo
`/api/*` nigdy nie jest buforowane: widoki pokazują błędy ładowania, a nie stare dane. Po wyłączeniu trybu offline
dane wracają przy następnym odświeżeniu widoku (strumień na żywo łączy się ponownie sam).

## 9. Aktualizacja do nowej wersji

1. Zainstalowana aplikacja (albo karta) jest otwarta na `http://localhost:4300`. W DevTools **wyłącz** *Update on reload*.
2. Zmień coś widocznego w kodzie (np. tekst w `frontend/src/assets/i18n/pl/app.ts`) i zbuduj ponownie:

   ```bash
   cd frontend && npm run build
   ```

   Serwera `serve:pwa` nie trzeba restartować: czyta pliki z dysku przy każdym żądaniu.
3. Przełącz się na inną kartę lub aplikację i wróć (albo odśwież raz). Service worker sprawdza nową wersję przy starcie i
   przy każdym powrocie aplikacji na pierwszy plan.
4. Oczekiwane: komunikat *Nowa wersja HomeLabUI jest gotowa.* z przyciskiem **Odśwież**. Po kliknięciu widać zmianę, a w
   `/ngsw/state` nową wersję.

Jeśli komunikat się nie pojawia, sprawdź w zakładce Network, czy `ngsw.json` przyszedł z serwera (nie z pamięci
podręcznej, kolumna *Size*) i czy jego hash się zmienił.

## 10. Ikony i logo

| Plik | Gdzie widać | Co sprawdzić |
| --- | --- | --- |
| `favicon.ico`, `favicon.png` | karta przeglądarki, zakładki | sam znak, czytelny w 16–32 px |
| `icons/icon-*.png` | instalacja na komputerze, skróty, Android (ikona „any”) | przezroczyste tło, bez obcięć |
| `icons/maskable-*.png` | ekran główny Androida | znak mieści się w kole maski (DevTools → Manifest → *safe area*) |
| `icons/apple-touch-icon.png` | ekran początkowy iPhone/iPad | znak na białym tle, bez przezroczystości |
| `brand/logo-horizontal(-dark).png` | pasek boczny i górny pasek aplikacji | ostre na ekranach Retina, wersja ciemna w motywie ciemnym |
| `brand/logo-stacked(-dark).png` | ekrany logowania, zaproszenia, resetu hasła | wyśrodkowane, bez rozciągnięcia |
| `brand/logo-mark.png` | miejsca z samym znakiem | – |

Po podmianie ikon przeglądarki trzymają stare kopie: odinstaluj aplikację i wyczyść dane witryny (rozdz. 12). Android
odświeża ikonę na ekranie głównym czasem dopiero po ponownej instalacji.

## 11. Pełny stos jak na serwerze (Docker + Caddy)

Żeby przetestować dokładnie to, co trafi na serwer (Caddy, własny urząd certyfikacji, nagłówki), uruchom obrazy
zbudowane z tego repozytorium:

```bash
cd deploy && cp .env.example .env
```

Uzupełnij w `.env` co najmniej `POSTGRES_PASSWORD` i ustaw `HOMELABUI_SITE` na nazwę lub IP komputera, potem:

```bash
docker compose up -d --build
```

Aplikacja jest pod `https://<HOMELABUI_SITE>`. Certyfikat podpisuje wewnętrzny urząd Caddy: pobierz go z
`https://<adres>/homelabui-ca.crt` i zainstaluj na komputerze i telefonie jak w [docs/pwa.md](pwa.md#what-the-device-needs).
Szczegóły konfiguracji: [docs/installation.md](installation.md).

## 12. Sprzątanie: odinstalowanie i reset

- **Chrome / Edge na komputerze**: w oknie aplikacji menu (⋮) → *Odinstaluj HomeLabUI*, albo `chrome://apps` / `edge://apps`.
- **Android**: przytrzymaj ikonę → *Odinstaluj*.
- **iPhone/iPad**: przytrzymaj ikonę → *Usuń aplikację*.
- **Dane witryny**: DevTools → Application → Storage → *Clear site data* (service worker, cache, `localStorage`, w tym
  `pwa_installed` i `hl.tour.*`). Na telefonie: ustawienia witryny w przeglądarce → *Wyczyść i zresetuj*.
- **Sam service worker**: Application → Service workers → *Unregister*, albo `chrome://serviceworker-internals`.
- `adb reverse --remove-all` usuwa przekierowania portów z rozdziału 6.

Do testów „od zera” najwygodniejsze jest okno incognito albo osobny profil przeglądarki: service worker i dane
znikają po jego zamknięciu.

## 13. Lista kontrolna

- [ ] `npm run build` kończy się bez błędów, w `dist/frontend/browser` są `ngsw.json` i `sw.js`.
- [ ] DevTools → Manifest: brak błędów, wszystkie ikony się wczytują, *Installability* bez uwag.
- [ ] Service worker *activated and is running*, w Cache storage nie ma odpowiedzi z `/api/*`.
- [ ] Instalacja na komputerze (Chrome/Edge): osobne okno, ikona ze znaku logo, skróty działają.
- [ ] Przycisk *Zainstaluj* znika po instalacji; karta PWA na stronie Wygląd pokazuje *zainstalowana*.
- [ ] Android: instalacja przez `adb reverse`, ikona maskowalna, ekran startowy, kolor paska stanu.
- [ ] iPhone/iPad: *Do ekranu początkowego*, ikona i nazwa, start bez paska Safari, bezpieczne marginesy.
- [ ] Logo: poziome w pasku bocznym, pionowe na ekranach logowania, wersje ciemne w motywie ciemnym.
- [ ] Offline: aplikacja startuje bez sieci (bez danych); po powrocie sieci dane wracają.
- [ ] Aktualizacja: po nowym buildzie pojawia się *Nowa wersja HomeLabUI jest gotowa.*, **Odśwież** wczytuje zmianę.
- [ ] Odświeżenie na podstronie (`/dashboard`, `/widget-builder`) nie daje 404.
- [ ] Logowanie, wylogowanie i strumień na żywo działają tak samo jak w przeglądarce.

## 14. Najczęstsze problemy

| Objaw | Przyczyna i rozwiązanie |
| --- | --- |
| Brak service workera, brak przycisku instalacji przeglądarki | build deweloperski (`ng serve` / `--configuration development`) albo adres inny niż `localhost` po HTTP. Zbuduj `npm run build`, otwórz `localhost` albo HTTPS. |
| *Installability*: „Page is not served from a secure origin” | telefon otwiera `http://<IP>`. Użyj `adb reverse` (Android) albo HTTPS z zaufanym certyfikatem. |
| `502 Backend not reachable` na `/api/*` | backend nie działa albo jest pod innym adresem: `--api http://host:8080`. |
| Po nowym buildzie nadal stara wersja | aplikacja nie wróciła na pierwszy plan; przełącz kartę lub odśwież. W razie wątpliwości *Clear site data*. |
| Stare ikony po podmianie | cache przeglądarki i launchera: odinstaluj, wyczyść dane witryny, zainstaluj ponownie. |
| iPhone: „Ta witryna nie jest bezpieczna” | certyfikat mkcert/Caddy nie jest zaufany: zainstaluj profil **i** włącz zaufanie w ustawieniach certyfikatów. |
| Firefox na komputerze nie proponuje instalacji | Firefox na komputerze nie instaluje aplikacji webowych; użyj Chrome, Edge lub Safari. |
| Logowanie działa w Safari, ale nie w zainstalowanej aplikacji na iOS | osobne dane aplikacji i Safari na iOS: zaloguj się ponownie w aplikacji. |
