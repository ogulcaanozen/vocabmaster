import { useEffect, useState } from 'react';
import { Sidebar } from './components/Layout/Sidebar';
import { WordManager } from './components/WordManager/WordManager';
import { LearningPage } from './components/Learning/LearningPage';
import { Dashboard } from './components/Stats/Dashboard';
import { LanguageSelect } from './components/Setup/LanguageSelect';
import { isFirstRun } from './lib/database';

type Page = 'words' | 'learn' | 'stats';

function App() {
  const [page, setPage] = useState<Page>('words');
  const [setupDone, setSetupDone] = useState<boolean | null>(null);

  useEffect(() => {
    isFirstRun().then((first) => setSetupDone(!first));
  }, []);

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
      <main className="flex-1 overflow-y-auto">
        {page === 'words' && <WordManager />}
        {page === 'learn' && <LearningPage />}
        {page === 'stats' && <Dashboard />}
      </main>
    </div>
  );
}

export default App;
