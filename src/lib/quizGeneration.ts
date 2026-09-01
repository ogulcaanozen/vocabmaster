import { generateValidatedFillBlankWithRetry } from './learningContent';

export interface QuizSourceWord {
  id: number;
  word: string;
  example_sentence: string | null;
  learning_language: 'English' | 'Turkish';
}

export interface QuizQuestion {
  type: 'fill_blank';
  sentence: string;
  correctWord: string;
  options: string[];
  wordId: number;
}

export async function generateQuizQuestions(
  model: string,
  words: QuizSourceWord[],
  requestedQuestionCount: number,
  onProgress?: (completed: number, total: number) => void,
): Promise<QuizQuestion[]> {
  if (words.length < 2) return [];

  const total = Math.min(requestedQuestionCount, words.length * 3);
  const allWords = words.map((word) => word.word);
  const questions: QuizQuestion[] = [];
  for (let index = 0; index < total; index += 1) {
    const source = words[index % words.length];
    if (!source) continue;
    try {
      const sentence = await generateValidatedFillBlankWithRetry(
        model,
        source.word,
        source.learning_language,
        source.example_sentence,
      );
      const distractors = allWords
        .filter((word) => word !== source.word)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3);
      questions.push({
        type: 'fill_blank',
        sentence,
        correctWord: source.word,
        options: [...distractors, source.word].sort(() => Math.random() - 0.5),
        wordId: source.id,
      });
    } catch {
      // Invalid questions are retried by the validator and omitted only if no valid fallback exists.
    } finally {
      onProgress?.(index + 1, total);
    }
  }
  return questions;
}
