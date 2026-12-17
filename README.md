# PromoPilot

[English version](README.en.md)

Asystent AI, który pomaga zespołom planować promocję wydarzeń: w organizacji, klubie, domu kultury albo fundacji. Model językowy działa na własnym komputerze, bez płatnych usług i bez kluczy API.

![Pulpit z nadchodzącymi wydarzeniami i zadaniami](docs/zrzuty/pulpit-komputer.png)

## Jaki problem rozwiązuje

Promocja każdego wydarzenia to kilkanaście zadań rozłożonych na kilka tygodni: grafiki, plakaty, posty na kilku kanałach, mail, rolki. Zespół układa ten plan za każdym razem od zera, a wnioski z poprzednich akcji giną w rozmowach.

PromoPilot prowadzi przez cały proces:

1. Wpisujesz nazwę, datę, miejsce, cel i kanały.
2. Agent proponuje harmonogram. Możesz go poprawić, a zadania powstają dopiero po zatwierdzeniu.
3. Agent pisze szkice postów dopasowane do kanału. Gotowy tekst kopiujesz i publikujesz samodzielnie.
4. Zespół odhacza zadania, a terminy może dodać do swojego kalendarza z pliku .ics.
5. Po wydarzeniu wpisujesz wyniki. Agent pisze raport i wnioski, z których korzysta przy następnym planie.

## Co potrafi

| Funkcja | Opis |
|---|---|
| Plan promocji | Zadania z terminami, kanałami i osobami, do edycji przed zatwierdzeniem |
| Treści | Posty na Instagram i Facebook, scenariusz rolki, mail, brief dla grafika, slajd na ekrany |
| Kontrola faktów | Ostrzega przed datą, godziną, kwotą lub linkiem, których nie ma w danych wydarzenia |
| Harmonogram | Wszystkie terminy w jednym miejscu i eksport do kalendarza |
| Czat | Odpowiada na pytania o zadania i posty oraz proponuje zmiany do zatwierdzenia |
| Raport | Wyniki liczy program, model tylko je opisuje; eksport do PDF |
| Statystyki | Użycie agenta i modeli, widoczne tylko dla administratora |
| Serwer MCP | Te same narzędzia dostępne dla innych programów z obsługą MCP |

| Plan do zatwierdzenia | Czat z propozycją zmiany |
|---|---|
| ![Propozycja planu](docs/zrzuty/plan-komputer.png) | ![Czat z agentem](docs/zrzuty/czat-komputer.png) |
| **Raport po wydarzeniu** | **Tryb ciemny** |
| ![Raport](docs/zrzuty/raport-komputer.png) | ![Pulpit w trybie ciemnym](docs/zrzuty/pulpit-ciemny-komputer.png) |

<p>
  <img src="docs/zrzuty/pulpit-telefon.png" width="240" alt="Pulpit na telefonie">
  <img src="docs/zrzuty/posty-telefon.png" width="240" alt="Post na telefonie">
  <img src="docs/zrzuty/czat-telefon.png" width="240" alt="Czat na telefonie">
</p>

Osoby i wydarzenia na zrzutach są zmyślone.

## Zasady bezpieczeństwa

- **Decyduje człowiek.** Agent nie zmienia zadań sam. Pokazuje podgląd, a zmiana następuje po kliknięciu „Zatwierdź”.
- **Nic nie publikuje się samo.** Aplikacja nie ma połączenia z mediami społecznościowymi.
- **Wszystko zostaje u Ciebie.** Baza i model są na Twoim komputerze, a działająca aplikacja nie łączy się z żadną usługą w internecie.
- **Bez danych uczestników.** Aplikacja nie ma na nie miejsca. E-maile, telefony, numery PESEL i numery indeksów są ukrywane, zanim tekst trafi do modelu. Imion i nazwisk nie da się wykryć automatycznie, więc nie wpisuj ich w opisach.
- **Dostęp tylko z tego komputera.** Aplikacja nie przyjmuje połączeń z sieci.

## Wymagania

