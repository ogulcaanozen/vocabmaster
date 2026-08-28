import Database from '@tauri-apps/plugin-sql';

let db: Database | null = null;

export async function getDb(): Promise<Database> {
  if (!db) {
    db = await Database.load('sqlite:vocabmaster.db');
    await runMigrations(db);
  }
  return db;
}

async function runMigrations(db: Database) {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS words (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      word TEXT NOT NULL UNIQUE,
      definition TEXT,
      translation TEXT,
      part_of_speech TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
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

  await db.execute(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);

  // Default settings (native_language is NOT set here — it's set during first-run setup)
  await db.execute(`INSERT OR IGNORE INTO settings (key, value) VALUES ('ollama_model', 'llama3.1:8b-instruct-q4_K_M')`);
  await db.execute(`INSERT OR IGNORE INTO settings (key, value) VALUES ('quiz_size', '30')`);

  // Fix: update old model name to match installed model
  await db.execute(`UPDATE settings SET value = 'llama3.1:8b-instruct-q4_K_M' WHERE key = 'ollama_model' AND value = 'llama3.1'`);
}

export async function isFirstRun(): Promise<boolean> {
  const lang = await getSetting('native_language');
  return lang === null;
}

// ── Word Operations ──

export interface Word {
  id: number;
  word: string;
  definition: string | null;
  translation: string | null;
  part_of_speech: string | null;
  created_at: string;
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

export interface LearningAvailability {
  total_words: number;
  due_cards: number;
  next_review: string | null;
}

export async function addWord(word: string, definition?: string, translation?: string, partOfSpeech?: string): Promise<number> {
  const db = await getDb();
  const result = await db.execute(
    'INSERT INTO words (word, definition, translation, part_of_speech) VALUES (?, ?, ?, ?)',
    [word, definition ?? null, translation ?? null, partOfSpeech ?? null]
  );
  const wordId = result.lastInsertId as number;

  // Create SRS card
  const now = new Date().toISOString();
  await db.execute(
    'INSERT INTO srs_cards (word_id, next_review) VALUES (?, ?)',
    [wordId, now]
  );

  return wordId;
}

export async function getAllWords(): Promise<Word[]> {
  const db = await getDb();
  return await db.select<Word[]>('SELECT * FROM words ORDER BY created_at DESC');
}

export async function getExerciseWords(): Promise<ExerciseWord[]> {
  const db = await getDb();
  return await db.select<ExerciseWord[]>(
    `SELECT w.*,
       (SELECT sentence FROM generated_content
        WHERE word_id = w.id ORDER BY generated_at DESC LIMIT 1) AS example_sentence
     FROM words w
     ORDER BY datetime(w.created_at) DESC, w.id DESC`,
  );
}

export async function getWordsNeedingLearningContent(): Promise<WordNeedingLearningContent[]> {
  const db = await getDb();
  return await db.select<WordNeedingLearningContent[]>(
    `SELECT w.*, COUNT(gc.id) AS example_count
     FROM words w
     LEFT JOIN generated_content gc ON gc.word_id = w.id
     GROUP BY w.id
     HAVING COUNT(gc.id) < 3
        OR w.definition IS NULL OR trim(w.definition) = ''
        OR w.translation IS NULL OR trim(w.translation) = ''
        OR w.part_of_speech IS NULL OR trim(w.part_of_speech) = ''
     ORDER BY w.id ASC`,
  );
}

export async function getWordsWithSrs(): Promise<(Word & { status: string; next_review: string })[]> {
  const db = await getDb();
  return await db.select(
    `SELECT w.*, sc.status, sc.next_review
     FROM words w LEFT JOIN srs_cards sc ON w.id = sc.word_id
     ORDER BY w.created_at DESC`
  );
}

export async function deleteWord(wordId: number): Promise<void> {
  const db = await getDb();
  await db.execute('DELETE FROM generated_content WHERE word_id = ?', [wordId]);
  await db.execute('DELETE FROM srs_cards WHERE word_id = ?', [wordId]);
  await db.execute('DELETE FROM words WHERE id = ?', [wordId]);
}

export async function updateWord(wordId: number, definition: string, translation: string, partOfSpeech: string): Promise<void> {
  const db = await getDb();
  await db.execute(
    'UPDATE words SET definition = ?, translation = ?, part_of_speech = ? WHERE id = ?',
    [definition, translation, partOfSpeech, wordId]
  );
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
           WHEN part_of_speech IS NULL OR trim(part_of_speech) = '' THEN ? ELSE part_of_speech END
     WHERE id = ?`,
    [definition, translation, partOfSpeech, wordId],
  );
}

// ── SRS Operations ──

export async function getDueCards(): Promise<DueCard[]> {
  const db = await getDb();
  const now = new Date().toISOString();
  return await db.select<DueCard[]>(
    `SELECT w.*, sc.id as card_id, sc.ease_factor, sc.interval_days,
     sc.repetitions, sc.next_review, sc.status,
     (SELECT sentence FROM generated_content WHERE word_id = w.id ORDER BY generated_at DESC LIMIT 1) as example_sentence
     FROM srs_cards sc
     JOIN words w ON sc.word_id = w.id
     WHERE sc.next_review <= ?
     ORDER BY sc.status = 'new' DESC, sc.next_review ASC`,
    [now]
  );
}

export async function getLearningAvailability(): Promise<LearningAvailability> {
  const db = await getDb();
  const now = new Date().toISOString();
  const [availability] = await db.select<LearningAvailability[]>(
    `SELECT
       (SELECT COUNT(*) FROM words) AS total_words,
       (SELECT COUNT(*) FROM srs_cards WHERE next_review <= ?) AS due_cards,
       (SELECT MIN(next_review) FROM srs_cards WHERE next_review > ?) AS next_review`,
    [now, now],
  );

  return availability ?? { total_words: 0, due_cards: 0, next_review: null };
}

export async function reviewCard(cardId: number, easeFactor: number, intervalDays: number, repetitions: number, nextReview: string, status: string): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();
  await db.execute(
    `UPDATE srs_cards SET ease_factor = ?, interval_days = ?, repetitions = ?,
     next_review = ?, last_reviewed = ?, status = ? WHERE id = ?`,
    [easeFactor, intervalDays, repetitions, nextReview, now, status, cardId]
  );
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

// ── Quiz ──

export async function saveQuizResult(sessionId: string, wordId: number, correct: boolean): Promise<void> {
  const db = await getDb();
  await db.execute(
    'INSERT INTO quiz_results (session_id, word_id, correct) VALUES (?, ?, ?)',
    [sessionId, wordId, correct]
  );
}

// ── Settings ──

export async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  const rows = await db.select<{ value: string }[]>('SELECT value FROM settings WHERE key = ?', [key]);
  return rows.length > 0 ? rows[0].value : null;
}

export async function updateSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.execute('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [key, value]);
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
