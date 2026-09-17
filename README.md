# VocabMaster

VocabMaster is a local-first desktop vocabulary-learning application. It combines AI-generated definitions, translations, and example sentences with an Anki-style spaced-repetition system, selectable fill-in-the-blank exercises, Google Translate spreadsheet imports, and offline neural pronunciation.

An account is required to enter the app. After a session has been established, SQLite, dictionary validation, speech synthesis, and the language-model workflow continue to run locally, while Supabase synchronizes the vocabulary library and progress between computers whenever a network connection is available.

## Features

- Choose whether to learn English from Turkish or Turkish from English in **Settings**.
- Keep vocabulary, review schedules, exercises, imports, and statistics isolated by learning direction.
- Require every user to sign in, then privately synchronize words, examples, SRS progress, exercise results, and safe preferences through Supabase.
- Add words, phrases, contractions, and hyphenated compounds manually in the active learning language.
- Start on **Discover** with a weighted pool of English B2/C1/C2 vocabulary, selectable level filters, and dictionary-constrained Turkish translations.
- Reject likely English nonsense with an offline SCOWL dictionary, with an **Add anyway** option for valid rare terms.
- Normalize imported vocabulary such as `to live`, smart apostrophes, Unicode dashes, and repeated whitespace.
- Generate a definition, native-language translation, part of speech, and three example sentences through a local Ollama model.
- Import saved Google Translate entries from an exported Google Sheet using Google OAuth.
- Queue multiple Google imports and enrich them one at a time without blocking the remaining Add buttons.
- Review every currently due card with **Again**, **Hard**, **Good**, and **Easy** spaced-repetition ratings.
- Automatically recheck for cards that became due when the current learning queue is exhausted.
- Browse all learned words with translations, examples, and pronunciation when no review is due.
- Create, name, rename, and delete language-specific decks, and add or remove their words at any time.
- Build exercises from manually selected vocabulary or an entire saved deck.
- Choose between contextual fill-in-the-blank questions and drag-and-drop word unscrambling.
- Validate every AI-generated fill-in-the-blank question and fall back to a saved example sentence when possible.
- Show correct/incorrect answer feedback before advancing to the next exercise question.
- Hover or focus words inside examples and questions to see their meaning and add them to the learning list.
- Pronounce words locally with the KittenTTS Nano **Bella** voice.
- Track vocabulary status and exercise accuracy.

## How to use the app

### 1. First run

Sign in or create an account. Until authentication succeeds, VocabMaster shows only the account screen and does not mount the sidebar or any learning features. The Supabase session is persisted, so users normally remain signed in when reopening the app.

After authentication, choose the language you want to learn and the language used for translations. English and Turkish are currently available. Once setup is complete, **Discover** is the first section shown whenever the app opens.

