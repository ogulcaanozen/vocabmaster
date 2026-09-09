import { normalizeVocabularyTerm, type SupportedLanguage } from './languages.ts';

export interface ListeningSourceWord {
  id: number;
  word: string;
  definition: string | null;
  translation: string | null;
  part_of_speech: string | null;
}

export interface ListeningQuestion {
  type: 'listening';
  correctWord: string;
  wordId: number;
  definition: string | null;
  translation: string | null;
  partOfSpeech: string | null;
}

function containsLetter(value: string): boolean {
  return /\p{L}/u.test(value);
}

function shuffled<T>(values: T[], random: () => number): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

export function createListeningQuestions(
  words: ListeningSourceWord[],
  random: () => number = Math.random,
): ListeningQuestion[] {
  return shuffled(
    words
      .filter((word) => containsLetter(word.word))
      .map((word) => ({
        type: 'listening' as const,
        correctWord: word.word,
        wordId: word.id,
        definition: word.definition,
        translation: word.translation,
        partOfSpeech: word.part_of_speech,
      })),
    random,
  );
}

export function isListeningAnswerCorrect(
  answer: string,
  correctWord: string,
  language: SupportedLanguage,
): boolean {
  return normalizeVocabularyTerm(answer, language)
    === normalizeVocabularyTerm(correctWord, language);
}

export function correctListeningLetterPositions(
  answer: string,
  correctWord: string,
  language: SupportedLanguage,
): number[] {
  const answerCharacters = Array.from(answer.normalize('NFKC'));
  const correctCharacters = Array.from(correctWord.normalize('NFKC'));
  const locale = language === 'Turkish' ? 'tr-TR' : 'en-US';

  return correctCharacters.flatMap((character, index) => {
    if (!/\p{L}/u.test(character)) return [];
    const answerCharacter = answerCharacters[index];
    return answerCharacter?.toLocaleLowerCase(locale)
      === character.toLocaleLowerCase(locale)
      ? [index]
      : [];
  });
}
