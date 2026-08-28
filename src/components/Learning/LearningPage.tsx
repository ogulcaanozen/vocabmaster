import { useState } from 'react';
import { useSessionStore } from '../../stores/sessionStore';
import { FlashCard } from './FlashCard';
import { LearningLibrary } from './LearningLibrary';

function describeNextReview(nextReview: string | null): string | null {
  if (!nextReview) return null;
  const due = new Date(nextReview).getTime();
  if (!Number.isFinite(due)) return null;

  const milliseconds = Math.max(0, due - Date.now());
  const minutes = Math.max(1, Math.ceil(milliseconds / 60_000));
  if (minutes < 60) return `The next card is due in about ${minutes} minute${minutes === 1 ? '' : 's'}.`;

  const hours = Math.ceil(minutes / 60);
  if (hours < 24) return `The next card is due in about ${hours} hour${hours === 1 ? '' : 's'}.`;

  const days = Math.ceil(hours / 24);
  return `The next card is due in about ${days} day${days === 1 ? '' : 's'}.`;
}

export function LearningPage() {
  const { phase, startSession, totalWords, dueCardCount, nextReview, error, reviewedCount } =
    useSessionStore();
  const [browsingWords, setBrowsingWords] = useState(false);

  if (browsingWords) {
    return <LearningLibrary onBack={() => setBrowsingWords(false)} />;
  }

  if (phase === 'loading') {
    return (
      <div className="p-8 max-w-2xl mx-auto">
        <div className="rounded-xl border border-surface-lighter bg-surface p-12 text-center space-y-5">
          <div className="mx-auto h-12 w-12 animate-spin rounded-full border-4 border-surface-lighter border-t-primary" />
          <div>
            <h2 className="text-xl font-semibold mb-2">Checking your learning cards</h2>
            <p className="text-sm text-text-muted">Looking for new words and reviews that are due now.</p>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'idle') {
    return (
      <div className="p-8 max-w-2xl mx-auto">
        <h2 className="text-2xl font-bold mb-1">Learn</h2>
        <p className="text-text-dim text-sm mb-8">
          Review your vocabulary with spaced repetition flashcards.
        </p>

        <div className="bg-surface rounded-xl border border-surface-lighter p-12 text-center space-y-6">
          <div className="text-6xl">🧠</div>
          <div>
            <h3 className="text-xl font-semibold mb-2">Ready to learn?</h3>
            <p className="text-text-muted text-sm">
              Review due words with spaced-repetition cards. Quizzes are available separately in Exercises.
            </p>
          </div>
          {error && (
            <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
              {error}
            </p>
          )}
          <button
            type="button"
            onClick={() => void startSession()}
            className="bg-primary hover:bg-primary-dark text-white px-8 py-3 rounded-lg font-medium transition-colors cursor-pointer text-lg"
          >
            Start Learning
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'learning') {
    return (
      <div className="p-8">
        <div className="mb-6">
          <h2 className="text-2xl font-bold mb-1">Learning Session</h2>
          <p className="text-sm text-text-dim">Cards only · quizzes start separately from Exercises</p>
        </div>
        {error && (
          <p role="alert" className="mx-auto mb-4 max-w-2xl rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}
        <FlashCard />
      </div>
    );
  }

  if (phase === 'empty' || phase === 'complete') {
    const nextReviewDescription = describeNextReview(nextReview);
    const completedCount = phase === 'complete' ? reviewedCount : 0;
    const hasMoreDueCards = dueCardCount > 0;
    return (
      <div className="p-8 max-w-2xl mx-auto">
        <h2 className="text-2xl font-bold mb-1">Learn</h2>
        <p className="text-text-dim text-sm mb-8">Spaced-repetition flashcards at your own pace.</p>

        <div className="rounded-xl border border-surface-lighter bg-surface p-12 text-center space-y-6">
          <div className="text-6xl" aria-hidden="true">{phase === 'complete' ? '🎉' : '✓'}</div>
          <div>
            <h3 className="text-xl font-semibold mb-2">
              {phase === 'complete' ? 'Learning session complete' : 'You’re all caught up'}
            </h3>
            <p className="text-sm text-text-muted">
              {phase === 'complete'
                ? `You reviewed ${completedCount} card${completedCount === 1 ? '' : 's'}. No quiz will start automatically.`
                : totalWords === 0
                  ? 'There are no vocabulary words to learn yet. Add words from the Words page first.'
                  : 'There are no learning cards due right now.'}
            </p>
            {hasMoreDueCards ? (
              <p className="mt-2 text-sm text-primary-light">
                {dueCardCount} more card{dueCardCount === 1 ? ' is' : 's are'} ready now.
              </p>
            ) : nextReviewDescription ? (
              <p className="mt-2 text-sm text-text-dim">{nextReviewDescription}</p>
            ) : null}
          </div>

          {error && (
            <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
              {error}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setBrowsingWords(true)}
              className="rounded-lg border border-primary/50 bg-primary/10 px-5 py-4 text-left transition-colors hover:bg-primary/20 cursor-pointer"
            >
              <span className="block font-semibold text-primary-light">Browse All Words</span>
              <span className="mt-1 block text-xs text-text-muted">Translations, examples, and pronunciation</span>
            </button>
            <button
              type="button"
              onClick={() => void startSession()}
              className="rounded-lg bg-primary px-5 py-4 text-left text-white transition-colors hover:bg-primary-dark cursor-pointer"
            >
              <span className="block font-semibold">Refresh Due Cards</span>
              <span className="mt-1 block text-xs text-white/70">Check elapsed time and newly added words</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
}