Make sure [Ollama](https://ollama.com/) is installed and that the default model is available:

```bash
ollama pull llama3.1:8b-instruct-q4_K_M
```

VocabMaster checks the local Ollama server at `http://localhost:11434` and attempts to start `ollama serve` when necessary.

### 2. Add vocabulary

Open **Words**, type a term in the active learning language, and choose **Add Word**. Change the active direction from **Settings** at any time. Each direction has its own vocabulary and SRS progress; switching back restores the words and schedule for that pair.

English entries are normalized and checked against the bundled dictionary before they reach the language model. Turkish entries use language-aware Unicode normalization but do not yet have a bundled offline dictionary. For example:

| Entered value | Normalized value |
| --- | --- |
| `to live` | `live` |
| `To look up` | `look up` |
| `low‑key` | `low-key` |
| `don’t` | `don't` |
| `  compelling   reason  ` | `compelling reason` |

If every lexical part is known, compounds and phrases are accepted. Unknown entries produce a confirmation warning instead of being sent directly to the model. Choosing **Add anyway** also saves the normalized term in the personal dictionary.

After acceptance, the local model creates the learning content and VocabMaster stores the word and its first due review card.

The **Words** list shows ten entries per page. Use **Previous** and **Next** below the list to move between pages; searching by word, translation, or definition resets the list to the first matching page. Every card shows a live countdown to its next Learn review, including seconds when less than an hour remains, and switches to **Due now** automatically. It also shows successful completion counts for Fill in the Blank, Unscramble, and Listening Dictation, plus whether **Easy** has ever been selected. Choose **Edit meanings** on any card to correct both its learning-language definition and translated meaning. Saving updates the local record immediately and queues the new meanings for cloud synchronization.

A word becomes **learned** only after all three exercise types have each been answered correctly at least once and **Easy** has been selected for that word in Learn. The mastery state and its underlying exercise history are synchronized across devices.

### 3. Discover useful words

Open **Discover** to explore a randomly selected upper-intermediate or advanced English word. Each discovery card shows its B2/C1/C2 level, a definition, a Turkish translation, three example sentences, and Bella pronunciation. B2, C1, and C2 can be enabled independently on the Discover page or in **Settings**; new users start with C1 and C2 enabled. A `~` before a level identifies a curated difficulty-band estimate rather than a directly annotated CEFR level.

Choose **Next word** to draw another candidate or **Add to learning words** to create its SRS card. Words already in the learning library are excluded from future draws. VocabMaster tracks how often each candidate has appeared: frequently displayed words become less likely, but their probability never reaches zero and rises relatively as the rest of the collection catches up. This history is included in account preference synchronization.

The English pool combines B2 entries from the CEFR-J Vocabulary Profile with C1 entries from the Octanove Vocabulary Profile. The 1,499 most frequent NGSL words are removed, and a term is included only when an offline English-to-Turkish dictionary provides candidates. This produces about 2,500 useful upper-level words instead of assuming that either frequency or a proficiency label alone guarantees an appropriately challenging word.

For Discover, Ollama chooses the intended part of speech and a permitted dictionary candidate by index, but the displayed Turkish translation itself comes from the bundled bilingual data. Previously cached free-form translations are ignored after this upgrade. Dataset sources, transformations, and licenses are documented in [`src/assets/DISCOVERY_DATA_ATTRIBUTION.md`](src/assets/DISCOVERY_DATA_ATTRIBUTION.md). Turkish discovery is not enabled until a comparably reliable Turkish learner profile is added.

### 4. Import saved Google Translate entries

Google does not provide an API for reading the Saved list directly. VocabMaster therefore reads the sheet created by Google Translate:

1. Sign in at Google Translate.
2. Open the saved translations list.
3. Choose **Export to Google Sheets**.
4. In VocabMaster, open **Google Translate** and choose **Sign in with Google**.
5. Approve the read-only permissions in the browser.
6. Select the translation spreadsheet and choose **Refresh**.
7. Add any displayed entry. Already-saved words are marked instead of showing another Add button.

The importer strictly follows the active direction. For example, **learning English with Turkish translations** displays only English → Turkish rows; reverse Turkish → English rows remain hidden until the direction is switched in **Settings**.

Imports use the same normalization, dictionary validation, AI enrichment, example generation, and duplicate checks as manual additions. VocabMaster processes queued imports sequentially.

The connection is remembered with a refresh token until it is revoked, expires, or the user chooses **Disconnect**. See [Google Translate import setup](docs/google-translate-import.md) for developer OAuth configuration.

### 5. Learn with spaced repetition

Open **Learn** and start a learning session. VocabMaster loads every card that is due; there is no fixed session-size limit.

Reveal the answer and rate the card:

| Rating | First learning interval | Later behavior |
| --- | ---: | --- |
| Again | 1 minute | Restarts learning and reduces ease after a mature review |
| Hard | 10 minutes | At least one day longer, approximately `previous × 1.1` |
| Good | 1 day | At least one day longer, approximately `previous × ease × 0.8` |
| Easy | 4 days | Longer than Good, approximately `previous × ease × 0.8 × 1.2` |

The reduced growth applies whenever a card is rated again. Existing `next_review` dates are not rewritten, preventing a sudden backlog of cards that were already scheduled.

When the loaded queue is finished, VocabMaster immediately queries the database again. Any card whose interval elapsed during the session is shown without starting a separate session. Learning stops only when no card is currently due.

Quizzes do not start automatically from Learn. Use the separate **Exercises** page whenever you want to practise.

### 6. Create and manage decks

Open **Decks** and choose **Create deck**. Enter a unique name for the active language pair, then select words from the paginated 5 × 5 grid. At least two words are required when the deck is first created.

Select any existing deck to rename it or change its membership. A saved deck may temporarily contain zero or one word while it is being reorganized, but it cannot start an exercise until it contains at least two words. Decks are isolated by learning direction and are included in cloud synchronization.

### 7. Run an exercise

Open **Exercises** and choose a vocabulary source. **Choose words** provides the paginated 5 × 5 manual-selection grid; **Use a deck** selects all words in one saved deck. At least two words are required in either case. Choose **Continue**, then select one of three exercise modes:

- **Fill in the Blank** uses sentence context and multiple-choice answers. While the local model prepares questions, the app displays generation progress. Each question must contain exactly one `___` blank, must not reveal the answer, and must contain enough context. Invalid output is retried and may be replaced with a validated blank made from a saved example.
- **Unscramble the Word** presents the selected word's letters in a shuffled bank. Drag letters into the answer slots—or click them to place/remove them—then check the spelling. The **Clue** button reveals and locks the next letter from the left. Spaces, apostrophes, and hyphens remain fixed so only letters must be ordered.
- **Listening Dictation** plays Bella's pronunciation once automatically, provides a replay button, and asks you to type the word you heard. Answers ignore capitalization and surrounding whitespace. After an incorrect attempt, correctly positioned letters turn green and lock while incorrect positions clear for another attempt. The word remains hidden until it is completed or you choose **Reveal answer**, after which the word, meaning, and next-question control appear. Because Bella is the bundled English voice, this exercise is currently available only when learning English.

The exercise contains exactly one question for every selected word. Choose **Finish exercise** at any point to stop early and see results for the questions answered so far.

After answering:

- A correct choice turns green.
- A wrong choice turns red and the correct choice turns green.
- **Next Question** appears before the exercise advances.

Results are saved locally and included in **Stats**.

When a multiple-choice or Listening Dictation exercise ends, the results page includes a question-by-question review. Correct questions are green and incorrect questions are red. Multiple-choice mistakes display the meanings of both choices; dictation mistakes display the submitted spelling beside the correct word and its saved meaning. Exercises ended early review every completed question answered before finishing.

### 8. Explore sentences and pronunciation

- Choose the sound button on word cards or learning cards to hear the Bella voice.
- Hover or keyboard-focus a word in an example or exercise sentence to load its meaning.
- Move into the popup and choose **Add** to put an unfamiliar word into the normal vocabulary pipeline.
- When no card is due, use **Browse All Words** to review translations, examples, and pronunciation without changing SRS scheduling.

### 9. Earn achievements

Open **Achievements** to see the complete Steam-style badge collection. Progress is account-wide across every learning direction. A badge unlocks automatically when the learned-word total reaches 100, 250, 500, 1,000, and each listed milestone through 10,000. The gallery shows unlocked dates, locked goals, the number of words remaining, and progress toward the next badge. Selecting the notification shown at the moment of an unlock opens the gallery.

Progress is derived from synchronized `learned_at` timestamps instead of an editable counter. Once earned, an unlock record is stored in the local database and merged into cloud preferences, so a Steam-style badge remains unlocked even if a learned word is later removed.

### 10. Back up and restore with cloud sync

VocabMaster requires an account at startup. New accounts require a unique, case-insensitive username as well as an email and password. Email confirmation is required; after confirming, return to VocabMaster and sign in with either the email address or username. Accounts created before username support can claim one from the signed-in Account page.

SQLite remains the live offline database. While signed in, VocabMaster automatically performs a two-way sync of vocabulary, review progress, exercise history, decks, and portable preferences after local changes, when connectivity returns, at startup, and once per minute. **Sync now** is available for an immediate refresh. The Supabase session is kept in the app's webview storage and refreshed automatically, so reopening the app does not require another sign-in unless the session is revoked or the user signs out.

The first successful sync binds that local library to the account. Signing out leaves local data intact; signing into a different account cannot upload the bound library. This prevents vocabulary from one person being copied into another person's cloud account on a shared computer.

If Supabase briefly rejects a freshly issued session with `JWT issued at future`, VocabMaster retries the idempotent sync with jittered backoff. This is a transient Auth/Data API clock mismatch on the hosted service; local data remains available and the normal one-minute sync cycle continues.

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

### Supabase setup

The checked-in desktop configuration uses the project's public Supabase URL and publishable key. The publishable key is intentionally safe to distribute because every table is protected by Row-Level Security; never add a service-role key or database password to the app.

Before cloud sync is used for the first time:

1. Open the Supabase project dashboard and choose **SQL Editor**.
2. Run every SQL file in `supabase/migrations` in filename order, including `2026090103_decks.sql`.
3. Keep **Authentication → Providers → Email** enabled. Confirmation email is recommended.
4. Link the Supabase CLI and deploy the server-side username resolver:

   ```bash
   pnpm dlx supabase login
   pnpm dlx supabase link --project-ref gabengttxvzgvrlfrsro
   pnpm dlx supabase functions deploy username-login --no-verify-jwt
   ```

5. Build or reopen VocabMaster, then use **Account** to create the first user.

The function is intentionally server-side: it resolves a username to the private Auth email and attempts password authentication without returning that email to an unauthenticated desktop client. Function responses use one generic invalid-credentials message, so callers cannot use login errors to discover username/email pairs.

Self-hosted builds can override the checked-in public client configuration by copying `.env.example` to `.env.local` and changing `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. `.env.local` is gitignored.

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

VocabMaster uses a Tauri desktop shell with a React frontend. TypeScript owns presentation, learning orchestration, authentication, and synchronization; Rust owns native and security-sensitive integrations. Supabase authentication gates access to the application. SQLite is the offline source of truth and immediate working copy after sign-in, while Supabase provides a per-user replica for backup and multi-computer synchronization.

```mermaid
flowchart LR
    UI[React components] --> Stores[Zustand stores]
    Stores --> Services[TypeScript domain services]
    Services --> SQL[Tauri SQL plugin]
    SQL --> DB[(Local SQLite database)]
    Services --> Sync[Offline-first sync service]
    Sync --> Auth[Supabase Auth]
    Sync --> Cloud[(Supabase Postgres + RLS)]
    Stores --> Login[Username login Edge Function]
    Login --> Auth
    Login --> Cloud
    Services --> IPC[Tauri invoke commands]
    IPC --> Rust[Rust backend]
    Rust --> Ollama[Local Ollama server]
    Rust --> TTS[sherpa-onnx + KittenTTS]
    Rust --> Google[Google OAuth, Drive API, Sheets API]
```

### Frontend layers

- **Components** render Words, Decks, Learn, Exercises, Google Translate, Stats, Account, reusable quiz UI, interactive sentences, and pronunciation controls.
- **Zustand stores** hold feature state and asynchronous workflows for words, decks, learning sessions, exercises, Google import queues, account sessions, cloud sync, and audio playback.
- **Domain services** normalize terms according to the active language, validate English terms, serialize/retry model requests, validate fill-in-the-blank output, calculate SRS schedules, strictly parse Google rows for the active direction, expose pair-filtered database operations, and merge local/cloud records.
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
Manually selected word IDs or all word IDs from one deck
  -> choose fill-in-the-blank, unscramble, or listening-dictation mode
  -> fill blank: generate with Ollama, validate/retry/fallback, present choices
  -> unscramble: create unique letter tiles, shuffle them, preserve separators
  -> listening: shuffle words, play cached Bella audio, accept typed recall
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
| `words` | Normalized vocabulary, definitions, translations, part of speech, learning/translation languages, and creation time |
| `srs_cards` | Ease factor, interval, repetitions, status, next/last review times, whether Easy was ever selected, and the learned timestamp |
| `generated_content` | AI-generated example sentences associated with words |
| `quiz_results` | Per-word question correctness, exercise type, and session identifiers; successful events provide the mastery counters |
| `decks` | Named, language-specific deck metadata and synchronization identity |
| `deck_words` | Many-to-many membership between decks and vocabulary words |
| `settings` | Active learning/translation language pair, Ollama model, pair-specific Google sheet, and personal dictionary additions |
| `sync_tombstones` | Offline word and deck deletions waiting to be propagated to Supabase |

### Supabase data model

| Table | Responsibility |
| --- | --- |
| `vocab_items` | Per-user word snapshots containing definitions, translations, examples, SRS state, and mastery metadata |
| `quiz_events` | Immutable per-user exercise results linked to synchronized words |
| `decks` | Per-user deck names and synchronized vocabulary UUID memberships |
| `user_preferences` | A deliberately limited set of portable preferences; device credentials are excluded |
| `profiles` | Private account-to-username mapping with a case-insensitive unique username constraint |

Every per-user table has Row-Level Security enabled and forced. Separate read, insert, update, and delete policies require `auth.uid() = user_id`. Local and remote timestamps use last-write-wins merging, while soft-deletion records propagate removals made offline.

### Privacy and external boundaries

- Vocabulary and progress are always stored in local SQLite and are copied to Supabase only after the user signs in.
- Supabase Row-Level Security limits every cloud row to its authenticated owner. The app contains only a public publishable key and never a service-role key.
- Google OAuth client secrets, refresh tokens, and device-local Ollama settings are excluded from Supabase synchronization.
- Dictionary validation and pronunciation work offline.
- Definitions, translations, examples, hover meanings, and fill-in-the-blank exercises use the locally running Ollama model. Word unscrambling is generated entirely in the frontend.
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
| **Supabase Auth** | Email/password sign-up, email confirmation, persistent sessions, and token refresh |
| **Supabase Postgres + Row-Level Security** | Free hosted backup and per-user cross-device synchronization |
| **Supabase Edge Functions** | Private username-to-email resolution before password authentication |
| **supabase-js** | Auth session handling and typed PostgREST access from the desktop frontend |
| **Ollama** | Local model hosting and generation API |
| **Llama 3.1 8B Instruct Q4_K_M** | Default LLM for definitions, translations outside Discover, parts of speech, example sentences, dictionary-sense selection, hover meanings, and fill-in-the-blank questions |
| **SCOWL v2** | Bundled offline English dictionary used to block likely nonsense before AI generation |
| **CEFR-J + Octanove profiles** | Licensed B2/C1/C2 proficiency filtering for the English Discover pool |
| **NAWL + Words CEFR Dataset** | Cross-checked, openly licensed academic C1/C2 supplement for Discover |
| **A New Word Every Day corpus** | Hand-authored CC0 elevated-vocabulary supplement; practical bands are mapped to estimated C1/C2 |
| **English Wiktionary + FreeDict** | Offline Turkish candidates that constrain Discover translations and prevent free-form translation hallucinations |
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
supabase/
  migrations/        Cloud schema, RLS policies, profiles, decks, and username constraints
  functions/         Server-side username login resolver
docs/
  google-translate-import.md
```
