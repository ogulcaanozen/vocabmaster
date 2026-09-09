import {
  fillMissingWordLearningContent,
  getGeneratedSentences,
  getLanguagePair,
  getSetting,
  getWordsNeedingLearningContent,
  saveGeneratedSentences,
} from './database';
import {
  checkOllama,
  generateDefinition,
  generateDiscoveryContent,
  generateFillBlank,
  generateLearningContent,
  generateSentence,
  type LearningContent,
  type WordInfo,
} from './tauriCommands';
import type { DiscoveryEntry } from './discovery';
import { createFallbackFillBlank, validateFillBlankQuestion } from './fillBlankValidation';
import { languagePairKey, type LanguagePair, type SupportedLanguage } from './languages';
import { sentenceContainsVocabularyTerm } from './vocabularyTermMatching';

const DEFAULT_MODEL = 'llama3.1:8b-instruct-q4_K_M';
const GENERATION_ATTEMPTS = 3;
const DISCOVERY_SENTENCE_REPAIR_ATTEMPTS = 8;
const BACKFILL_HEALTH_ATTEMPTS = 10;

let generationQueue: Promise<void> = Promise.resolve();
const backfillPromises = new Map<string, Promise<BackfillSummary>>();

export interface BackfillSummary {
  updated: number;
  failed: number;
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}

function enqueueGeneration<T>(operation: () => Promise<T>): Promise<T> {
  const result = generationQueue.then(operation, operation);
  generationQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

async function withRetry<T>(operation: () => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= GENERATION_ATTEMPTS; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < GENERATION_ATTEMPTS) await delay(attempt * 300);
    }
  }
  throw lastError;
}

function cleanLearningContentFields(content: LearningContent): Omit<LearningContent, 'sentences'> {
  const cleaned = {
    definition: content.definition.trim(),
    translation: content.translation.trim(),
    part_of_speech: content.part_of_speech.trim(),
  };
  if (!cleaned.definition || !cleaned.translation || !cleaned.part_of_speech) {
    throw new Error('Ollama returned incomplete learning content.');
  }
  return cleaned;
}

function validExampleSentences(
  sentences: string[],
  word: string,
  learningLanguage: SupportedLanguage,
): string[] {
  return [...new Set(sentences.map((sentence) => sentence.trim()).filter(Boolean))]
    .filter((sentence) => sentenceContainsVocabularyTerm(sentence, word, learningLanguage));
}

function cleanLearningContent(
  content: LearningContent,
  word: string,
  learningLanguage: SupportedLanguage,
): LearningContent {
  const fields = cleanLearningContentFields(content);
  const sentences = validExampleSentences(content.sentences, word, learningLanguage);
  const cleaned = {
    ...fields,
    sentences: sentences.slice(0, 3),
  };
  if (cleaned.sentences.length !== 3) {
    throw new Error('Ollama did not return three distinct examples containing the vocabulary term.');
  }
  return cleaned;
}

function fallbackDiscoverySentences(word: string): string[] {
  return [
    `In this lesson, ${word} expresses the particular meaning described in the definition above.`,
    `The teacher wrote ${word} on the board and explained its meaning to the class.`,
    `A learner practiced ${word} several times before using it confidently in conversation.`,
  ];
}

function cleanWordInfo(content: WordInfo): WordInfo {
  const cleaned = {
    definition: content.definition.trim(),
    translation: content.translation.trim(),
    part_of_speech: content.part_of_speech.trim(),
  };
  if (!cleaned.definition || !cleaned.translation) {
    throw new Error('Ollama returned an incomplete meaning.');
  }
  return cleaned;
}

export async function generateLearningContentWithRetry(
  model: string,
  word: string,
  languagePair: LanguagePair,
): Promise<LearningContent> {
  return await enqueueGeneration(() =>
    withRetry(async () => cleanLearningContent(
      await generateLearningContent(
        model,
        word,
        languagePair.learningLanguage,
        languagePair.translationLanguage,
      ),
      word,
      languagePair.learningLanguage,
    )),
  );
}

export async function generateDiscoveryContentWithRetry(
  model: string,
  entry: DiscoveryEntry,
  languagePair: LanguagePair,
): Promise<LearningContent> {
  return await enqueueGeneration(async () => {
    const generated = await withRetry(() => generateDiscoveryContent(
        model,
        entry.word,
        languagePair.learningLanguage,
        languagePair.translationLanguage,
        entry.level,
        entry.partsOfSpeech,
        entry.translationCandidates,
      ));
    const fields = cleanLearningContentFields(generated);
    const sentences = validExampleSentences(
      generated.sentences,
      entry.word,
      languagePair.learningLanguage,
    ).slice(0, 3);

    // A valid definition and dictionary translation should not be discarded just
    // because the model inflected the word, omitted it, or repeated an example.
    // Repair only the missing examples with the stricter one-sentence prompt.
    for (
      let attempt = 0;
      sentences.length < 3 && attempt < DISCOVERY_SENTENCE_REPAIR_ATTEMPTS;
      attempt += 1
    ) {
      try {
        const candidate = (await generateSentence(
          model,
          entry.word,
          languagePair.learningLanguage,
        )).trim();
        if (
          candidate
          && !sentences.includes(candidate)
          && sentenceContainsVocabularyTerm(
            candidate,
            entry.word,
            languagePair.learningLanguage,
          )
        ) {
          sentences.push(candidate);
        }
      } catch {
        // Keep attempting repairs; deterministic local fallbacks below guarantee
        // that one malformed batch never leaves Discover with an empty page.
      }
    }

    for (const fallback of fallbackDiscoverySentences(entry.word)) {
      if (sentences.length >= 3) break;
      if (!sentences.includes(fallback)) sentences.push(fallback);
    }

    return { ...fields, sentences: sentences.slice(0, 3) };
  });
}

