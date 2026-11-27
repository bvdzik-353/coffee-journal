# Password authentication — execution plan and handoff

This file is the execution checklist for the feature described in `ACCOUNT_AND_SYNC_PLAN.md`
(password sign-in/sign-up, retained OTP, set/change password, password recovery).
`ACCOUNT_AND_SYNC_PLAN.md` stays the requirements source; this file tracks **how** to build it and
**how far** the work got.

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
- [ ] T8 — README gotowe; konfiguracja panelu Supabase po stronie użytkownika
- [ ] T9 — automatyczne checki zielone (7 plików / 23 testy); manualna macierz wymaga Supabase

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

## Definicja ukończenia

- Wszystkie zadania T1–T9 zaznaczone, Dziennik postępu ma finalny wpis.
- `npm test`, `npm run lint`, `npm run build` przechodzą.
- Manualna macierz testów zaliczona.
- README opisuje nowe przepływy i konfigurację Supabase.
- Zero zmian w `cloudSync.ts`, `indexedDbRepository.ts`, `repositories.ts` i SQL (poza świadomą decyzją użytkownika).
- Brak sekretów w repo i bundlu.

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
