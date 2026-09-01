import { useExerciseStore } from '../../stores/exerciseStore';
import type { QuizQuestion } from '../../lib/quizGeneration';
import { QuizQuestionCard } from './QuizQuestionCard';

export function QuizSession() {
  const {
    questions,
    currentIndex,
    selectedAnswer,
    answerCorrect,
    answerQuestion,
    nextQuestion,
  } = useExerciseStore();
  const fillBlankQuestions = questions.filter(
    (question): question is QuizQuestion => question.type === 'fill_blank',
  );
  return (
    <QuizQuestionCard
      questions={fillBlankQuestions}
      currentIndex={currentIndex}
      selectedAnswer={selectedAnswer}
      answerCorrect={answerCorrect}
      onAnswer={answerQuestion}
      onNext={nextQuestion}
    />
  );
}