- Windows 10 lub 11
- [Node.js](https://nodejs.org) 22.13 lub nowszy z linii 22, albo wersja 24
- [Ollama](https://ollama.com/download)
- Karta graficzna z 8 GB pamięci dla modeli 7B albo z 4 GB dla modelu 3B
- 16 GB pamięci RAM
- Około 15 GB wolnego miejsca na trzy modele i aplikację

Bez wystarczającej karty Ollama użyje procesora. Aplikacja zadziała, ale na odpowiedź poczekasz znacznie dłużej.

## Uruchomienie

### 1. Ollama i modele

W PowerShellu:

```powershell
winget install Ollama.Ollama
```

Otwórz nowe okno PowerShella i pobierz modele:

```powershell
ollama pull qwen2.5:7b
ollama pull qwen2.5:3b
ollama pull SpeakLeash/bielik-minitron-7B-v3.0-instruct:Q4_K_M
```

| Model | Rozmiar | Do czego |
|---|---|---|
| Qwen 2.5 7B | 4,7 GB | Domyślny |
| Bielik Minitron 7B | 4,5 GB | Polski model, do porównania jakości tekstów |
| Qwen 2.5 3B | 1,9 GB | Zapasowy, gdy brakuje pamięci |

Na początek wystarczy pierwszy. Aktywny model zmienisz w Ustawieniach, a listę modeli w pliku [src/agent/models.ts](src/agent/models.ts).

### 2. Aplikacja

Pobierz kod i w folderze projektu uruchom:

```powershell
npm install
npm run build
npm start
```

Otwórz <http://localhost:3000> i zaloguj się adresem `test@test`, bez hasła. To jedyny adres, który przyjmuje wersja demonstracyjna. Przy następnych uruchomieniach wystarczy `npm start`.

Niczego nie trzeba konfigurować. Przy pierwszym uruchomieniu powstają plik `.env` z ustawieniami i lokalna baza z trzema przykładowymi wydarzeniami.

Bez Ollamy też możesz obejrzeć aplikację, ale agent niczego nie napisze. Gotowe odpowiedzi zamiast modelu włączysz ustawieniem `FAKE_LLM="1"` w pliku `.env`.

## Twoje dane

Wszystko, co wpiszesz, trafia do jednego pliku na Twoim komputerze: `data/promopilot.db`. Folder `data` i plik `.env` są wykluczone z repozytorium, więc każdy po pobraniu kodu zaczyna tylko z przykładami i widzi wyłącznie własne dane.

```powershell
npm run db:clean-demo  # usuwa przykłady, Twoje wydarzenia zostają
npm run db:seed        # dodaje przykłady od nowa, z aktualnymi datami
```

Żeby zacząć całkiem od zera, zatrzymaj aplikację, usuń folder `data` i uruchom `npm start`.

## Kopie zapasowe

Baza to jeden plik: `data/promopilot.db`. Działająca aplikacja raz dziennie zapisuje kopię w `data/kopie` i trzyma 14 ostatnich. Żeby przywrócić dane, zatrzymaj aplikację, usuń pliki `promopilot.db-wal` i `promopilot.db-shm`, jeśli istnieją, i zastąp `promopilot.db` wybraną kopią.

Kopie leżą na tym samym dysku, więc co jakiś czas przenieś jedną w inne miejsce.

## Serwer MCP

Serwer udostępnia te same dziewięć narzędzi, z których korzysta czat. Propozycje zmian trafiają na pulpit osoby z `MCP_MEMBER_EMAIL` i czekają na zatwierdzenie. Ta osoba musi wcześniej choć raz zalogować się w aplikacji lub być dodana w Ustawieniach.

Konfiguracja klienta MCP w Windowsie:

```json
{
  "mcpServers": {
    "promopilot": {
      "command": "cmd",
      "args": ["/c", "npm", "run", "--silent", "--prefix", "C:\\sciezka\\do\\promopilot", "mcp"]
    }
  }
}
```

**Uwaga:** jeśli klient MCP korzysta z modelu w chmurze, odczytane dane trafią do jego dostawcy. Żeby nic nie opuszczało komputera, podłącz klienta z modelem lokalnym.

## Wdrożenie w zespole

Wersja demonstracyjna działa tylko na jednym komputerze i do testów nie potrzebujesz tej części. Przyda się, gdy z aplikacji ma korzystać cały zespół.

### Logowanie Google

1. W [Google Cloud Console](https://console.cloud.google.com) utwórz projekt i uzupełnij ekran zgody OAuth.
2. Utwórz identyfikator klienta OAuth typu „Aplikacja internetowa”.
3. Dodaj autoryzowane adresy przekierowania:
   - `http://localhost:3000/api/auth/callback/google`
   - `https://TWÓJ-ADRES/api/auth/callback/google`, jeśli udostępniasz aplikację zespołowi
4. W pliku `.env` wpisz identyfikator i klucz do `GOOGLE_CLIENT_ID` i `GOOGLE_CLIENT_SECRET`, a adres konta Google administratora do `ADMIN_EMAIL`. Potem uruchom aplikację ponownie.

Dopóki ekran zgody ma status testowy, Google wpuszcza tylko osoby z listy testerów. Członków zespołu dodajesz w aplikacji: Ustawienia, sekcja „Członkowie zespołu”.

### Udostępnienie przez internet

Aplikacja przyjmuje połączenia tylko z komputera, na którym działa. Zespołowi udostępnisz ją przez [Tailscale Funnel](https://tailscale.com/kb/1223/funnel), bez zmian w routerze:

1. Zainstaluj Tailscale i zaloguj się.
2. Uruchom `tailscale funnel --bg 3000`. Przy pierwszym użyciu Tailscale poprosi o włączenie Funnel, a potem poda adres zakończony na `.ts.net`.
3. Wpisz ten adres do `NEXTAUTH_URL` w pliku `.env` i uruchom aplikację ponownie. Logowanie bez Google wyłączy się samo.
4. Dodaj ten adres w Google, tak jak wyżej.

Adres jest dostępny z całego internetu, ale bez konta dodanego przez administratora widać tylko ekran logowania. Komputer musi być włączony i nie może być uśpiony. Udostępnianie wyłączysz poleceniem `tailscale funnel reset`.

## Architektura

```mermaid
flowchart LR
  Przegladarka["Przeglądarka<br>telefon lub komputer"]
  KlientMCP["Klient MCP"]

  subgraph Komputer["Komputer zespołu"]
    Next["Next.js<br>strony, API, logowanie"]
    MCP["Serwer MCP"]
    Domena["Domena<br>wydarzenia, zadania, raporty"]
    Agent["Agent<br>kolejka, prompty, narzędzia"]
    Baza[("SQLite")]
    Ollama["Ollama<br>Qwen lub Bielik"]
  end

  Przegladarka --> Next
  KlientMCP --> MCP
  Next --> Domena
  MCP --> Domena
  Domena --> Agent
  Domena --> Baza
  Agent --> Ollama
```

Tak powstaje zmiana zaproponowana w czacie:

```mermaid
sequenceDiagram
  actor Osoba
  participant Aplikacja
  participant Model as Model lokalny
  participant Baza
  Osoba->>Aplikacja: Przesuń plakaty na piątek
  Aplikacja->>Model: Pytanie i lista narzędzi
  Model->>Aplikacja: Wywołanie zmien_zadanie
  Aplikacja->>Baza: Zapis propozycji
  Aplikacja->>Osoba: Podgląd: było i będzie
  Osoba->>Aplikacja: Zatwierdź
  Aplikacja->>Baza: Zmiana zadania
```

Najważniejsze decyzje:

- **Wymuszony format.** Plany, posty i raporty model zwraca jako JSON zgodny ze schematem. Błędna odpowiedź wraca do niego z opisem błędu, najwyżej trzy próby.
- **Kolejka.** Karta graficzna obsługuje jedną prośbę naraz, a czekający widzą swoje miejsce.
- **Liczby poza modelem.** Frekwencję, wykonanie celu i najlepszy kanał liczy kod. W tekście raportu oznacza liczby, których nie ma w danych.
- **Wspólne narzędzia.** Czat i serwer MCP korzystają z tego samego pliku [agent-tools.ts](src/domain/agent-tools.ts).

| Folder | Zawartość |
|---|---|
| [src/agent](src/agent) | Rozmowa z modelem: prompty, kolejka, kontrola formatu |
| [src/domain](src/domain) | Zasady działania: wydarzenia, plany, zadania, raporty, narzędzia |
| [src/app](src/app) | Strony, API i akcje serwerowe |
| [src/components](src/components) | Interfejs |
| [src/mcp](src/mcp) | Serwer MCP |
| [prisma](prisma) | Model danych, migracje, dane przykładowe |

Technologie: Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui, Prisma 7 z SQLite, NextAuth, Ollama, Vitest, Playwright.

## Praca nad kodem

```powershell
npm run db:migrate  # tworzy migrację po zmianie modelu danych
npm run dev         # wersja deweloperska
npm run lint
npm run typecheck
npm test            # testy jednostkowe i testy na bazie
npm run test:e2e    # testy w przeglądarce Edge, na komputerze i telefonie
```

Testy korzystają z osobnej bazy i atrapy modelu, więc nie wymagają Ollamy ani Google.

Logo podmienisz w pliku [public/logo.svg](public/logo.svg), a kolory w [src/app/globals.css](src/app/globals.css).

## Ograniczenia

- Małe modele robią błędy językowe i czasem gubią się w poleceniach. Przeczytaj każdy tekst przed publikacją.
- Kontrola faktów sprawdza daty, godziny, kwoty i linki. Nie wykryje zmyślonego nazwiska ani nagrody.
- Testy automatyczne nie oceniają jakości tekstów, bo działają na atrapie modelu.
