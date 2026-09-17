export const MASTERY_EXERCISE_TYPES = [
  'fill_blank',
  'unscramble',
  'listening',
] as const;

export type MasteryExerciseType = typeof MASTERY_EXERCISE_TYPES[number];

export interface WordMasteryCounts {
  fillBlankCompletions: number;
  unscrambleCompletions: number;
  listeningCompletions: number;
  easyEver: boolean;
}

export function isWordLearned(progress: WordMasteryCounts): boolean {
  return progress.easyEver
    && progress.fillBlankCompletions > 0
    && progress.unscrambleCompletions > 0
    && progress.listeningCompletions > 0;
}
