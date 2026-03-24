export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export interface SrsUpdate {
  easeFactor: number;
  intervalDays: number;
  repetitions: number;
  nextReview: string;
  status: string;
}

const MIN_EASE = 1.3;

export function calculateSrs(
  rating: ReviewRating,
  currentEase: number,
  currentInterval: number,
  currentReps: number
): SrsUpdate {
  const now = new Date();

  switch (rating) {
    case 'again': {
      const next = new Date(now.getTime() + 60 * 1000); // 1 minute
      return {
        easeFactor: Math.max(currentEase - 0.2, MIN_EASE),
        intervalDays: 0.0007,
        repetitions: 0,
        nextReview: next.toISOString(),
        status: 'learning',
      };
    }
    case 'hard': {
      const next = new Date(now.getTime() + 10 * 60 * 1000); // 10 minutes
      return {
        easeFactor: Math.max(currentEase - 0.15, MIN_EASE),
        intervalDays: 0.007,
        repetitions: currentReps,
        nextReview: next.toISOString(),
        status: 'learning',
      };
    }
    case 'good': {
      const newInterval = currentReps === 0 ? 1 : currentInterval * currentEase;
      const next = new Date(now.getTime() + newInterval * 86400 * 1000);
      return {
        easeFactor: currentEase,
        intervalDays: newInterval,
        repetitions: currentReps + 1,
        nextReview: next.toISOString(),
        status: 'review',
      };
    }
    case 'easy': {
      const newInterval = currentReps === 0 ? 5 : currentInterval * currentEase * 1.3;
      const newEase = currentEase + 0.15;
      const next = new Date(now.getTime() + newInterval * 86400 * 1000);
      return {
        easeFactor: newEase,
        intervalDays: newInterval,
        repetitions: currentReps + 1,
        nextReview: next.toISOString(),
        status: 'review',
      };
    }
  }
}

export function formatInterval(intervalDays: number): string {
  if (intervalDays < 0.007) return '< 1 min';
  if (intervalDays < 0.042) return `${Math.round(intervalDays * 1440)} min`;
  if (intervalDays < 1) return `${Math.round(intervalDays * 24)} hours`;
  if (intervalDays < 30) return `${Math.round(intervalDays)} days`;
  if (intervalDays < 365) return `${Math.round(intervalDays / 30)} months`;
  return `${Math.round(intervalDays / 365)} years`;
}
