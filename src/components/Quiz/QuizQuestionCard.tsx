import { useEffect } from 'react';
import type { QuizQuestion } from '../../lib/quizGeneration';
import { InteractiveSentence } from '../Learning/InteractiveSentence';

interface QuizQuestionCardProps {
  questions: QuizQuestion[];
  currentIndex: number;
  selectedAnswer: string | null;
  answerCorrect: boolean | null;
  onAnswer: (answer: string) => void;
  onNext: () => void;
}

export function QuizQuestionCard({
  questions,
  currentIndex,
  selectedAnswer,
  answerCorrect,
  onAnswer,
  onNext,
}: QuizQuestionCardProps) {
  const question = questions[currentIndex];

  useEffect(() => {
    if (answerCorrect !== true) return;
    const timer = window.setTimeout(onNext, 900);
    return () => window.clearTimeout(timer);
  }, [answerCorrect, onNext]);

  if (!question) return <div className="text-text-dim">Loading quiz…</div>;
  const answered = selectedAnswer !== null;
  const progress = ((currentIndex + 1) / questions.length) * 100;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex justify-between text-sm text-text-dim">
        <span>Question {currentIndex + 1} of {questions.length}</span>
        <span>{Math.round(progress)}%</span>
      </div>
      <div className="h-2 bg-surface-light rounded-full overflow-hidden">
        <div
          className="h-full bg-primary rounded-full transition-all duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div
        className={`bg-surface rounded-xl border border-surface-lighter p-8 ${
          answerCorrect === true
            ? 'quiz-correct-pop'
            : answerCorrect === false
              ? 'quiz-wrong-shake'
              : ''
        }`}
      >
        <p className="text-text-dim text-xs uppercase tracking-wider mb-4">Fill in the blank</p>
        <p className="text-xl leading-relaxed mb-8">
          <InteractiveSentence sentence={question.sentence} />
        </p>

        <div className="grid grid-cols-2 gap-3">
          {question.options.map((option) => {
            const isCorrectChoice = answered && option === question.correctWord;
            const isWrongChoice = answerCorrect === false && option === selectedAnswer;
            const answerClass = isCorrectChoice
              ? 'border-success bg-success text-white quiz-answer-correct'
              : isWrongChoice
                ? 'border-danger bg-danger text-white quiz-answer-wrong'
                : answered
                  ? 'border-surface-lighter bg-surface-light text-text-dim opacity-60'
                  : 'border-surface-lighter bg-surface-light text-text hover:border-primary hover:bg-surface-lighter';
            return (
              <button
                key={option}
                type="button"
                onClick={() => onAnswer(option)}
                disabled={answered}
                className={`${answerClass} flex items-center justify-between rounded-lg border px-6 py-4 text-left font-medium transition-all duration-300 disabled:cursor-default cursor-pointer`}
              >
                <span>{option}</span>
                {isCorrectChoice && <span aria-hidden="true">✓</span>}
                {isWrongChoice && <span aria-hidden="true">✕</span>}
              </button>
            );
          })}
        </div>

        {answered && (
          <div
            role="status"
            className={`mt-6 rounded-lg border px-4 py-3 text-sm font-medium quiz-feedback-pop ${
              answerCorrect
                ? 'border-success/40 bg-success/10 text-success'
                : 'border-danger/40 bg-danger/10 text-danger'
            }`}
          >
            {answerCorrect
              ? 'Correct! Moving to the next question…'
              : `Not quite. The correct answer is “${question.correctWord}”.`}
          </div>
        )}

        {answerCorrect === false && (
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={onNext}
              className="rounded-lg bg-primary px-6 py-3 font-medium text-white hover:bg-primary-dark cursor-pointer"
            >
              {currentIndex + 1 >= questions.length ? 'See results' : 'Next question'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
