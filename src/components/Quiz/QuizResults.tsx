import { useExerciseStore } from '../../stores/exerciseStore';
import { QuizResultsPanel } from './QuizResultsPanel';

export function QuizResults() {
  const { answers, returnToSelection } = useExerciseStore();

  return <QuizResultsPanel answers={answers} onDone={returnToSelection} />;
}
