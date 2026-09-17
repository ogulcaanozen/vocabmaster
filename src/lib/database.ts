import Database from '@tauri-apps/plugin-sql';
import {
  DEFAULT_LANGUAGE_PAIR,
  isSupportedLanguage,
  type LanguagePair,
  type SupportedLanguage,
} from './languages';
import type { ReviewRating } from './srsAlgorithm';
import { isWordLearned } from './wordMastery';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_UNLOCKED_EVENT,
  ACHIEVEMENT_UNLOCKS_SETTING,
  achievementUnlockedAtCount,
  parseAchievementUnlocks,
  serializeAchievementUnlocks,
  type AchievementUnlocks,
} from './achievements';

let db: Database | null = null;

export const LOCAL_DATA_CHANGED_EVENT = 'vocabmaster:local-data-changed';

function notifyLocalDataChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(LOCAL_DATA_CHANGED_EVENT));
  }
}

async function addColumnIfMissing(
  db: Database,
  table: string,
  column: string,
  definition: string,
): Promise<void> {
  const columns = await db.select<{ name: string }[]>(`PRAGMA table_info(${table})`);
  if (!columns.some((item) => item.name === column)) {
    await db.execute(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export async function getDb(): Promise<Database> {
  if (!db) {
    db = await Database.load('sqlite:vocabmaster.db');
    await runMigrations(db);
  }
  return db;
}

async function runMigrations(db: Database) {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS words (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      word TEXT NOT NULL,
      definition TEXT,
      translation TEXT,
      part_of_speech TEXT,
      learning_language TEXT NOT NULL,
      translation_language TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(word, learning_language, translation_language)
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS srs_cards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      word_id INTEGER NOT NULL REFERENCES words(id) ON DELETE CASCADE,
      ease_factor REAL DEFAULT 2.5,
      interval_days REAL DEFAULT 0,
      repetitions INTEGER DEFAULT 0,
      next_review DATETIME NOT NULL,
      last_reviewed DATETIME,
      status TEXT DEFAULT 'new'
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS generated_content (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      word_id INTEGER NOT NULL REFERENCES words(id) ON DELETE CASCADE,
      sentence TEXT NOT NULL,
      context TEXT,
      generated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS quiz_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      word_id INTEGER NOT NULL REFERENCES words(id),
      question_type TEXT DEFAULT 'fill_blank',
      correct BOOLEAN,
      answered_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
  const quizColumns = await db.select<{ name: string }[]>('PRAGMA table_info(quiz_results)');
  if (!quizColumns.some((column) => column.name === 'question_type')) {
    await db.execute(
      "ALTER TABLE quiz_results ADD COLUMN question_type TEXT DEFAULT 'fill_blank'",
    );
  }

  await addColumnIfMissing(db, 'words', 'sync_id', 'TEXT');
  await addColumnIfMissing(db, 'words', 'updated_at', 'TEXT');
  await addColumnIfMissing(db, 'quiz_results', 'sync_id', 'TEXT');
  await addColumnIfMissing(db, 'quiz_results', 'updated_at', 'TEXT');
  await addColumnIfMissing(db, 'settings', 'updated_at', 'TEXT');
  await addColumnIfMissing(db, 'srs_cards', 'easy_ever', 'INTEGER NOT NULL DEFAULT 0');
  await addColumnIfMissing(db, 'srs_cards', 'learned_at', 'TEXT');
  await db.execute(`
    CREATE TABLE IF NOT EXISTS sync_tombstones (
      sync_id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      learning_language TEXT,
      translation_language TEXT,
      normalized_word TEXT,
      deleted_at TEXT NOT NULL
    )
  `);
  await db.execute(`
    CREATE TABLE IF NOT EXISTS decks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sync_id TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      learning_language TEXT NOT NULL,
      translation_language TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);
  await db.execute(`
    CREATE TABLE IF NOT EXISTS deck_words (
      deck_id INTEGER NOT NULL REFERENCES decks(id) ON DELETE CASCADE,
      word_id INTEGER NOT NULL REFERENCES words(id) ON DELETE CASCADE,
      added_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (deck_id, word_id)
    )
  `);
  await db.execute(`
    CREATE TABLE IF NOT EXISTS discovery_cache (
      word TEXT NOT NULL,
      learning_language TEXT NOT NULL,
      translation_language TEXT NOT NULL,
      definition TEXT NOT NULL,
      translation TEXT NOT NULL,
      part_of_speech TEXT NOT NULL,
      sentences_json TEXT NOT NULL,
      generated_at TEXT NOT NULL,
      content_version INTEGER NOT NULL DEFAULT 2,
      PRIMARY KEY (word, learning_language, translation_language)
    )
  `);
  await addColumnIfMissing(db, 'discovery_cache', 'content_version', 'INTEGER NOT NULL DEFAULT 1');
  await db.execute('CREATE UNIQUE INDEX IF NOT EXISTS idx_words_sync_id ON words(sync_id) WHERE sync_id IS NOT NULL');
  await db.execute('CREATE UNIQUE INDEX IF NOT EXISTS idx_quiz_results_sync_id ON quiz_results(sync_id) WHERE sync_id IS NOT NULL');
  await db.execute('CREATE UNIQUE INDEX IF NOT EXISTS idx_decks_pair_name_ci ON decks(learning_language, translation_language, lower(name))');
  await db.execute('CREATE INDEX IF NOT EXISTS idx_deck_words_word_id ON deck_words(word_id)');
  await db.execute(`
    UPDATE words
    SET updated_at = COALESCE(updated_at, created_at, CURRENT_TIMESTAMP)
    WHERE updated_at IS NULL OR trim(updated_at) = ''
  `);
  await db.execute(`
    UPDATE quiz_results
    SET updated_at = COALESCE(updated_at, answered_at, CURRENT_TIMESTAMP)
    WHERE updated_at IS NULL OR trim(updated_at) = ''
  `);
  await db.execute(`
    UPDATE settings
    SET updated_at = COALESCE(updated_at, CURRENT_TIMESTAMP)
    WHERE updated_at IS NULL OR trim(updated_at) = ''
  `);

  // Default settings (native_language is NOT set here — it's set during first-run setup)
  await db.execute(`INSERT OR IGNORE INTO settings (key, value) VALUES ('ollama_model', 'llama3.1:8b-instruct-q4_K_M')`);
  // Fix: update old model name to match installed model
  await db.execute(`UPDATE settings SET value = 'llama3.1:8b-instruct-q4_K_M' WHERE key = 'ollama_model' AND value = 'llama3.1'`);

  const existingPair = await db.select<{ key: string; value: string }[]>(
    "SELECT key, value FROM settings WHERE key IN ('learning_language', 'translation_language', 'native_language')",
  );
  const setting = (key: string) => existingPair.find((item) => item.key === key)?.value ?? null;
  const nativeLanguage = setting('native_language');
  if (!setting('learning_language') && nativeLanguage) {
    const translationLanguage: SupportedLanguage = isSupportedLanguage(nativeLanguage)
      ? nativeLanguage
      : DEFAULT_LANGUAGE_PAIR.translationLanguage;
    const learningLanguage: SupportedLanguage = translationLanguage === 'English' ? 'Turkish' : 'English';
    await db.execute(
      "INSERT OR REPLACE INTO settings (key, value) VALUES ('learning_language', ?)",
      [learningLanguage],
    );
    await db.execute(
      "INSERT OR REPLACE INTO settings (key, value) VALUES ('translation_language', ?)",
      [translationLanguage],
    );
  }
}

export async function isFirstRun(): Promise<boolean> {
  const [learningLanguage, translationLanguage] = await Promise.all([
    getSetting('learning_language'),
    getSetting('translation_language'),
  ]);
  return !isSupportedLanguage(learningLanguage)
    || !isSupportedLanguage(translationLanguage)
    || learningLanguage === translationLanguage;
}

// ── Word Operations ──

export interface Word {
  id: number;
  word: string;
  definition: string | null;
  translation: string | null;
  part_of_speech: string | null;
  learning_language: SupportedLanguage;
  translation_language: SupportedLanguage;
  created_at: string;
  sync_id: string | null;
  updated_at: string;
}

export interface SrsCard {
  id: number;
  word_id: number;
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  next_review: string;
  last_reviewed: string | null;
  status: string;
  easy_ever: number;
  learned_at: string | null;
}

export interface DueCard extends Word {
  card_id: number;
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  next_review: string;
  status: string;
  example_sentence: string | null;
}

export interface WordNeedingLearningContent extends Word {
  example_count: number;
}

export interface ExerciseWord extends Word {
  example_sentence: string | null;
}

export interface WordWithProgress extends Word {
  status: string;
  next_review: string;
  easy_ever: number;
  learned_at: string | null;
  fill_blank_completions: number;
  unscramble_completions: number;
  listening_completions: number;
  mastery_status: 'in_progress' | 'learned';
}

export interface Deck {
  id: number;
  sync_id: string;
  name: string;
  learning_language: SupportedLanguage;
  translation_language: SupportedLanguage;
  created_at: string;
  updated_at: string;
  word_count: number;
}

export interface LearningAvailability {
  total_words: number;
  due_cards: number;
  next_review: string | null;
}

export interface LearnedWordTimelineEntry {
  learned_at: string;
}

export interface AchievementSnapshot {
  timeline: LearnedWordTimelineEntry[];
  unlocks: AchievementUnlocks;
}

export interface CachedDiscoveryContent {
  definition: string;
  translation: string;
  part_of_speech: string;
  sentences: string[];
}

export async function addWord(
  word: string,
  definition?: string,
  translation?: string,
  partOfSpeech?: string,
  languagePair?: LanguagePair,
): Promise<number> {
  const db = await getDb();
  const pair = languagePair ?? await getLanguagePair();
  const now = new Date().toISOString();
  const result = await db.execute(
    `INSERT INTO words
     (word, definition, translation, part_of_speech, learning_language, translation_language,
      sync_id, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      word,
      definition ?? null,
      translation ?? null,
      partOfSpeech ?? null,
      pair.learningLanguage,
      pair.translationLanguage,
      crypto.randomUUID(),
      now,
    ],
  );
  const wordId = result.lastInsertId as number;

  // Create SRS card
  await db.execute(
    'INSERT INTO srs_cards (word_id, next_review) VALUES (?, ?)',
    [wordId, now]
  );

  notifyLocalDataChanged();

  return wordId;
}

export async function getAllWords(languagePair?: LanguagePair): Promise<Word[]> {
  const db = await getDb();
  const pair = languagePair ?? await getLanguagePair();
  return await db.select<Word[]>(
    `SELECT * FROM words
     WHERE learning_language = ? AND translation_language = ?
     ORDER BY created_at DESC`,
    [pair.learningLanguage, pair.translationLanguage],
  );
}

export async function getExerciseWords(languagePair?: LanguagePair): Promise<ExerciseWord[]> {
  const db = await getDb();
  const pair = languagePair ?? await getLanguagePair();
  return await db.select<ExerciseWord[]>(
    `SELECT w.*,
       (SELECT sentence FROM generated_content
        WHERE word_id = w.id ORDER BY generated_at DESC LIMIT 1) AS example_sentence
     FROM words w
     WHERE w.learning_language = ? AND w.translation_language = ?
     ORDER BY datetime(w.created_at) DESC, w.id DESC`,
    [pair.learningLanguage, pair.translationLanguage],
  );
}

export async function getWordsNeedingLearningContent(languagePair?: LanguagePair): Promise<WordNeedingLearningContent[]> {
  const db = await getDb();
  const pair = languagePair ?? await getLanguagePair();
  return await db.select<WordNeedingLearningContent[]>(
    `SELECT w.*, COUNT(gc.id) AS example_count
     FROM words w
     LEFT JOIN generated_content gc ON gc.word_id = w.id
     WHERE w.learning_language = ? AND w.translation_language = ?
     GROUP BY w.id
     HAVING COUNT(gc.id) < 3
        OR w.definition IS NULL OR trim(w.definition) = ''
        OR w.translation IS NULL OR trim(w.translation) = ''
        OR w.part_of_speech IS NULL OR trim(w.part_of_speech) = ''
     ORDER BY w.id ASC`,
    [pair.learningLanguage, pair.translationLanguage],
  );
}

export async function getWordsWithSrs(languagePair?: LanguagePair): Promise<WordWithProgress[]> {
  const db = await getDb();
  const pair = languagePair ?? await getLanguagePair();
  return await db.select<WordWithProgress[]>(
    `SELECT w.*, sc.status, sc.next_review,
       COALESCE(sc.easy_ever, 0) AS easy_ever,
       sc.learned_at,
       (SELECT COUNT(*) FROM quiz_results qr
        WHERE qr.word_id = w.id AND qr.question_type = 'fill_blank' AND qr.correct = 1)
         AS fill_blank_completions,
       (SELECT COUNT(*) FROM quiz_results qr
        WHERE qr.word_id = w.id AND qr.question_type = 'unscramble' AND qr.correct = 1)
         AS unscramble_completions,
       (SELECT COUNT(*) FROM quiz_results qr
        WHERE qr.word_id = w.id AND qr.question_type = 'listening' AND qr.correct = 1)
         AS listening_completions,
       CASE WHEN sc.learned_at IS NOT NULL THEN 'learned' ELSE 'in_progress' END
         AS mastery_status
     FROM words w LEFT JOIN srs_cards sc ON w.id = sc.word_id
     WHERE w.learning_language = ? AND w.translation_language = ?
     ORDER BY w.created_at DESC`,
    [pair.learningLanguage, pair.translationLanguage],
  );
}

async function readLearnedWordTimeline(database: Database): Promise<LearnedWordTimelineEntry[]> {
  return await database.select<LearnedWordTimelineEntry[]>(
    `SELECT sc.learned_at
     FROM srs_cards sc
     JOIN words w ON w.id = sc.word_id
     WHERE sc.learned_at IS NOT NULL
     ORDER BY datetime(sc.learned_at) ASC, w.id ASC`,
  );
}

async function readAchievementUnlocks(database: Database): Promise<AchievementUnlocks> {
  const rows = await database.select<Array<{ value: string }>>(
    'SELECT value FROM settings WHERE key = ?',
    [ACHIEVEMENT_UNLOCKS_SETTING],
  );
  return parseAchievementUnlocks(rows[0]?.value);
}

async function ensureAchievementUnlocks(
  database: Database,
  timeline: LearnedWordTimelineEntry[],
): Promise<{ unlocks: AchievementUnlocks; changed: boolean; newlyUnlocked: Set<number> }> {
  const existing = await readAchievementUnlocks(database);
  const unlocks = { ...existing };
  const newlyUnlocked = new Set<number>();
  for (const achievement of ACHIEVEMENTS) {
    const key = String(achievement.milestone);
    const unlockedAt = timeline[achievement.milestone - 1]?.learned_at;
    if (!unlocks[key] && unlockedAt) {
      unlocks[key] = unlockedAt;
      newlyUnlocked.add(achievement.milestone);
    }
  }
  const serialized = serializeAchievementUnlocks(unlocks);
  const changed = serialized !== serializeAchievementUnlocks(existing);
  if (changed) {
    await database.execute(
      'INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
      [ACHIEVEMENT_UNLOCKS_SETTING, serialized, new Date().toISOString()],
    );
  }
  return { unlocks, changed, newlyUnlocked };
}

export async function getAchievementSnapshot(): Promise<AchievementSnapshot> {
  const db = await getDb();
  const timeline = await readLearnedWordTimeline(db);
  const { unlocks, changed } = await ensureAchievementUnlocks(db, timeline);
  if (changed) notifyLocalDataChanged();
  return { timeline, unlocks };
}

export async function deleteWord(wordId: number): Promise<void> {
  const db = await getDb();
  const rows = await db.select<Array<Pick<Word,
    'sync_id' | 'learning_language' | 'translation_language' | 'word'
  >>>(
    `SELECT sync_id, learning_language, translation_language, word
     FROM words WHERE id = ?`,
    [wordId],
  );
  const word = rows[0];
  if (word?.sync_id) {
    await db.execute(
      `INSERT OR REPLACE INTO sync_tombstones
       (sync_id, entity_type, learning_language, translation_language, normalized_word, deleted_at)
       VALUES (?, 'vocab_item', ?, ?, ?, ?)`,
      [
        word.sync_id,
        word.learning_language,
        word.translation_language,
        word.word,
        new Date().toISOString(),
      ],
    );
  }
  const affectedDecks = await db.select<Array<{ deck_id: number }>>(
    'SELECT deck_id FROM deck_words WHERE word_id = ?',
    [wordId],
  );
  await db.execute('DELETE FROM deck_words WHERE word_id = ?', [wordId]);
  const deckUpdatedAt = new Date().toISOString();
  for (const deck of affectedDecks) {
    await db.execute('UPDATE decks SET updated_at = ? WHERE id = ?', [deckUpdatedAt, deck.deck_id]);
  }
  await db.execute('DELETE FROM generated_content WHERE word_id = ?', [wordId]);
  await db.execute('DELETE FROM srs_cards WHERE word_id = ?', [wordId]);
  await db.execute('DELETE FROM words WHERE id = ?', [wordId]);
  notifyLocalDataChanged();
}

// ── Deck Operations ──

function validateDeckName(name: string): string {
  const normalized = name.normalize('NFKC').trim().replace(/\s+/g, ' ');
  if (!normalized) throw new Error('Enter a deck name.');
  if (normalized.length > 60) throw new Error('Deck names can contain at most 60 characters.');
  return normalized;
}

async function validateDeckWordIds(
  db: Database,
  wordIds: number[],
  pair: LanguagePair,
): Promise<number[]> {
  const uniqueIds = [...new Set(wordIds.filter((id) => Number.isInteger(id) && id > 0))];
  if (uniqueIds.length === 0) return [];
  const placeholders = uniqueIds.map(() => '?').join(', ');
  const rows = await db.select<Array<{ id: number }>>(
    `SELECT id FROM words
     WHERE id IN (${placeholders}) AND learning_language = ? AND translation_language = ?`,
    [...uniqueIds, pair.learningLanguage, pair.translationLanguage],
  );
  if (rows.length !== uniqueIds.length) {
    throw new Error('A deck can only contain words from its language pair.');
  }
  return uniqueIds;
}

export async function getDecks(languagePair?: LanguagePair): Promise<Deck[]> {
  const db = await getDb();
  const pair = languagePair ?? await getLanguagePair();
  return await db.select<Deck[]>(
    `SELECT d.*, COUNT(dw.word_id) AS word_count
     FROM decks d
     LEFT JOIN deck_words dw ON dw.deck_id = d.id
     WHERE d.learning_language = ? AND d.translation_language = ?
     GROUP BY d.id
     ORDER BY datetime(d.updated_at) DESC, lower(d.name) ASC`,
    [pair.learningLanguage, pair.translationLanguage],
  );
}

export async function getDeckWordIds(deckId: number): Promise<number[]> {
  const db = await getDb();
  const rows = await db.select<Array<{ word_id: number }>>(
    `SELECT dw.word_id
     FROM deck_words dw
     JOIN words w ON w.id = dw.word_id
     WHERE dw.deck_id = ?
     ORDER BY datetime(w.created_at) DESC, w.id DESC`,
    [deckId],
  );
  return rows.map((row) => row.word_id);
}

export async function getDeckWords(deckId: number): Promise<ExerciseWord[]> {
  const db = await getDb();
  return await db.select<ExerciseWord[]>(
    `SELECT w.*,
       (SELECT sentence FROM generated_content
        WHERE word_id = w.id ORDER BY generated_at DESC LIMIT 1) AS example_sentence
     FROM deck_words dw
     JOIN words w ON w.id = dw.word_id
     WHERE dw.deck_id = ?
     ORDER BY datetime(w.created_at) DESC, w.id DESC`,
    [deckId],
  );
}

export async function createDeck(
  name: string,
  wordIds: number[],
  languagePair?: LanguagePair,
): Promise<number> {
  const db = await getDb();
  const pair = languagePair ?? await getLanguagePair();
  const normalizedName = validateDeckName(name);
  const validWordIds = await validateDeckWordIds(db, wordIds, pair);
  if (validWordIds.length < 2) throw new Error('Select at least two words to create a deck.');
  const now = new Date().toISOString();
  let result;
  try {
    result = await db.execute(
      `INSERT INTO decks
       (sync_id, name, learning_language, translation_language, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), normalizedName, pair.learningLanguage, pair.translationLanguage, now, now],
    );
  } catch (error) {
    if (String(error).toLocaleLowerCase().includes('unique')) {
      throw new Error('A deck with this name already exists for the current language pair.');
    }
    throw error;
  }
  const deckId = result.lastInsertId as number;
  for (const wordId of validWordIds) {
    await db.execute(
      'INSERT INTO deck_words (deck_id, word_id, added_at) VALUES (?, ?, ?)',
      [deckId, wordId, now],
    );
  }
  notifyLocalDataChanged();
  return deckId;
}

export async function renameDeck(deckId: number, name: string): Promise<void> {
  const db = await getDb();
  const normalizedName = validateDeckName(name);
  try {
    const result = await db.execute(
      'UPDATE decks SET name = ?, updated_at = ? WHERE id = ?',
      [normalizedName, new Date().toISOString(), deckId],
    );
    if (result.rowsAffected === 0) throw new Error('Deck not found.');
  } catch (error) {
    if (String(error).toLocaleLowerCase().includes('unique')) {
      throw new Error('A deck with this name already exists for the current language pair.');
    }
    throw error;
  }
  notifyLocalDataChanged();
}

export async function replaceDeckWords(deckId: number, wordIds: number[]): Promise<void> {
  const db = await getDb();
  const rows = await db.select<Array<{
    learning_language: SupportedLanguage;
    translation_language: SupportedLanguage;
  }>>(
    'SELECT learning_language, translation_language FROM decks WHERE id = ?',
    [deckId],
  );
  const deck = rows[0];
  if (!deck) throw new Error('Deck not found.');
  const validWordIds = await validateDeckWordIds(db, wordIds, {
    learningLanguage: deck.learning_language,
    translationLanguage: deck.translation_language,
  });
  const now = new Date().toISOString();
  await db.execute('DELETE FROM deck_words WHERE deck_id = ?', [deckId]);
  for (const wordId of validWordIds) {
    await db.execute(
      'INSERT INTO deck_words (deck_id, word_id, added_at) VALUES (?, ?, ?)',
      [deckId, wordId, now],
    );
  }
  await db.execute('UPDATE decks SET updated_at = ? WHERE id = ?', [now, deckId]);
  notifyLocalDataChanged();
}

export async function deleteDeck(deckId: number): Promise<void> {
  const db = await getDb();
  const rows = await db.select<Array<Pick<Deck,
    'sync_id' | 'learning_language' | 'translation_language' | 'name'
  >>>(
    'SELECT sync_id, learning_language, translation_language, name FROM decks WHERE id = ?',
    [deckId],
  );
  const deck = rows[0];
  if (!deck) return;
  const deletedAt = new Date().toISOString();
  await db.execute(
    `INSERT OR REPLACE INTO sync_tombstones
     (sync_id, entity_type, learning_language, translation_language, normalized_word, deleted_at)
     VALUES (?, 'deck', ?, ?, ?, ?)`,
    [deck.sync_id, deck.learning_language, deck.translation_language, deck.name, deletedAt],
  );
  await db.execute('DELETE FROM deck_words WHERE deck_id = ?', [deckId]);
  await db.execute('DELETE FROM decks WHERE id = ?', [deckId]);
  notifyLocalDataChanged();
}

export async function updateWord(wordId: number, definition: string, translation: string, partOfSpeech: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE words
     SET definition = ?, translation = ?, part_of_speech = ?, updated_at = ?
     WHERE id = ?`,
    [definition, translation, partOfSpeech, new Date().toISOString(), wordId],
  );
  notifyLocalDataChanged();
}

export async function updateWordMeanings(
  wordId: number,
  definition: string,
  translation: string,
): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE words
     SET definition = ?, translation = ?, updated_at = ?
     WHERE id = ?`,
    [definition.trim(), translation.trim(), new Date().toISOString(), wordId],
  );
  notifyLocalDataChanged();
}

export async function fillMissingWordLearningContent(
  wordId: number,
  definition: string,
  translation: string,
  partOfSpeech: string,
): Promise<void> {
  const db = await getDb();
  await db.execute(
    `UPDATE words
     SET definition = CASE
           WHEN definition IS NULL OR trim(definition) = '' THEN ? ELSE definition END,
         translation = CASE
           WHEN translation IS NULL OR trim(translation) = '' THEN ? ELSE translation END,
         part_of_speech = CASE
           WHEN part_of_speech IS NULL OR trim(part_of_speech) = '' THEN ? ELSE part_of_speech END,
         updated_at = ?
     WHERE id = ?`,
    [definition, translation, partOfSpeech, new Date().toISOString(), wordId],
  );
  notifyLocalDataChanged();
}

// ── SRS Operations ──

export async function getDueCards(languagePair?: LanguagePair): Promise<DueCard[]> {
  const db = await getDb();
  const pair = languagePair ?? await getLanguagePair();
  const now = new Date().toISOString();
  return await db.select<DueCard[]>(
    `SELECT w.*, sc.id as card_id, sc.ease_factor, sc.interval_days,
     sc.repetitions, sc.next_review, sc.status,
     (SELECT sentence FROM generated_content WHERE word_id = w.id ORDER BY generated_at DESC LIMIT 1) as example_sentence
     FROM srs_cards sc
     JOIN words w ON sc.word_id = w.id
     WHERE sc.next_review <= ?
       AND w.learning_language = ? AND w.translation_language = ?
     ORDER BY sc.status = 'new' DESC, sc.next_review ASC`,
    [now, pair.learningLanguage, pair.translationLanguage],
  );
}

export async function getLearningAvailability(languagePair?: LanguagePair): Promise<LearningAvailability> {
  const db = await getDb();
  const pair = languagePair ?? await getLanguagePair();
  const now = new Date().toISOString();
  const [availability] = await db.select<LearningAvailability[]>(
    `SELECT
       (SELECT COUNT(*) FROM words
        WHERE learning_language = ? AND translation_language = ?) AS total_words,
       (SELECT COUNT(*) FROM srs_cards sc JOIN words w ON w.id = sc.word_id
        WHERE sc.next_review <= ? AND w.learning_language = ? AND w.translation_language = ?) AS due_cards,
       (SELECT MIN(sc.next_review) FROM srs_cards sc JOIN words w ON w.id = sc.word_id
        WHERE sc.next_review > ? AND w.learning_language = ? AND w.translation_language = ?) AS next_review`,
    [
      pair.learningLanguage,
      pair.translationLanguage,
      now,
      pair.learningLanguage,
      pair.translationLanguage,
      now,
      pair.learningLanguage,
      pair.translationLanguage,
    ],
  );

  return availability ?? { total_words: 0, due_cards: 0, next_review: null };
}

async function refreshWordMastery(
  database: Database,
  wordId: number,
  learnedAt: string = new Date().toISOString(),
): Promise<boolean> {
  const rows = await database.select<Array<{
    easy_ever: number;
    learned_at: string | null;
    fill_blank_completions: number;
    unscramble_completions: number;
    listening_completions: number;
  }>>(
    `SELECT COALESCE(sc.easy_ever, 0) AS easy_ever, sc.learned_at,
       (SELECT COUNT(*) FROM quiz_results qr
        WHERE qr.word_id = sc.word_id AND qr.question_type = 'fill_blank' AND qr.correct = 1)
         AS fill_blank_completions,
       (SELECT COUNT(*) FROM quiz_results qr
        WHERE qr.word_id = sc.word_id AND qr.question_type = 'unscramble' AND qr.correct = 1)
         AS unscramble_completions,
       (SELECT COUNT(*) FROM quiz_results qr
        WHERE qr.word_id = sc.word_id AND qr.question_type = 'listening' AND qr.correct = 1)
         AS listening_completions
     FROM srs_cards sc WHERE sc.word_id = ? LIMIT 1`,
    [wordId],
  );
  const progress = rows[0];
  if (!progress || progress.learned_at || !isWordLearned({
    easyEver: Boolean(progress.easy_ever),
    fillBlankCompletions: Number(progress.fill_blank_completions),
    unscrambleCompletions: Number(progress.unscramble_completions),
    listeningCompletions: Number(progress.listening_completions),
  })) {
    return false;
  }

  await database.execute(
    'UPDATE srs_cards SET learned_at = ? WHERE word_id = ? AND learned_at IS NULL',
    [learnedAt, wordId],
  );
  await database.execute('UPDATE words SET updated_at = ? WHERE id = ?', [learnedAt, wordId]);

  const timeline = await readLearnedWordTimeline(database);
  const { newlyUnlocked } = await ensureAchievementUnlocks(database, timeline);
  const achievement = achievementUnlockedAtCount(timeline.length);
  if (achievement && newlyUnlocked.has(achievement.milestone) && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ACHIEVEMENT_UNLOCKED_EVENT, {
      detail: achievement,
    }));
  }
  return true;
}

export async function refreshAllWordMastery(database?: Database): Promise<number> {
  const activeDb = database ?? await getDb();
  const words = await activeDb.select<Array<{ id: number }>>('SELECT id FROM words');
  let learned = 0;
  for (const word of words) {
    if (await refreshWordMastery(activeDb, word.id)) learned += 1;
  }
  return learned;
}

export async function reviewCard(
  cardId: number,
  easeFactor: number,
  intervalDays: number,
  repetitions: number,
  nextReview: string,
  status: string,
  rating: ReviewRating,
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(
    `UPDATE srs_cards SET ease_factor = ?, interval_days = ?, repetitions = ?,
     next_review = ?, last_reviewed = ?, status = ?,
     easy_ever = CASE WHEN ? = 'easy' THEN 1 ELSE easy_ever END
     WHERE id = ?`,
    [easeFactor, intervalDays, repetitions, nextReview, now, status, rating, cardId]
  );
  const cards = await db.select<Array<{ word_id: number }>>(
    'SELECT word_id FROM srs_cards WHERE id = ?',
    [cardId],
  );
  const wordId = cards[0]?.word_id;
  if (wordId) {
    await refreshWordMastery(db, wordId, now);
    await db.execute('UPDATE words SET updated_at = ? WHERE id = ?', [now, wordId]);
  }
  notifyLocalDataChanged();
}

// ── Generated Content ──

export async function saveGeneratedSentence(wordId: number, sentence: string): Promise<void> {
  const normalizedSentence = sentence.trim();
  if (!normalizedSentence) return;

  const db = await getDb();
  await db.execute(
    `INSERT INTO generated_content (word_id, sentence)
     SELECT ?, ?
     WHERE NOT EXISTS (
       SELECT 1 FROM generated_content WHERE word_id = ? AND sentence = ?
     )`,
    [wordId, normalizedSentence, wordId, normalizedSentence],
  );
  const now = new Date().toISOString();
  await db.execute('UPDATE words SET updated_at = ? WHERE id = ?', [now, wordId]);
  notifyLocalDataChanged();
}

export async function saveGeneratedSentences(wordId: number, sentences: string[]): Promise<void> {
  for (const sentence of sentences) {
    await saveGeneratedSentence(wordId, sentence);
  }
}

export async function getGeneratedSentences(wordId: number): Promise<{ sentence: string }[]> {
  const db = await getDb();
  return await db.select(
    'SELECT sentence FROM generated_content WHERE word_id = ? ORDER BY generated_at DESC',
    [wordId]
  );
}

// ── Discovery Content Cache ──

export async function getCachedDiscoveryContent(
  word: string,
  languagePair?: LanguagePair,
): Promise<CachedDiscoveryContent | null> {
  const db = await getDb();
  const pair = languagePair ?? await getLanguagePair();
  const rows = await db.select<Array<{
    definition: string;
    translation: string;
    part_of_speech: string;
    sentences_json: string;
  }>>(
    `SELECT definition, translation, part_of_speech, sentences_json
     FROM discovery_cache
     WHERE word = ? AND learning_language = ? AND translation_language = ?
       AND content_version = 2`,
    [word, pair.learningLanguage, pair.translationLanguage],
  );
  const row = rows[0];
  if (!row) return null;

  try {
    const sentences: unknown = JSON.parse(row.sentences_json);
    if (!Array.isArray(sentences) || !sentences.every((item) => typeof item === 'string')) {
      return null;
    }
    return {
      definition: row.definition,
      translation: row.translation,
      part_of_speech: row.part_of_speech,
      sentences,
    };
  } catch {
    return null;
  }
}

export async function saveCachedDiscoveryContent(
  word: string,
  content: CachedDiscoveryContent,
  languagePair?: LanguagePair,
): Promise<void> {
  const db = await getDb();
  const pair = languagePair ?? await getLanguagePair();
  await db.execute(
    `INSERT OR REPLACE INTO discovery_cache
     (word, learning_language, translation_language, definition, translation,
      part_of_speech, sentences_json, generated_at, content_version)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 2)`,
    [
      word,
      pair.learningLanguage,
      pair.translationLanguage,
      content.definition,
      content.translation,
      content.part_of_speech,
      JSON.stringify(content.sentences),
      new Date().toISOString(),
    ],
  );
}

// ── Quiz ──

export type QuizQuestionType = 'fill_blank' | 'unscramble' | 'listening';

export async function saveQuizResult(
  sessionId: string,
  wordId: number,
  correct: boolean,
  questionType: QuizQuestionType = 'fill_blank',
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(
    `INSERT INTO quiz_results
     (session_id, word_id, question_type, correct, sync_id, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [sessionId, wordId, questionType, correct, crypto.randomUUID(), now]
  );
  if (correct) await refreshWordMastery(db, wordId, now);
  notifyLocalDataChanged();
}

// ── Settings ──

export async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  const rows = await db.select<{ value: string }[]>('SELECT value FROM settings WHERE key = ?', [key]);
  return rows.length > 0 ? rows[0].value : null;
}

export async function updateSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    'INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)',
    [key, value, new Date().toISOString()],
  );
  notifyLocalDataChanged();
}

export async function getLanguagePair(): Promise<LanguagePair> {
  const db = await getDb();
  const rows = await db.select<{ key: string; value: string }[]>(
    "SELECT key, value FROM settings WHERE key IN ('learning_language', 'translation_language')",
  );
  const learningLanguage = rows.find((row) => row.key === 'learning_language')?.value;
  const translationLanguage = rows.find((row) => row.key === 'translation_language')?.value;
  if (
    isSupportedLanguage(learningLanguage)
    && isSupportedLanguage(translationLanguage)
    && learningLanguage !== translationLanguage
  ) {
    return { learningLanguage, translationLanguage };
  }
  return DEFAULT_LANGUAGE_PAIR;
}

export async function updateLanguagePair(pair: LanguagePair): Promise<void> {
  if (pair.learningLanguage === pair.translationLanguage) {
    throw new Error('Learning and translation languages must be different.');
  }
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(
    "INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('learning_language', ?, ?)",
    [pair.learningLanguage, now],
  );
  await db.execute(
    "INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('translation_language', ?, ?)",
    [pair.translationLanguage, now],
  );
  // Keep this legacy setting synchronized for compatibility with older installations.
  await db.execute(
    "INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('native_language', ?, ?)",
    [pair.translationLanguage, now],
  );
  notifyLocalDataChanged();
}

const CUSTOM_ENGLISH_WORDS_SETTING = 'custom_english_words';

export async function getCustomEnglishWords(): Promise<string[]> {
  const value = await getSetting(CUSTOM_ENGLISH_WORDS_SETTING);
  if (!value) return [];

  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((word): word is string => typeof word === 'string')
      : [];
  } catch {
    return [];
  }
}

export async function addCustomEnglishWord(word: string): Promise<void> {
  const words = await getCustomEnglishWords();
  if (words.includes(word)) return;

  await updateSetting(CUSTOM_ENGLISH_WORDS_SETTING, JSON.stringify([...words, word]));
}
