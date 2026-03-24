import { useSessionStore } from '../../stores/sessionStore';

export function QuizSession() {
  const { quizQuestions, quizCurrentIndex, answerQuiz } = useSessionStore();
  const question = quizQuestions[quizCurrentIndex];

  if (!question) return <div className="text-text-dim">Loading quiz...</div>;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Progress */}
      <div className="flex justify-between text-sm text-text-dim">
        <span>
          Question {quizCurrentIndex + 1} of {quizQuestions.length}
        </span>
        <span>{Math.round(((quizCurrentIndex + 1) / quizQuestions.length) * 100)}%</span>
      </div>
      <div className="h-2 bg-surface-light rounded-full overflow-hidden">
        <div
          className="h-full bg-primary rounded-full transition-all duration-300"
          style={{ width: `${((quizCurrentIndex + 1) / quizQuestions.length) * 100}%` }}
        />
      </div>

      {/* Question */}
      <div className="bg-surface rounded-xl border border-surface-lighter p-8">
        <p className="text-text-dim text-xs uppercase tracking-wider mb-4">
          Fill in the blank
        </p>
        <p className="text-xl leading-relaxed mb-8">{question.sentence}</p>

        <div className="grid grid-cols-2 gap-3">
          {question.options.map((option) => (
            <button
              key={option}
              onClick={() => answerQuiz(option)}
              className="bg-surface-light hover:bg-surface-lighter border border-surface-lighter hover:border-primary text-text px-6 py-4 rounded-lg font-medium transition-colors text-left cursor-pointer"
            >
              {option}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
