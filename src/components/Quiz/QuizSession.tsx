import { useExerciseStore } from '../../stores/exerciseStore';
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
  return (
    <QuizQuestionCard
      questions={questions}
      currentIndex={currentIndex}
      selectedAnswer={selectedAnswer}
      answerCorrect={answerCorrect}
      onAnswer={answerQuestion}
      onNext={nextQuestion}
    />
  );
}
