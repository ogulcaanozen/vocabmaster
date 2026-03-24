import { useSessionStore } from '../../stores/sessionStore';
import { FlashCard } from './FlashCard';
import { QuizSession } from '../Quiz/QuizSession';
import { QuizResults } from '../Quiz/QuizResults';

export function LearningPage() {
  const { phase, startSession } = useSessionStore();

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
              Start a session to review due words. After reviewing, you'll take a fill-in-the-blank quiz.
            </p>
          </div>
          <button
            onClick={startSession}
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
        <h2 className="text-2xl font-bold mb-6">Learning Session</h2>
        <FlashCard />
      </div>
    );
  }

  if (phase === 'quiz') {
    return (
      <div className="p-8">
        <h2 className="text-2xl font-bold mb-6">Fill-in-the-Blank Quiz</h2>
        <QuizSession />
      </div>
    );
  }

  if (phase === 'results') {
    return (
      <div className="p-8">
        <QuizResults />
      </div>
    );
  }

  return null;
}
