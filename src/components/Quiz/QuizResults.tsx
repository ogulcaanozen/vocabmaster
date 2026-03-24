import { useSessionStore } from '../../stores/sessionStore';

export function QuizResults() {
  const { quizAnswers, reset } = useSessionStore();

  const correct = quizAnswers.filter((a) => a.correct).length;
  const total = quizAnswers.length;
  const pct = total > 0 ? Math.round((correct / total) * 100) : 0;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="bg-surface rounded-xl border border-surface-lighter p-12 text-center space-y-6">
        <div className="text-6xl">{pct >= 80 ? '🎉' : pct >= 50 ? '👍' : '💪'}</div>

        <div>
          <h2 className="text-3xl font-bold mb-2">Session Complete!</h2>
          <p className="text-text-muted">
            {pct >= 80
              ? 'Excellent work!'
              : pct >= 50
              ? 'Good job, keep practicing!'
              : "Don't worry, practice makes perfect!"}
          </p>
        </div>

        {total > 0 && (
          <div className="space-y-4">
            <div className="text-5xl font-bold text-primary-light">{pct}%</div>
            <p className="text-text-muted">
              {correct} out of {total} correct
            </p>

            {/* Score bar */}
            <div className="h-4 bg-surface-light rounded-full overflow-hidden max-w-xs mx-auto">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  pct >= 80 ? 'bg-success' : pct >= 50 ? 'bg-warning' : 'bg-danger'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        )}

        <button
          onClick={reset}
          className="bg-primary hover:bg-primary-dark text-white px-8 py-3 rounded-lg font-medium transition-colors cursor-pointer"
        >
          Back to Home
        </button>
      </div>
    </div>
  );
}
