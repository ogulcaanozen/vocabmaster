import { useSessionStore } from '../../stores/sessionStore';
import { QuizResultsPanel } from './QuizResultsPanel';

export function QuizResults() {
  const { quizAnswers, reset } = useSessionStore();

  return <QuizResultsPanel answers={quizAnswers} onDone={reset} />;
}
