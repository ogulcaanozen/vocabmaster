export interface SpellingSourceWord {
  id: number;
  word: string;
  definition: string | null;
  translation: string | null;
  part_of_speech: string | null;
}

export interface SpellingQuestion {
  type: 'unscramble';
  correctWord: string;
  wordId: number;
  definition: string | null;
  translation: string | null;
  partOfSpeech: string | null;
}

export interface SpellingLetter {
  id: string;
  letter: string;
  sourceIndex: number;
}

function isLetter(character: string): boolean {
  return /^\p{L}$/u.test(character);
}

function shuffled<T>(values: T[], random: () => number): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [result[index], result[target]] = [result[target], result[index]];
  }
  return result;
}

export function createSpellingQuestions(
  words: SpellingSourceWord[],
  random: () => number = Math.random,
): SpellingQuestion[] {
  return shuffled(
    words
      .filter((word) => Array.from(word.word).some(isLetter))
      .map((word) => ({
        type: 'unscramble' as const,
        correctWord: word.word,
        wordId: word.id,
        definition: word.definition,
        translation: word.translation,
        partOfSpeech: word.part_of_speech,
      })),
    random,
  );
}

export function createJumbledLetters(
  word: string,
  random: () => number = Math.random,
): SpellingLetter[] {
  const original = Array.from(word)
    .map((letter, sourceIndex) => ({
      id: sourceIndex + ':' + letter,
      letter,
      sourceIndex,
    }))
    .filter((item) => isLetter(item.letter));
  const result = shuffled(original, random);
  const hasDifferentLetters = new Set(original.map((item) => item.letter)).size > 1;
  const unchanged = result.every((item, index) => item.id === original[index]?.id);

  if (unchanged && hasDifferentLetters) {
    for (let shift = 1; shift < result.length; shift += 1) {
      const rotated = [...result.slice(shift), ...result.slice(0, shift)];
      if (rotated.some((item, index) => item.letter !== original[index]?.letter)) {
        return rotated;
      }
    }
  }
  return result;
}

export function spellingLetterCount(word: string): number {
  return Array.from(word).filter(isLetter).length;
}

export function applySpellingClue(
  letters: SpellingLetter[],
  placedLetters: Array<SpellingLetter | null>,
  targetIndex: number,
): Array<SpellingLetter | null> {
  const correctLetter = [...letters]
    .sort((first, second) => first.sourceIndex - second.sourceIndex)[targetIndex];
  if (!correctLetter || targetIndex < 0 || targetIndex >= placedLetters.length) {
    return [...placedLetters];
  }

  const next = placedLetters.map((letter) => (
    letter?.id === correctLetter.id ? null : letter
  ));
  next[targetIndex] = correctLetter;
  return next;
}

export function assembleSpellingAnswer(
  word: string,
  placedLetters: Array<SpellingLetter | null>,
): string {
  let letterIndex = 0;
  return Array.from(word).map((character) => {
    if (!isLetter(character)) return character;
    const placed = placedLetters[letterIndex];
    letterIndex += 1;
    return placed?.letter ?? '';
  }).join('');
}
