import { useSessionStore } from '../../stores/sessionStore';
import { QuizQuestionCard } from './QuizQuestionCard';

export function QuizSession() {
  const {
    quizQuestions,
    quizCurrentIndex,
    quizSelectedAnswer,
    quizAnswerCorrect,
    answerQuiz,
    nextQuizQuestion,
  } = useSessionStore();
  return (
    <QuizQuestionCard
      questions={quizQuestions}
      currentIndex={quizCurrentIndex}
      selectedAnswer={quizSelectedAnswer}
      answerCorrect={quizAnswerCorrect}
      onAnswer={answerQuiz}
      onNext={nextQuizQuestion}
    />
  );
}
