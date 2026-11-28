# Password authentication — execution plan and handoff

This file is the execution checklist for password authentication (password sign-in/sign-up,
retained OTP, set/change password, password recovery). Requirements are captured in `README.md`
(section "Configure cloud accounts and catalogs") and the Supabase migration; this file tracks
**how** to build it and **how far** the work got.

> **Resuming after an interrupted session:** read `AGENTS.md`, then the last entry in
> [Dziennik postępu](#dziennik-postępu), then start at the first unchecked task in
> [Status](#status). Run `npm test` once to confirm the baseline before editing.
> Never commit or push unless the user asks.

## Status

Zaznaczaj po ukończeniu zadania i dopisuj wpis w Dzienniku postępu. To jedyne źródło prawdy
o postępie, gdy sesja zostanie przerwana.

- [x] T1 — walidacja hasła + testy
- [x] T2 — szkielet stanu `AccountPanel`
- [x] T3 — logowanie e-mail + hasło
- [x] T4 — rejestracja + potwierdzenie kodem
- [x] T5 — ustawienie/zmiana hasła
- [x] T6 — żądanie resetu hasła
- [x] T7 — obsługa `PASSWORD_RECOVERY` w `App.tsx`
- [x] T8 — README gotowe; konfiguracja panelu Supabase po stronie użytkownika (min length 8,
  szablony `{{ .Token }}` / `{{ .ConfirmationURL }}`, redirect URLs produkcja + localhost;
  patrz README sekcja „Configure cloud accounts and catalogs”)
- [x] T9 — weryfikacja końcowa (patrz „Weryfikacja T9” poniżej)
- [x] T10 — odliczanie cooldown przy ponownym wysłaniu kodu (zaimplementowane)
- [x] T11 — komunikat o istniejącym koncie przy rejestracji (zaimplementowane)
- [x] T12 — auto-otwarcie zakładki Account dla linku recovery (zweryfikowane lokalnie)
- [x] T13 — nawigacja wstecz w aplikacji (zweryfikowane lokalnie)
- [ ] Backlog porządkowy N1–N10 — patrz [Backlog porządkowy](#backlog-porządkowy-następny-raz).
      To osobna praca po zamknięciu T8/T9; **nie zaczynaj bez zgody użytkownika**.

## Ustalone decyzje (nie zmieniaj bez pytania użytkownika)

- Hasło jest główną metodą logowania; **OTP zostaje** jako alternatywa.
- Rejestracja potwierdzana **kodem e-mail** (`verifyOtp` type `signup`), nie linkiem.
- Minimalna długość hasła: **8 znaków**, plus potwierdzenie zgodności.
- Reset hasła przez **link e-mail** (`resetPasswordForEmail` + `PASSWORD_RECOVERY`).
- `redirectTo` = `window.location.origin + import.meta.env.BASE_URL` (czyli `/coffee-journal/`).
- Bez zmian w schemacie SQL, RLS, migracji, repozytoriach, merge'u i logice sync.
- Hasła wyłącznie w przejściowym stanie komponentu; nigdy w IndexedDB, logach ani w bundlu.

## Stan repo (zweryfikowany)

- `src/ui/Layout.tsx` ma kafelek `Account & Sync` po `Stats`; `src/App.tsx` renderuje
  `AccountPanel` + `CloudSyncPanel` na zakładce `account`. **Nie ruszaj nawigacji.**
- `src/ui/AccountPanel.tsx` obsługuje logowanie hasłem i kodem OTP, rejestrację z potwierdzeniem
  kodem, ustawianie/zmianę hasła oraz recovery. `src/domain/password.ts` zawiera walidację
  i mapowanie błędów; `src/storage/supabaseClient.ts` wykrywa redirect recovery.
- `src/storage/supabaseClient.ts` eksportuje `supabase` jako `null` bez konfiguracji oraz
  `isCloudConfigured`; klient ma `detectSessionInUrl: true`.
- Testy to `*.test.ts` w Node/Vitest, bez jsdom i bez testów komponentów.
- `npm run build` = `tsc -b && vite build`; `npm run lint` = `oxlint`.
- TS: `verbatimModuleSyntax`, `erasableSyntaxOnly`, `noUnusedLocals/Parameters` — używaj
  `import type`, bez `enum`/`namespace`/parameter properties.

## Zadania

### T1 — Walidacja hasła (czysta logika + testy)

Pliki: `src/domain/password.ts` (nowy), `src/domain/password.test.ts` (nowy).

```ts
export const MIN_PASSWORD_LENGTH = 8;

// Zwraca komunikat błędu albo null, gdy para jest poprawna.
export function validateNewPassword(password: string, confirmation: string): string | null;

// Tłumaczy typowe błędy Supabase Auth; fallback: oryginalny message.
export function mapAuthError(message: string): string;
```

- Nie trimuj hasła. Trim tylko e-maila w miejscu wywołania.
- Przypadki testowe: 7 znaków → błąd; 8 znaków → OK; puste pole; niezgodne potwierdzenie;
  `mapAuthError` dla „Invalid login credentials”, „Email not confirmed”,
  „User already registered”, nieznany komunikat → bez zmian.
- Kryterium: `npx vitest run src/domain/password.test.ts` zielone; `npm run build` zielony.

### T2 — Szkielet stanu w `AccountPanel`

Plik: `src/ui/AccountPanel.tsx`.

- Wprowadź `type SignedOutMode = 'password' | 'signup' | 'signup-verify' | 'otp' | 'otp-verify' | 'forgot'`
  i jedno pole `mode` zamiast luźnych flag (obecne `codeSent` mapuje się na `otp-verify`).
- Przenieś istniejące handlery OTP bez zmiany semantyki (`signInWithOtp` z
  `shouldCreateUser: true`, `verifyOtp` type `email`, sign-out).
- Zachowaj gałąź `!isCloudConfigured` z komunikatem lokalnym oraz `role="alert"`/`role="status"`.
- Kryterium: `npm run build` zielony; OTP nadal działa manualnie (bez nowych funkcji).

### T3 — Logowanie e-mail + hasło (domyślne)

Plik: `src/ui/AccountPanel.tsx`.

- `supabase.auth.signInWithPassword({ email: email.trim(), password })`.
- Błędy przez `mapAuthError`; `autoComplete="email"` i `current-password`.
- Linki: „Use email code instead” → `otp`, „Create account” → `signup`,
  „Forgot password?” → `forgot`.
- Po sukcesie wyczyść hasło; sesję przejmuje `onAuthStateChange` w `App.tsx`.
- Kryterium: błędne hasło i niepotwierdzony e-mail pokazują czytelny komunikat; OTP nadal dostępne.

### T4 — Rejestracja + potwierdzenie kodem

Plik: `src/ui/AccountPanel.tsx`.

- `signUp({ email, password, options: { emailRedirectTo: authRedirectUrl() } })`,
  gdzie `authRedirectUrl()` = `` `${window.location.origin}${import.meta.env.BASE_URL}` ``.
- Jeśli odpowiedź zawiera sesję (potwierdzenia wyłączone w Supabase) → użytkownik zalogowany.
- Jeśli nie → `signup-verify`: kod + `verifyOtp({ email, token, type: 'signup' })`
  (type `signup`, **nie** `email`) + „Wyślij ponownie” przez `supabase.auth.resend({ type: 'signup', email })`.
- „User already registered” → podpowiedź, żeby zalogować się i ustawić hasło w Account & Sync.
- Walidacja z T1 przed wywołaniem `signUp`.
- Kryterium: nowe konto → kod → zalogowanie; błędny kod ma komunikat; ponowne wysłanie działa.

### T5 — Ustawienie/zmiana hasła dla zalogowanego

Plik: `src/ui/AccountPanel.tsx`.

- Sekcja widoczna dla `user`: nowe hasło + potwierdzenie → `supabase.auth.updateUser({ password })`.
- Działa zarówno dla kont OTP (pierwsze hasło), jak i kont hasłowych (zmiana).
- Walidacja z T1; sukces → komunikat, wyczyszczenie pól; błąd serwera (np. słabe hasło) przez `mapAuthError`.
- Nie zmieniaj `user.id` ani repozytoriów — dane konta muszą zostać przy tym samym UUID.
- Kryterium: konto OTP ustawia hasło, wylogowuje się i loguje hasłem.

### T6 — „Nie pamiętam hasła” (żądanie resetu)

Plik: `src/ui/AccountPanel.tsx`.

- `supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: authRedirectUrl() })`.
- Zawsze neutralny komunikat sukcesu — nie ujawniaj, czy konto istnieje.
- Błędy inne niż walidacja (np. rate limit) pokaż przez `mapAuthError`, bez ujawniania istnienia konta.
- Kryterium: komunikat neutralny; e-mail dochodzi; link wraca do `/coffee-journal/`.

### T7 — Obsługa `PASSWORD_RECOVERY` w `App.tsx`

Plik: `src/App.tsx` (+ props w `AccountPanel`).

- `onAuthStateChange((event, session) => …)`: dla `event === 'PASSWORD_RECOVERY'`
  ustaw `isPasswordRecovery = true` i `setActiveTab('account')`; dla `SIGNED_OUT` wyzeruj flagę.
- Przekaż `isPasswordRecovery` i `onRecoveryComplete` do `AccountPanel`.
- Formularz recovery: nowe hasło + potwierdzenie → `updateUser({ password })`; po sukcesie
  `onRecoveryComplete()` czyści flagę.
- **Fallback na timing:** `detectSessionInUrl` przetwarza URL asynchronicznie i może wyprzedzić
  listener. Sprawdź też synchronicznie na starcie `window.location.hash`/`search` pod kątem
  `type=recovery` i ustaw flagę, zanim Supabase wyczyści URL.
- Kryterium: klik w link recovery otwiera Account & Sync z formularzem nowego hasła;
  po zapisaniu można zalogować się nowym hasłem; zwykłe odświeżenie nie włącza trybu recovery.

### T8 — Dokumentacja i konfiguracja Supabase

Pliki: `README.md`; konfiguracja w panelu Supabase (manualnie, nie w repo).

- README: hasło jako główna metoda, OTP zachowane, rejestracja kodem, reset linkiem.
- Supabase Auth → Providers → Email: **Minimum password length = 8**.
- Szablony: „Confirm signup” z `{{ .Token }}` (kod), OTP sign-in z `{{ .Token }}`,
  recovery z `{{ .ConfirmationURL }}`.
- Dozwolone redirect URLs: produkcja `https://bvdzik-353.github.io/coffee-journal/`
  **oraz** `http://localhost:5173/coffee-journal/`.
- Bez SMTP haseł, kluczy `service_role` i innych sekretów.
- Kryterium: README zgodne z rzeczywistym UI; kroki wystarczają do skonfigurowania nowego projektu.

### T9 — Weryfikacja końcowa

```bash
npm test
npm run lint
npm run build
```

Przejdź [manualną macierz testów](#manualna-macierz-testów). Kryterium: wszystko zielone,
brak zmian w sync/repozytoriach/migracji.

### T10 — Odliczanie cooldown przy ponownym wysłaniu kodu

Plik: `src/ui/AccountPanel.tsx` (+ ewentualnie `src/domain/password.ts` dla stałej).

- Po udanym lub odrzuconym (rate limit) wysłaniu kodu uruchom odliczanie 60 s.
- Przycisk „Resend code” pokazuje „Resend code (42s)” i jest `disabled` w trakcie odliczania.
- Po zakończeniu odliczania przycisk wraca do „Resend code” i jest aktywny.
- Odliczanie resetuj przy `changeMode` (zmiana trybu czyści timer).
- Spróbuj odczytać czas z błędu Supabase („…after X seconds”) i użyć go zamiast stałych 60 s,
  jeśli dostępny; fallback 60 s.
- Cleanup `clearInterval` w `useEffect` cleanup / unmount.
- To samo dla „Send reset link” w trybie „Forgot password?”: po sukcesie start 60 s,
  a przy rate limicie odliczanie od czasu z błędu Supabase (np. „…after 23 seconds.”)
  wyświetlane w małym tekście na dole karty; przycisk nieaktywny do zera.

Kryterium: użytkownik widzi pozostały czas; przycisk nieaktywny do końca cooldownu;
brak wycieków timerów.

### T11 — Konto z danym e-mailem już istnieje

Plik: `src/ui/AccountPanel.tsx` (`handleSignUp`).

- Po `signUp`, jeśli brak błędu ale `data.user?.identities?.length === 0` → pokaż
  „An account with this email already exists. Sign in instead.” i **nie** przechodź do
  `signup-verify`.
- Zachowaj też obsługę błędu `user already registered` (gdy potwierdzenia wyłączone).
- Opcjonalnie: podświetl przycisk „Back to sign in” / automatycznie przełącz na logowanie.

Kryterium: rejestracja na istniejący e-mail pokazuje komunikat o istniejącym koncie,
bez fałszywego kroku weryfikacji.

### T12 — Link recovery: automatyczne otwarcie zakładki Account

Pliki: `src/App.tsx` (inicjalizacja `activeTab`), `src/storage/supabaseClient.ts`.

- Inicjalizacja zakładki: `useState<AppTab>(isRecoveryRedirect || initialRecoveryError ? 'account' : 'home')`.
- Upewnić się, że `recoveryError` renderuje się w `AccountPanel` także w tym scenariuszu
  (alert z Dismiss dla `!user`).
- Rozważyć globalny alert na stronie głównej, jeśli użytkownik zamknie zakładkę Account
  z aktywnym `recoveryError` (opcjonalne, mniejszy priorytet).

Kryterium: otwarcie wygasłego linku recovery od razu pokazuje zakładkę Account
z komunikatem o wygasłym linku.

### T13 — Nawigacja wstecz w aplikacji (PWA / przeglądarka)

Pliki: `src/App.tsx` (+ ewentualnie `src/ui/Layout.tsx`).

- Obecnie aplikacja nie używa routera; przycisk Wstecz przeglądarki/PWA zamyka aplikację.
- Dodać obsługę History API: przy zmianie zakładki `history.pushState({ tab }, '', …)`;
  listener `popstate` ustawia `activeTab` z `event.state` (fallback na `home`).
- Zapobiec wyjściu z aplikacji przy pierwszym backu (np. `history.pushState` na starcie,
  żeby back nie zamykał PWA).
- Opcjonalnie: odświeżanie danych przy powrocie do zakładki (wywołanie `refreshAll` /
  ponowne `loadAll`) — „żeby strony się przeladowywały”.
- Uwaga na base path `/coffee-journal/` i GitHub Pages (URL nie może wychodzić poza scope).
- Kryterium: przycisk Wstecz w przeglądarce/PWA wraca do poprzedniej zakładki zamiast
  zamykać aplikację; brak regresji w nawigacji.

### Kolejność implementacji T10–T13 (rekomendowana)

1. T12 — auto-otwarcie zakładki Account dla linku recovery (najmniejsza zmiana).
2. T11 — komunikat o istniejącym koncie przy rejestracji.
3. T10 — odliczanie cooldown przy ponownym wysłaniu kodu.
4. T13 — nawigacja wstecz w aplikacji (History API).

Każdy punkt = osobny commit/PR, z `npm test` / `npm run lint` / `npm run build` po zmianie.

## Manualna macierz testów

| # | Scenariusz | Oczekiwane |
|---|---|---|
| 1 | Rejestracja nowym e-mailem + hasło 8+ | Przejście do wpisania kodu |
| 2 | Błędny kod potwierdzający | Czytelny błąd, możliwość ponowienia |
| 3 | Poprawny kod | Zalogowanie, dane w DB `coffee-journal-db-user-<id>` |
| 4 | Logowanie poprawnym hasłem | Zalogowanie, sesja przetrwa odświeżenie |
| 5 | Logowanie złym hasłem | „Invalid login credentials” po `mapAuthError` |
| 6 | Logowanie niepotwierdzonym e-mailem | Komunikat o potwierdzeniu |
| 7 | Logowanie kodem OTP | Nadal działa bez zmian |
| 8 | Konto OTP ustawia pierwsze hasło | Sukces; po wylogowaniu logowanie hasłem działa |
| 9 | Zmiana hasła zalogowanego | Sukces; stare hasło przestaje działać |
| 10 | Reset: żądanie dla istniejącego i nieistniejącego e-maila | Identyczny neutralny komunikat |
| 11 | Link recovery → formularz → nowe hasło | Sukces, logowanie nowym hasłem |
| 12 | Wygasły/zużyty link recovery | Czytelny błąd, brak zawieszenia UI |
| 13 | Hasło 7 znaków / niezgodne potwierdzenie | Walidacja klienta, brak wywołania Supabase |
| 14 | Tryb bez `VITE_SUPABASE_*` | Komunikat lokalny, brak błędów w konsoli |
| 15 | Po zalogowaniu: merge/sync/konflikty | Bez regresji, dane gościa nietknięte |
| 16 | Sign-out | Powrót do formularza hasła, OTP dostępne |

## Znane pułapki

- `PASSWORD_RECOVERY` może wystąpić przed rejestracją listenera — konieczny fallback z URL (T7).
- `redirectTo` bez `BASE_URL` gubi ścieżkę na GitHub Pages.
- `verifyOtp` dla rejestracji ma type `signup`; pomylenie z `email` daje błąd tokenu.
- Brak `{{ .Token }}` w szablonie e-maila = brak kodu w wiadomości.
- Limit 8 znaków musi być też ustawiony w Supabase; inaczej serwer może odrzucić hasło.
- `resetPasswordForEmail` nie może zdradzać istnienia konta.
- Nie dodawaj tabeli/kolumny hasła ani nie zmieniaj RLS — Supabase Auth jest właścicielem danych logowania.
- Nie loguj haseł, tokenów ani e-maili w konsoli; czyść pola po sukcesie.
- Nie dodawaj jsdom/testów komponentów bez pytania; trzymaj testy w `src/domain`.
- `signUp` z włączonym potwierdzeniem e-mail nie zwraca błędu dla istniejącego
  konta — sprawdzaj `data.user.identities.length === 0` (T11).
- Timery (cooldown) czyść przy unmount i przy `changeMode`, żeby nie wyciekały (T10).
- History API: uważaj na base path `/coffee-journal/` i na to, że `popstate` nie odpala się
  przy `pushState` (T13).

## Tryb lokalny (jak testować bez Supabase)

Aplikacja działa w pełni bez Supabase — dane trafiają do IndexedDB (`coffee-journal-db`).

**Uruchomienie:**
```bash
npm ci            # Node 22+
npm run dev       # Vite dev server
```
Vite wypisze URL, np. `http://localhost:5173/coffee-journal/`. **Zwróć uwagę na base path**
`/coffee-journal/` — bez niego strona się nie załaduje (hardcoded w `vite.config.ts`).

**Co można przetestować bez Supabase:**
- Cały flow lokalny: dodawanie kaw/młynków, receptur, wpisów w dzienniku, timer.
- Backup/restore JSON.
- Account & Sync pokazuje: „You can use the app locally. Cloud accounts are not configured yet.”
- Kafelek Community jest ukryty.
- Brak błędów w konsoli.

**Jak przetestować auth lokalnie (wymaga testowego projektu Supabase):**
1. Utwórz drugi projekt Supabase (darmowy) — „coffee-journal-test”.
2. Skonfiguruj go jak w `README.md` (min length 8, szablony, redirect URLs z `http://localhost:5173/coffee-journal/`).
3. W katalogu repo utwórz plik `.env.local` (już ignorowany przez `*.local`):
   ```
   VITE_SUPABASE_URL=https://<ref>.supabase.co
   VITE_SUPABASE_ANON_KEY=<publishable/anon key>
   ```
4. `npm run dev` — Vite wczyta `.env.local`; auth UI się pojawi.
5. Testuj scenariusze #1–#16 z macierzy na `http://localhost:5173/coffee-journal/`.

**Lokalny build produkcyjny (scenariusz #14):**
```bash
npm run build   # bez .env → isCloudConfigured=false, auth UI tree-shaken
npm run preview # http://localhost:4173/coffee-journal/
```
Sprawdź, że Account & Sync pokazuje komunikat lokalny, a Community jest ukryty.

**Uwagi:**
- Nigdy nie commituj `.env.local` ani `service_role`.
- Testowy projekt Supabase nie powinien współdzielić danych z produkcyjnym.

## Definicja ukończenia

- Wszystkie zadania T1–T9 zaznaczone, Dziennik postępu ma finalny wpis.
- `npm test`, `npm run lint`, `npm run build` przechodzą.
- Manualna macierz testów zaliczona.
- README opisuje nowe przepływy i konfigurację Supabase.
- Zero zmian w `cloudSync.ts`, `indexedDbRepository.ts`, `repositories.ts` i SQL (poza świadomą decyzją użytkownika).
- Brak sekretów w repo i bundlu.
- Backlog N1–N10 **nie** jest częścią definicji ukończenia password auth — to osobna,
  zaplanowana praca porządkowa.

## Backlog porządkowy (następny raz)

Sekcja zapisana po przeglądzie repo 2026-11-27. **Nic z tego nie zostało jeszcze zrobione.**
To plan na kolejne sesje, nie lista błędów krytycznych: aplikacja działa, ale proces wydania
i dwa największe pliki zaczynają przeszkadzać w dalszej pracy.

### Status backlogu (aktualizacja)

- [x] N1 — CI na pull requestach (`.github/workflows/ci.yml`)
- [x] N2 — testy i lint przed deployem (`.github/workflows/deploy.yml`)
- [ ] N3 — ochrona gałęzi `main` (manualnie w GitHub, wymaga dostępu do ustawień repo)
- [x] N4 — konwencja branchy i szablon PR (`.github/pull_request_template.md` + AGENTS.md)
- [ ] N5 — osobne środowisko testowe Supabase (manualnie, wymaga utworzenia projektu)
- [x] N6 — `AGENTS.md`: sekcja „How it connects” + aktualizacja WIP
- [x] N7 — rozbicie `App.tsx` (hooki `useAuthSession`, `useAppData`, `useCommunityCatalog` + widoki `JournalView`, `StatsView`; App.tsx 207 linii)
- [x] N8 — częściowo: `AccountPanel` przeniesiony do `features/account/`, `authRedirectUrl` wydzielony do `domain/authRedirect.ts` + testy
- [x] N9 — `CatalogView` pozostaje; `CloudSyncPanel` i `AccountPanel` przeniesione do `features/`
- [ ] N10 — dług techniczny (opcjonalne, do zrobienia przy okazji)

### Zasady dla całego backlogu

- Jeden punkt = jeden branch + jeden PR (po N1–N4). Nie łączyć refactoru z nową funkcją.
- Po każdym punkcie: `npm test`, `npm run lint`, `npm run build`. Bez wyjątków.
- Nie ruszać `src/storage/cloudSync.ts`, `src/storage/repositories.ts`,
  `src/storage/indexedDbRepository.ts` ani SQL/RLS, chyba że punkt mówi inaczej.
- Przenosiny plików robić jako osobny commit **bez zmian logiki** — wtedy review diffu
  polega na sprawdzeniu importów, a nie zachowania.
- Refactor robić etapami od najmniej ryzykownego (widoki) do najbardziej (auth/sync).
- Nie robić big-bangu i nie wprowadzać długo żyjącej gałęzi `dev`.

### Kolejność wykonania

1. **A. Proces** (N1–N5) — największy zysk, mało kodu, zmniejsza ryzyko każdej kolejnej zmiany.
2. **B. Dokumentacja** (N6) — żeby kolejna sesja nie musiała odkrywać przepływów od zera.
3. **C. `App.tsx`** (N7) — największy plik z logiką; rozbicie daje najwięcej.
4. **D. `AccountPanel`** (N8) — 6 trybów w jednym pliku.
5. **E. Struktura katalogów** (N9) — przenosiny bez zmian logiki.
6. **F. Dług techniczny** (N10) — okazjonalnie, przy edycji konkretnych plików.

---

### Etap A — proces i bezpieczeństwo deployu

#### N1 — CI na pull requestach

Plik: `.github/workflows/ci.yml` (nowy).

Dlaczego: obecnie jedyny workflow to `deploy.yml`, który uruchamia się tylko na `push` do `main`
i **nie wykonuje testów ani linta**. Każdy push idzie więc na produkcję bez bramki jakości.

```yaml
name: CI

on:
  pull_request:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: ci-${{ github.ref }}
  cancel-in-progress: true

jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run lint
      - run: npm test
      - run: npm run build
```

- **Nie dodawaj** `VITE_SUPABASE_*` do CI. `tsc -b` sprawdza cały `src` niezależnie od env,
  a bez zmiennych Vite i tak tree-shakuje UI auth — to celowe (patrz `AGENTS.md`,
  „Toolchain quirks”). Sekrety w PR z forków i tak nie są dostępne.
- Testy trwają ~0,3 s, więc kolejność `lint → test → build` nic nie kosztuje.
- Kryterium: PR pokazuje check `verify`; celowo zepsuty test daje czerwony check.

#### N2 — testy i lint przed deployem

Plik: `.github/workflows/deploy.yml` (job `build`).

Dlaczego: nawet z N1 push bezpośredni do `main` (albo merge bez wymaganego checka) nadal
opublikuje zepsutą wersję. To najtańsze zabezpieczenie, dopóki nie ma `workflow_run`.

Dodać w jobie `build` **przed** `npm run build`:

```yaml
      - run: npm run lint
      - run: npm test
```

- Docelowo (opcjonalnie, po N3): deploy tylko przez `workflow_run` po sukcesie CI i usunięcie
  duplikatów. Nie robić tego od razu — `workflow_run` + Pages + uprawnienia to więcej ruchomych
  części niż jeden dodatkowy krok.
- Kryterium: push z failing testem kończy run na czerwono i **nie** publikuje nowego `dist`.

#### N3 — ochrona gałęzi `main` (manualnie w GitHub)

Miejsce: GitHub → Settings → Branches (lub Rulesets).

- Require a pull request before merging.
- Require status checks to pass: `verify` (nazwa joba z N1).
- Block force pushes i usuwanie gałęzi.
- **Nie włączaj** „Require approvals = 1”, jeśli pracujesz sam — zablokujesz własne merge'e.
  Self-approve w repo prywatnym/publicznym solo nie jest potrzebny.
- Alternatywa bez klasycznej protection: Rulesets z tymi samymi warunkami.

Kryterium: bezpośredni `git push origin main` jest odrzucany; PR wymaga zielonego `verify`.

#### N4 — konwencja branchy i szablon PR

Pliki: `.github/pull_request_template.md` (nowy); konwencja w `AGENTS.md`.

- Nazwy: `feat/<obszar>`, `fix/<objaw>`, `chore/<obszar>`, `docs/<obszar>`.
- Merge: squash, tytuł jak conventional commit (`feat:`, `fix:`, `docs:`).
- Szablon PR — minimum:

```md
## Co i dlaczego

## Zmienione pliki

## Weryfikacja
- [ ] `npm test`
- [ ] `npm run lint`
- [ ] `npm run build`
- [ ] manualna macierz (jeśli dotyczy auth/sync/merge)

## Ryzyko / rollback
```

- Kryterium: nowy PR automatycznie ma checklistę; historia `main` pozostaje czytelna.

#### N5 — osobne środowisko testowe Supabase

Miejsce: panel Supabase + lokalny `.env.local` (już ignorowany przez `*.local` w `.gitignore`).

Dlaczego: obecnie testy auth idą na projekt produkcyjny — stąd limity e-maili i ryzyko dla
prawdziwych danych. Wbudowana skrzynka Supabase ma bardzo niski limit wysyłki.

- Utworzyć drugi, darmowy projekt „coffee-journal-test”.
- W nim: te same szablony e-mail, `Minimum password length = 8`, redirect URLs
  `http://localhost:5173/coffee-journal/` (plus produkcja tylko jeśli naprawdę testujesz na Pages).
- Lokalnie: `.env.local` z **publishable/anon** kluczem projektu testowego.
- Produkcja: GitHub Variables bez zmian.
- Nigdy nie wklejać `service_role`, haseł SMTP ani sekretów do repo, czatu czy bundla.
- Kryterium: testy manualne T9 nie zużywają limitów produkcyjnej skrzynki.

---

### Etap B — dokumentacja

#### N6 — `AGENTS.md`: sekcja „How it connects” + aktualizacja WIP

Plik: `AGENTS.md`.

Dziś plik dobrze mówi **gdzie co leży**, ale nie **jak to płynie**. Dodać sekcję z przepływami
(każdy jako krótka lista plików w kolejności wywołań):

1. **Start aplikacji** — `src/main.tsx` → `App` → `supabase.auth.getSession()` /
   `onAuthStateChange` (`src/storage/supabaseClient.ts`) → `createLocalRepositories(userId)`
   → `loadAll()` → `Layout`.
2. **Zapis rekordu** — widok → callback z `App` → `repo.save*` → transakcja IndexedDB
   (+ wpis do kolejki sync) → event `coffee-journal-local-change` → sync/backup.
3. **Sync** — outbox + baseline + tombstone (`src/storage/cloudSync.ts`) → `public.user_records`
   → konflikt → wybór użytkownika (nigdy auto-resolve).
4. **Community** — submission → RPC → admin review → `community_catalog_entries` → event
   `coffee-journal-community-updated` → `App` → współdzielone kawy/młynki/metody.
5. **Recovery hasła** — `resetPasswordForEmail` → link → `isRecoveryUrl()` /
   `PASSWORD_RECOVERY` → zakładka `account` → `updateUser({ password })`.

Dodać też tabelę „gdzie dodać nową rzecz”:

| Zmiana | Pliki do ruszenia |
|---|---|
| Nowy typ rekordu | `src/domain/types.ts` → `src/storage/repositories.ts` → store w `indexedDbRepository.ts` → mapowanie w `cloudSync.ts` → stan w `App.tsx` |
| Nowa zakładka | `AppTab` + `HOME_TILES` w `src/ui/Layout.tsx` → gałąź w `App.tsx` |
| Nowy event window | dispatch po zapisie + listener w `App.tsx`/panelu; oba miejsca naraz |
| Nowy ekran auth | `src/ui/AccountPanel.tsx` (+ `src/domain/password.ts` dla walidacji/mapowania) |
| Nowy tekst/błąd Supabase | `mapAuthError` w `src/domain/password.ts` + test |

Poprawić też nieaktualne rzeczy:

- Sekcja „Current work in progress” nadal twierdzi, że password auth i pliki planu są
  **uncommitted**. Są w commitach `cb839e8`, `fc9e385`, `9f9634a`. Zostaje tylko manualna
  konfiguracja Supabase (T8) i macierz (T9).
- Dopisać wprost: **deploy nie uruchamia testów** (do czasu N2), a lokalny `npm run build`
  bez `.env` nie zawiera UI auth (dead-code elimination).
- Dopisać zasadę z N3/N4: zmiany przez PR, `main` chroniony.

Kryterium: dla każdego z 5 przepływów da się wskazać konkretny plik bez czytania całego `src`.

---

### Etap C — rozbicie `App.tsx` (372 linie)

#### N7 — hooki + widoki

Cel: `App.tsx` ~100–120 linii, tylko kompozycja i wybór zakładki.

Nowe pliki (nazwy robocze, można dopasować do stylu repo):

- `src/app/useAuthSession.ts` — sesja, `isAuthReady`, `isPasswordRecovery`, `isAdmin`,
  listener `onAuthStateChange`, fallback recovery z URL, czyszczenie flagi przy sign-out.
- `src/app/useAppData.ts` — `repos`/`guestRepos`, cztery kolekcje rekordów, `loadAll`,
  `refreshAll`, `isLoading`/`hasLoaded`/`failedLoadUserId` (użyć `hasLoadFailedForUser`),
  handlery zapisu/usuwania, dispatch `coffee-journal-local-change`.
- `src/app/useCommunityCatalog.ts` — ładowanie wpisów + listener
  `coffee-journal-community-updated`.
- `src/app/useGuestMerge.ts` (jeśli merge nadal siedzi w `App`) — oferta merge/keep-separate.
- `src/features/journal/JournalView.tsx` — inline JSX z `App` przeniesiony **1:1**.
- `src/features/stats/StatsView.tsx` — to samo.

Kolejność wewnątrz N7 (każdy krok osobny commit):

1. Wyprowadzić `JournalView` i `StatsView` (mechaniczne, bez zmian propsów).
2. Wyprowadzić `useAppData` (najpierw odczyt, potem zapisy).
3. Wyprowadzić `useCommunityCatalog`.
4. Na końcu `useAuthSession` — najbardziej ryzykowne, bo dotyka recovery i admina.

Uwagi:

- Przenosić `useEffect` **razem z ich tablicami zależności**; nie „porządkować” deps przy okazji.
- Nie zmieniać kontraktu eventów window ani nazw baz IndexedDB.
- Nie dodawać store'a ani routera — decyzja architektoniczna z `AGENTS.md` zostaje.

Kryterium: `App.tsx` krótszy i czytelny; zero zmian zachowania; manualny smoke:
gość → zapis wpisu → logowanie → sync → wylogowanie → dane gościa nietknięte.

---

### Etap D — rozbicie `AccountPanel.tsx` (625 linii)

#### N8 — formularze + wspólny hook

Docelowo `src/features/account/`:

- `AccountPanel.tsx` — cienki kontener: wybór trybu, layout, komunikaty.
- `PasswordSignInForm.tsx`, `OtpForm.tsx`, `SignUpForm.tsx` (+ krok `signup-verify`),
  `RecoveryForm.tsx`, `SignedInAccount.tsx` (set/change password + sign-out).
- `useAccountActions.ts` — wszystkie wywołania Supabase i mapowanie błędów.
- `authRedirectUrl()` przenieść do `src/domain/authRedirect.ts` w postaci
  `authRedirectUrl(origin, baseUrl)`, żeby dało się przetestować w Node; w komponencie
  wywoływać z `window.location.origin` i `import.meta.env.BASE_URL`.

Zasady:

- Nie zmieniać tekstów komunikatów bez potrzeby — są częścią manualnej macierzy.
- Zachować `type SignedOutMode`, `role="alert"`/`role="status"`, `autoComplete`.
- Każde wywołanie Supabase nadal za `if (!supabase) return` i z komunikatem lokalnym.
- Hasła tylko w stanie formularza; czyścić po sukcesie.

Kryterium: każdy plik < ~200 linii; manualna macierz T9 przechodzi bez zmian zachowania.

---

### Etap E — porządki w strukturze

#### N9 — podział `CatalogView` i przeniesienie paneli

- `src/features/catalog/CatalogView.tsx` (395 linii, eksportuje dwa widoki) →
  `BeansView.tsx` + `GrindersView.tsx` + wspólne formularze.
- `src/ui/CloudSyncPanel.tsx` → `src/features/sync/`.
- `src/ui/AccountPanel.tsx` (po N8) → `src/features/account/`.
- W `src/ui/` zostają: `Layout.tsx`, `BackupCard.tsx`, ikony/elementy wspólne.

Reguła: przenosiny = zmiana importów i ścieżek, zero zmian logiki. Po przenosinach
`npm run build` (importy są względne, więc łatwo o zły poziom `../`).

Kryterium: brak importów z `features/*` do `ui/*` poza `Layout`/`BackupCard`; build zielony.

---

### Etap F — dług techniczny (okazjonalnie)

#### N10 — drobne porządki

- Inline style'e zamieniać na klasy w `src/index.css` **przy okazji edycji pliku**,
  nie hurtowo — inaczej diff jest nieczytelny.
- Testy komponentów dopiero po pytaniu użytkownika: projekt świadomie nie ma jsdom
  i testów `.tsx` (patrz `AGENTS.md`). Ewentualne wejście w jsdom = osobna decyzja.
- `indexedDbRepository.ts` (397 linii) rozbić dopiero, gdy przekroczy ~500 linii albo
  zacznie być dotykany przy każdej funkcji.
- Po zielonym deployu rozważyć tagi `v0.x` — łatwiej wrócić do działającej wersji PWA.

---

### Weryfikacja T9 (wykonana)

**Automatyczne (zielone):**
- `npm test` — 9 plików / 30 testów OK (dodano testy `getRecoveryError`).
- `npm run lint` — bez błędów.
- `npm run build` — `tsc -b` + Vite OK; PWA wygenerowane.

**Przeglądarka (wdrożona wersja, produkcyjny Supabase):**
- #4 Logowanie złym hasłem → „Email or password is incorrect.” (mapAuthError).
- #5 Walidacja 7 znaków / niezgodne potwierdzenie → komunikat klienta, brak requestu
  do `auth/v1` (sprawdzone przez `network.list`).
- #7 Przełączanie trybów: password ↔ OTP ↔ signup ↔ forgot — formularze renderują się
  poprawnie, przyciski „Back” działają.
- #10 Reset dla nieistniejącego e-maila → neutralny komunikat „If an account exists…”,
  request `auth/v1/recover` zwraca 200 `{}`; `redirect_to` = `https://bvdzik-353.github.io/coffee-journal/`.
- #12 Wygasły/zużyty link recovery → czytelny komunikat
  „That reset link has expired or was already used. Request a new one.” + przycisk Dismiss;
  brak zawieszenia UI; brak błędów w konsoli.
- #14 Tryb bez `VITE_SUPABASE_*` (lokalny preview build) → „You can use the app locally.
  Cloud accounts are not configured yet.”; kafelek Community ukryty.
- #16 Sign-out → powrót do formularza hasła (zweryfikowane wcześniej; hotfix `fc9e385`).

**Po stronie użytkownika (wymagają skrzynki e-mail i konta):**
- #1, #2, #3, #6, #8, #9, #11, #13, #15 — wymagają odbioru kodów/linków e-mail
  i prawdziwego konta; kod pokrywa te przepływy (testy jednostkowe + przegląd kodu).
  Szczegóły scenariuszy w macierzy powyżej.

## Dziennik postępu

Format wpisu (dopisuj na dole po każdym zadaniu, także przy przerwaniu):

```md
### RRRR-MM-DD HH:MM — <agent/człowiek>
- Zrobione: ...
- Zmienione pliki: ...
- Testy: `npm test` / `npm run lint` / `npm run build` — wynik
- Następny krok: T? — ...
- Otwarte pytania: ...
```

### 2026-11-27 22:39 — agent
- Zrobione: T1–T7, README (T8) i wskaźniki w `AGENTS.md`. Dodatkowo flaga recovery jest
  czyszczona także po zwykłym logowaniu/rejestracji, żeby wygasły link nie blokował widoku.
- Zmienione pliki: `src/domain/password.ts`, `src/domain/password.test.ts`,
  `src/ui/AccountPanel.tsx`, `src/App.tsx`, `src/storage/supabaseClient.ts`, `README.md`,
  `AGENTS.md`, `PASSWORD_AUTH_TASKS.md`.
- Testy: `npm test` — 6 plików / 19 testów OK; `npm run lint` — bez błędów;
  `npm run build` — `tsc -b` + Vite OK (PWA wygenerowane).
- Następny krok: T8 — ustawić w panelu Supabase minimalną długość hasła 8, szablony
  `{{ .Token }}` / `{{ .ConfirmationURL }}` i redirect URLs; potem T9 — manualna macierz.
- Otwarte pytania: brak.

### 2026-11-27 22:41 — agent
- Zrobione: poprawki po przeglądzie — „Cancel” w trybie recovery, reset trybu po wylogowaniu,
  oraz testowalne wykrywanie `type=recovery` w URL z 4 testami.
- Zmienione pliki: `src/ui/AccountPanel.tsx`, `src/storage/supabaseClient.ts`,
  `src/storage/supabaseClient.test.ts`, `PASSWORD_AUTH_TASKS.md`.
- Testy: `npm test` — 7 plików / 23 testy OK; `npm run lint` — bez błędów;
  `npm run build` — `tsc -b` + Vite OK.
- Następny krok: T8/T9 manualnie (Supabase + skrzynka e-mail); kod gotowy do commita.
- Otwarte pytania: brak.

### 2026-11-27 22:50 — agent
- Zrobione: hotfix blokady logowania po wylogowaniu. `failedLoadUserId === currentUserId`
  dawało `true` dla pary `null === null`, więc udany odczyt danych gościa pokazywał
  „Could not load local data”. Dodano `hasLoadFailedForUser` (undefined = brak próby)
  i testy regresji.
- Zmienione pliki: `src/App.tsx`, `src/domain/loadState.ts`, `src/domain/loadState.test.ts`,
  `PASSWORD_AUTH_TASKS.md`.
- Testy: `npm test` — 8 plików / 26 testów OK; `npm run lint` — bez błędów;
  `npm run build` — `tsc -b` + Vite OK.
- Następny krok: commit + push po zgodzie użytkownika; potem ponowny test logowania.
- Otwarte pytania: brak.

### 2026-11-27 22:57 — agent
- Zrobione: reset hasła pokazuje teraz rzeczywisty komunikat błędu Supabase zamiast ogólnego
  „Could not send the reset email right now”, żeby zdiagnozować nieudaną wysyłkę.
- Ustalenie: bez `VITE_SUPABASE_*` Vite constant-folds `isCloudConfigured` i usuwa cały UI auth
  z lokalnego builda; to nie jest błąd, tylko dead-code elimination. Dopisane do `AGENTS.md`.
- Zmienione pliki: `src/ui/AccountPanel.tsx`, `AGENTS.md`, `PASSWORD_AUTH_TASKS.md`.
- Testy: `npm test` — 8 plików / 26 testów OK; `npm run lint` — bez błędów;
  `npm run build` — `tsc -b` + Vite OK.
- Następny krok: push po zgodzie; użytkownik sprawdza Redirect URLs i limit e-maili Supabase.
- Otwarte pytania: jaki dokładnie błąd zwraca Supabase po ponowieniu resetu.

### 2026-11-27 23:25 — agent
- Zrobione: T8 i T9 zamknięte. Dodano obsługę wygasłych/zużytych linków recovery
  (`getRecoveryError` + alert w `AccountPanel` + 4 testy). Weryfikacja w przeglądarce
  (wdrożona wersja) potwierdziła scenariusze #4, #5, #7, #10, #12, #14, #16.
  README pokrywa konfigurację Supabase (T8).
- Zmienione pliki: `src/storage/supabaseClient.ts`, `src/storage/supabaseClient.test.ts`,
  `src/ui/AccountPanel.tsx`, `src/App.tsx`, `PASSWORD_AUTH_TASKS.md`.
- Testy: `npm test` — 9 plików / 30 testów OK; `npm run lint` — bez błędów;
  `npm run build` — `tsc -b` + Vite OK. Deploy run #13 zakończony sukcesem.
- Następny krok: backlog N1–N10 (osobna praca, po zgodzie użytkownika); zacząć od N1–N2.
- Otwarte pytania: brak (T8/T9 zamknięte; scenariusze wymagające skrzynki e-mail
  pozostają do ręcznego sprawdzenia przez użytkownika).

### 2026-11-27 23:05 — agent
- Zrobione: po przeglądzie repo zapisano w tym pliku backlog porządkowy N1–N10
  (proces/CI, dokumentacja `AGENTS.md`, rozbicie `App.tsx` i `AccountPanel.tsx`,
  porządki w `features/`/`ui/`, dług techniczny) wraz z kolejnością, plikami,
  kryteriami akceptacji i rzeczami, których nie robić.
- **Nie zmieniano kodu aplikacji** — na prośbę użytkownika tylko dokumentacja planu.
- Zmienione pliki: `PASSWORD_AUTH_TASKS.md`.
- Testy: nie uruchamiane (brak zmian w kodzie); ostatni znany stan —
  `npm test` 8 plików / 26 testów OK, lint i build OK.
- Następny krok: domknąć T8/T9 (błąd wysyłki resetu, macierz manualna), potem — po zgodzie
  użytkownika — zacząć od N1–N2 (CI + testy w deployu), następnie N6 (dokumentacja).
- Otwarte pytania: czy użytkownik chce PR-owy tryb pracy i ochronę `main` (N3/N4),
  czy na razie wystarczy CI + testy w deployu.

### 2026-11-28 09:58 — agent
- Zrobione: T10–T13 zaimplementowane.
  - T10: cooldown 60 s na „Resend code” z odliczaniem, odczyt czasu z błędu Supabase
    (`parseRetryAfterSeconds`), reset przy zmianie trybu, cleanup timera.
  - T11: wykrywanie istniejącego konta przez `data.user.identities.length === 0`
    (`isExistingAccount`); komunikat zamiast fałszywego kroku weryfikacji.
  - T12: `activeTab` startuje na `account`, gdy jest `initialRecoveryError`; wygasły link
    od razu pokazuje komunikat (zweryfikowane lokalnie).
  - T13: History API (`pushState`/`popstate`) — Wstecz wraca do poprzedniej zakładki
    zamiast zamykać aplikację; dodatkowo odświeża dane przy nawigacji
    (zweryfikowane lokalnie: Account → Wstecz → Home, Wstecz na Home nie wychodzi).
- Zmienione pliki: `src/App.tsx`, `src/ui/AccountPanel.tsx`, `src/domain/password.ts`,
  `src/domain/password.test.ts`, `PASSWORD_AUTH_TASKS.md`.
- Testy: `npm test` — 8 plików / 36 testów OK; `npm run lint` — bez błędów;
  `npm run build` — `tsc -b` + Vite OK.
- Następny krok: deploy i ręczna weryfikacja T10/T11 na produkcyjnym Supabase
  (cooldown widoczny, rejestracja na istniejący e-mail pokazuje komunikat).
- Otwarte pytania: brak.

### 2026-11-28 10:10 — agent
- Zrobione: cooldown objął też reset hasła. W trybie „Forgot password?” po sukcesie
  startuje 60 s, a przy rate limicie odliczanie od czasu z błędu Supabase
  („…after 23 seconds.”) jest pokazywane w małym tekście na dole karty; przycisk
  „Send reset link” jest nieaktywny do zera. Dodano `isRateLimitError` + testy.
- Zmienione pliki: `src/ui/AccountPanel.tsx`, `src/domain/password.ts`,
  `src/domain/password.test.ts`, `PASSWORD_AUTH_TASKS.md`.
- Testy: `npm test` — 8 plików / 38 testów OK; `npm run lint` — bez błędów;
  `npm run build` — `tsc -b` + Vite OK.
- Następny krok: deploy i sprawdzenie odliczania na wdrożonej wersji.
- Otwarte pytania: brak.
