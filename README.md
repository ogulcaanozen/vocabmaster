# VocabMaster

VocabMaster is a local-first desktop vocabulary-learning application. It combines AI-generated definitions, translations, and example sentences with an Anki-style spaced-repetition system, selectable fill-in-the-blank exercises, Google Translate spreadsheet imports, and offline neural pronunciation.

The learning database, dictionary validation, speech synthesis, and language model workflow run locally. A network connection is only required for the optional Google Translate import and for downloading/installing development dependencies or Ollama models.

## Features

- Add English words, phrases, contractions, and hyphenated compounds manually.
- Reject likely nonsense with an offline SCOWL dictionary, with an **Add anyway** option for valid rare terms.
- Normalize imported vocabulary such as `to live`, smart apostrophes, Unicode dashes, and repeated whitespace.
- Generate a definition, native-language translation, part of speech, and three example sentences through a local Ollama model.
- Import saved Google Translate entries from an exported Google Sheet using Google OAuth.
- Queue multiple Google imports and enrich them one at a time without blocking the remaining Add buttons.
- Review every currently due card with **Again**, **Hard**, **Good**, and **Easy** spaced-repetition ratings.
- Automatically recheck for cards that became due when the current learning queue is exhausted.
- Browse all learned words with translations, examples, and pronunciation when no review is due.
- Build exercises from any selected vocabulary, with 25 words shown per selection page.
- Validate every AI-generated fill-in-the-blank question and fall back to a saved example sentence when possible.
- Show correct/incorrect answer feedback before advancing to the next exercise question.
- Hover or focus words inside examples and questions to see their meaning and add them to the learning list.
- Pronounce words locally with the KittenTTS Nano **Bella** voice.
- Track vocabulary status and exercise accuracy.

## How to use the app

### 1. First run

Choose your native language. VocabMaster uses it when the local language model creates translations.