export async function generateDefinitionWithRetry(
  model: string,
  word: string,
  languagePair: LanguagePair,
): Promise<WordInfo> {
  return await enqueueGeneration(() =>
    withRetry(async () => cleanWordInfo(
      await generateDefinition(
        model,
        word,
        languagePair.learningLanguage,
        languagePair.translationLanguage,
      ),
    )),
  );
}

export async function generateValidatedFillBlankWithRetry(
  model: string,
  word: string,
  learningLanguage: SupportedLanguage,
  fallbackSentence?: string | null,
): Promise<string> {
  return await enqueueGeneration(async () => {
    try {
      return await withRetry(async () => {
        const validated = validateFillBlankQuestion(
          await generateFillBlank(model, word, learningLanguage),
          word,
        );
        if (!validated) throw new Error('Ollama returned a malformed fill-in-the-blank question.');
        return validated;
      });
    } catch (error) {
      const fallback = createFallbackFillBlank(fallbackSentence, word);
      if (fallback) return fallback;
      throw error;
    }
  });
}

export async function generateExampleSentencesWithRetry(
  model: string,
  word: string,
  count: number,
  excludedSentences: string[] = [],
  learningLanguage: SupportedLanguage = 'English',
): Promise<string[]> {
  if (count <= 0) return [];

  return await enqueueGeneration(async () => {
    const sentences: string[] = [];
    const excluded = new Set(excludedSentences.map((sentence) => sentence.trim()).filter(Boolean));
    while (sentences.length < count) {
      const sentence = await withRetry(async () => {
        const generated = (await generateSentence(model, word, learningLanguage)).trim();
        if (
          !generated
          || excluded.has(generated)
          || sentences.includes(generated)
          || !sentenceContainsVocabularyTerm(generated, word, learningLanguage)
        ) {
          throw new Error('Ollama returned an invalid, duplicate, or unrelated example sentence.');
        }
        return generated;
      });
      sentences.push(sentence);
    }
    return sentences;
  });
}

async function waitForOllama(): Promise<boolean> {
  for (let attempt = 0; attempt < BACKFILL_HEALTH_ATTEMPTS; attempt += 1) {
    try {
      if (await checkOllama()) return true;
    } catch {
      // Ollama may still be starting with the desktop app.
    }
    if (attempt + 1 < BACKFILL_HEALTH_ATTEMPTS) await delay(1_000);
  }
  return false;
}

async function runBackfill(languagePair: LanguagePair): Promise<BackfillSummary> {
  const modelSetting = await getSetting('ollama_model');
  if (!(await waitForOllama())) return { updated: 0, failed: 0 };

  const words = await getWordsNeedingLearningContent(languagePair);
  let updated = 0;
  let failed = 0;
  for (const word of words) {
    try {
      const content = await generateLearningContentWithRetry(
        modelSetting ?? DEFAULT_MODEL,
        word.word,
        {
          learningLanguage: word.learning_language,
          translationLanguage: word.translation_language,
        },
      );
      await fillMissingWordLearningContent(
        word.id,
        content.definition,
        content.translation,
        content.part_of_speech,
      );
      const missingExamples = Math.max(0, 3 - word.example_count);
      const existingExamples = (await getGeneratedSentences(word.id)).map(
        (item) => item.sentence.trim(),
      );
      let newExamples = content.sentences
        .filter((sentence) => !existingExamples.includes(sentence))
        .slice(0, missingExamples);
      if (newExamples.length < missingExamples) {
        newExamples = [
          ...newExamples,
          ...(await generateExampleSentencesWithRetry(
            modelSetting ?? DEFAULT_MODEL,
            word.word,
            missingExamples - newExamples.length,
            [...existingExamples, ...newExamples],
            word.learning_language,
          )),
        ];
      }
      await saveGeneratedSentences(word.id, newExamples);
      updated += 1;
    } catch {
      failed += 1;
    }
  }
  return { updated, failed };
}

export async function backfillMissingLearningContent(): Promise<BackfillSummary> {
  const languagePair = await getLanguagePair();
  const key = languagePairKey(languagePair);
  const existing = backfillPromises.get(key);
  if (existing) return await existing;

  const promise = runBackfill(languagePair).finally(() => {
    backfillPromises.delete(key);
  });
  backfillPromises.set(key, promise);
  return await promise;
}
