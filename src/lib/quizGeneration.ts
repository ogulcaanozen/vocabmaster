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
  onProgress?: (completed: number, total: number) => void,
): Promise<QuizQuestion[]> {
  if (words.length < 2) return [];

  const total = words.length;
  const allWords = words.map((word) => word.word);
  const questions: QuizQuestion[] = [];
  for (let index = 0; index < words.length; index += 1) {
    const source = words[index];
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
    } catch (error) {
      throw new Error(
        `A valid fill-in-the-blank question could not be created for “${source.word}”. ${String(error)}`,
      );
    } finally {
      onProgress?.(index + 1, total);
    }
  }
  return questions;
}