Make sure [Ollama](https://ollama.com/) is installed and that the default model is available:

```bash
ollama pull llama3.1:8b-instruct-q4_K_M
```

VocabMaster checks the local Ollama server at `http://localhost:11434` and attempts to start `ollama serve` when necessary.

### 2. Add vocabulary

Open **Words**, type an English term, and choose **Add Word**.

The entry is normalized and checked against the bundled dictionary before it reaches the language model. For example:

| Entered value | Normalized value |
| --- | --- |
| `to live` | `live` |
| `To look up` | `look up` |
| `low‑key` | `low-key` |
| `don’t` | `don't` |
| `  compelling   reason  ` | `compelling reason` |

If every lexical part is known, compounds and phrases are accepted. Unknown entries produce a confirmation warning instead of being sent directly to the model. Choosing **Add anyway** also saves the normalized term in the personal dictionary.

After acceptance, the local model creates the learning content and VocabMaster stores the word and its first due review card.

### 3. Import saved Google Translate entries

Google does not provide an API for reading the Saved list directly. VocabMaster therefore reads the sheet created by Google Translate:

1. Sign in at Google Translate.
2. Open the saved translations list.
3. Choose **Export to Google Sheets**.
4. In VocabMaster, open **Google Translate** and choose **Sign in with Google**.
5. Approve the read-only permissions in the browser.
6. Select the translation spreadsheet and choose **Refresh**.
7. Add any displayed English entry. Already-saved words are marked instead of showing another Add button.

Imports use the same normalization, dictionary validation, AI enrichment, example generation, and duplicate checks as manual additions. VocabMaster processes queued imports sequentially.

The connection is remembered with a refresh token until it is revoked, expires, or the user chooses **Disconnect**. See [Google Translate import setup](docs/google-translate-import.md) for developer OAuth configuration.

### 4. Learn with spaced repetition

Open **Learn** and start a learning session. VocabMaster loads every card that is due; there is no fixed session-size limit.

Reveal the answer and rate the card:

| Rating | First learning interval | Later behavior |
| --- | ---: | --- |
| Again | 1 minute | Restarts learning and reduces ease after a mature review |
| Hard | 10 minutes | At least one day longer, approximately `previous × 1.2` |
| Good | 1 day | At least one day longer, approximately `previous × ease` |
| Easy | 5 days | Longer than Good, approximately `previous × ease × 1.3` |

When the loaded queue is finished, VocabMaster immediately queries the database again. Any card whose interval elapsed during the session is shown without starting a separate session. Learning stops only when no card is currently due.

Quizzes do not start automatically from Learn. Use the separate **Exercises** page whenever you want to practise.

### 5. Run an exercise

Open **Exercises**, select at least two words, and choose **Start Exercise**. Selection is visually highlighted and remains available across the paginated 5 × 5 word grid.

While the local model prepares questions, the app displays generation progress. Each question must contain exactly one `___` blank, must not reveal the answer, and must contain enough surrounding context. Invalid model output is retried and may be replaced with a validated blank made from a saved example sentence.

After answering:

- A correct choice turns green.
- A wrong choice turns red and the correct choice turns green.
- **Next Question** appears before the exercise advances.

Results are saved locally and included in **Stats**.

### 6. Explore sentences and pronunciation

- Choose the sound button on word cards or learning cards to hear the Bella voice.
- Hover or keyboard-focus a word in an example or exercise sentence to load its meaning.
- Move into the popup and choose **Add** to put an unfamiliar word into the normal vocabulary pipeline.
- When no card is due, use **Browse All Words** to review translations, examples, and pronunciation without changing SRS scheduling.

## Run from source

### Prerequisites

- Node.js 22.12 or newer
- pnpm
- Rust 1.77.2 or newer
- The native build prerequisites required by Tauri 2 for your operating system
- Ollama with `llama3.1:8b-instruct-q4_K_M`

The repository already contains the SCOWL word list and the KittenTTS/sherpa-onnx runtime assets used by the app.

```bash
git clone https://github.com/ogulcaanozen/vocabmaster.git
cd vocabmaster
pnpm install
ollama pull llama3.1:8b-instruct-q4_K_M
pnpm exec tauri dev
```

Create a production bundle with:

```bash
pnpm exec tauri build
```

Useful verification commands:

```bash
pnpm lint
pnpm build
cargo test --manifest-path src-tauri/Cargo.toml
```

### Optional Google OAuth setup for self-built binaries

Distributed binaries can contain the developer's OAuth configuration, so end users only need to click **Sign in with Google**. For a self-built binary using a different Google Cloud project:

1. Enable the Google Sheets API and Google Drive API.
2. Configure the OAuth consent screen and test users when the app is in testing mode.
3. Create an OAuth client with application type **Desktop app**.
4. Update `CLIENT_ID` in `src-tauri/src/google.rs` to the matching desktop client ID.
5. Save the downloaded OAuth JSON as `src-tauri/google_oauth.local.json`, or set `VOCABMASTER_GOOGLE_CLIENT_SECRET` while building.
6. Rebuild the Tauri application.

`src-tauri/google_oauth.local.json` is gitignored. Do not commit OAuth secrets or saved tokens.

## Architecture and system design

VocabMaster uses a Tauri desktop shell with a React frontend. TypeScript owns presentation and learning orchestration; Rust owns native and security-sensitive integrations. SQLite is the source of truth for vocabulary, scheduling, generated examples, settings, and exercise results.

```mermaid
flowchart LR
    UI[React components] --> Stores[Zustand stores]
    Stores --> Services[TypeScript domain services]
    Services --> SQL[Tauri SQL plugin]
    SQL --> DB[(Local SQLite database)]
    Services --> IPC[Tauri invoke commands]
    IPC --> Rust[Rust backend]
    Rust --> Ollama[Local Ollama server]
    Rust --> TTS[sherpa-onnx + KittenTTS]
    Rust --> Google[Google OAuth, Drive API, Sheets API]
```

### Frontend layers

- **Components** render Words, Learn, Exercises, Google Translate, Stats, reusable quiz UI, interactive sentences, and pronunciation controls.
- **Zustand stores** hold feature state and asynchronous workflows for words, learning sessions, exercises, Google import queues, and audio playback.
- **Domain services** normalize and validate English terms, serialize/retry model requests, validate fill-in-the-blank output, calculate SRS schedules, parse Google export rows, and expose database operations.
- **Tauri command wrappers** provide typed TypeScript calls into Rust for Ollama, OAuth, Google APIs, and speech synthesis.

### Native backend

The Rust backend exposes a small command surface:

- `ollama.rs` talks to Ollama's local HTTP API and requests plain text or structured JSON.
- `google.rs` implements OAuth 2.0 Authorization Code flow with PKCE, a random loopback callback port, token refresh/revocation, and read-only Drive/Sheets requests.
- `tts.rs` loads the bundled int8 KittenTTS model through sherpa-onnx, selects Bella, synthesizes PCM samples, and returns WAV audio to the frontend.
- `lib.rs` configures Tauri plugins, starts Ollama when needed, preloads TTS in the background, registers commands, and stops an Ollama process that the app started.

### Core data flows

#### Add or import a word

```text
Input or sheet row
  -> Unicode and vocabulary normalization
  -> offline dictionary validation
  -> optional user confirmation
  -> serialized Ollama generation with retries
  -> word + examples + initial SRS card in SQLite
```

Google imports pass through a FIFO queue so several additions can be requested while the model is processing the current item.

#### Review a card

```text
Query all cards where next_review <= now
  -> show card and learning content
  -> calculate four rating-specific schedules
  -> save selected SRS state
  -> continue through the queue
  -> query due cards again when the queue is exhausted
```

This second query is important: a card rated Again early in a long session can become due before the remaining cards are finished.

#### Generate an exercise

```text
Selected word IDs
  -> load words and saved examples
  -> serialize Ollama question generation
  -> validate/retry/fallback
  -> present shuffled choices
  -> persist per-question result
  -> aggregate local statistics
```

#### Pronounce a word

```text
Sound button
  -> normalize term
  -> Tauri speech command
  -> sherpa-onnx KittenTTS inference
  -> in-memory WAV
  -> base64 response
  -> browser Audio playback and 100-entry cache
```

### SQLite data model

| Table | Responsibility |
| --- | --- |
| `words` | Normalized vocabulary, definitions, translations, part of speech, and creation time |
| `srs_cards` | Ease factor, interval, repetitions, status, and next/last review times |
| `generated_content` | AI-generated example sentences associated with words |
| `quiz_results` | Per-question correctness and session identifiers |
| `settings` | Native language, Ollama model, quiz size, selected Google sheet, and personal dictionary additions |

### Privacy and external boundaries

- Vocabulary and progress are stored in a local SQLite database.
- Dictionary validation and pronunciation work offline.
- Definitions, translations, examples, hover meanings, and exercises use the locally running Ollama model.
- Google is contacted only when the Google Translate import is connected or refreshed.
- OAuth requests only `spreadsheets.readonly` and `drive.metadata.readonly`.
- The refresh token is stored in the operating system's per-user application configuration directory and removed on disconnect.

## Technologies

| Technology | Used for |
| --- | --- |
| **Tauri 2** | Cross-platform desktop shell, bundling, native command bridge, resource management, and app lifecycle |
| **Rust** | Ollama HTTP integration, Google OAuth/API access, offline TTS inference, WAV encoding, and native process management |
| **React 19** | Component-based desktop user interface |
| **TypeScript 5.9** | Typed frontend domain logic, validation, scheduling, and integration contracts |
| **Vite 8** | Frontend development server and production bundling |
| **Tailwind CSS 4** | UI styling and responsive layouts |
| **Zustand 5** | Feature stores and asynchronous workflow state |
| **SQLite** | Local persistence for words, examples, SRS state, settings, and exercise results |
| **Tauri SQL plugin** | Safe frontend access to the app's SQLite database |
| **Ollama** | Local model hosting and generation API |
| **Llama 3.1 8B Instruct Q4_K_M** | Default LLM for definitions, native-language translations, parts of speech, example sentences, hover meanings, and fill-in-the-blank questions |
| **SCOWL v2** | Bundled offline English dictionary used to block likely nonsense before AI generation |
| **sherpa-onnx** | Native offline ONNX text-to-speech runtime |
| **KittenTTS Nano v0.8 int8** | Bundled neural English speech model |
| **Bella voice** | Selected KittenTTS speaker for vocabulary pronunciation |
| **eSpeak NG data** | Grapheme-to-phoneme and language resources required by the speech model |
| **HTMLAudioElement + Blob URLs** | Playback and in-memory caching of generated WAV pronunciation |
| **Google OAuth 2.0 + PKCE** | Secure browser sign-in with a loopback desktop callback and persistent refresh tokens |
| **Google Drive API** | Read-only discovery of the user's spreadsheets |
| **Google Sheets API** | Read-only retrieval of exported Google Translate rows |
| **Reqwest + Tokio** | Asynchronous HTTP requests and networking in the Rust backend |
| **Serde** | JSON serialization for Ollama, Google, and Tauri command payloads |
| **ESLint** | Frontend static analysis |

## Repository layout

```text
src/
  components/        React screens and reusable UI
  stores/            Zustand feature stores
  lib/               Database, validation, SRS, AI, and import services
  assets/scowl/      Offline English dictionary
src-tauri/
  src/               Rust native integrations
  resources/tts/     Bundled KittenTTS model and eSpeak NG data
  tauri.conf.json    Desktop and bundle configuration
docs/
  google-translate-import.md
```
