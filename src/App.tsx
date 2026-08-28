import { useEffect, useState } from 'react';
import { Sidebar } from './components/Layout/Sidebar';
import { WordManager } from './components/WordManager/WordManager';
import { LearningPage } from './components/Learning/LearningPage';
import { Dashboard } from './components/Stats/Dashboard';
import { LanguageSelect } from './components/Setup/LanguageSelect';
import { GoogleTranslatePage } from './components/GoogleTranslate/GoogleTranslatePage';
import { ExercisePage } from './components/Exercises/ExercisePage';
import { isFirstRun } from './lib/database';
import { backfillMissingLearningContent } from './lib/learningContent';
import { usePronunciationStore } from './stores/pronunciationStore';

type Page = 'words' | 'learn' | 'exercises' | 'translate' | 'stats';

function App() {
  const [page, setPage] = useState<Page>('words');
  const [setupDone, setSetupDone] = useState<boolean | null>(null);
  const stopPronunciation = usePronunciationStore((state) => state.stop);

  useEffect(() => {
    void isFirstRun().then((first) => {
      setSetupDone(!first);
      if (!first) {
        // Repair older imports in the background without delaying app startup.
        void backfillMissingLearningContent();
      }
    });
  }, []);

  useEffect(() => {
    stopPronunciation();
  }, [page, stopPronunciation]);

  // Loading state while checking
  if (setupDone === null) {
    return (
      <div className="h-screen bg-bg flex items-center justify-center">
        <div className="text-text-dim">Loading...</div>
      </div>
    );
  }

  // First run — show language selection
  if (!setupDone) {
    return <LanguageSelect onComplete={() => setSetupDone(true)} />;
  }

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar currentPage={page} onNavigate={setPage} />
      <main className="min-w-0 flex-1 overflow-y-auto">
        {page === 'words' && <WordManager />}
        {page === 'learn' && <LearningPage />}
        {page === 'exercises' && <ExercisePage />}
        {page === 'translate' && <GoogleTranslatePage />}
        {page === 'stats' && <Dashboard />}
      </main>
    </div>
  );
}

export default App;
