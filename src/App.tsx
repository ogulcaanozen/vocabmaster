import { useEffect, useState } from 'react';
import { Sidebar } from './components/Layout/Sidebar';
import type { Page } from './components/Layout/Sidebar';
import { WordManager } from './components/WordManager/WordManager';
import { LearningPage } from './components/Learning/LearningPage';
import { Dashboard } from './components/Stats/Dashboard';
import { LanguageSelect } from './components/Setup/LanguageSelect';
import { GoogleTranslatePage } from './components/GoogleTranslate/GoogleTranslatePage';
import { ExercisePage } from './components/Exercises/ExercisePage';
import { SettingsPage } from './components/Settings/SettingsPage';
import { AccountPage } from './components/Account/AccountPage';
import { DecksPage } from './components/Decks/DecksPage';
import { isFirstRun, LOCAL_DATA_CHANGED_EVENT } from './lib/database';
import { backfillMissingLearningContent } from './lib/learningContent';
import { usePronunciationStore } from './stores/pronunciationStore';
import { useLanguageStore } from './stores/languageStore';
import { useSessionStore } from './stores/sessionStore';
import { useExerciseStore } from './stores/exerciseStore';
import { useWordStore } from './stores/wordStore';
import { languagePairKey } from './lib/languages';
import { useAuthStore } from './stores/authStore';
import { useCloudSyncStore } from './stores/cloudSyncStore';
import { useDeckStore } from './stores/deckStore';

function App() {
  const [page, setPage] = useState<Page>('words');
  const [setupDone, setSetupDone] = useState<boolean | null>(null);
  const stopPronunciation = usePronunciationStore((state) => state.stop);
  const pair = useLanguageStore((state) => state.pair);
  const languagesInitialized = useLanguageStore((state) => state.initialized);
  const loadPair = useLanguageStore((state) => state.loadPair);
  const authInitialized = useAuthStore((state) => state.initialized);
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const initializeAuth = useAuthStore((state) => state.initialize);
  const syncNow = useCloudSyncStore((state) => state.syncNow);
  const pairKey = languagePairKey(pair);

  useEffect(() => {
    void initializeAuth();
  }, [initializeAuth]);

  useEffect(() => {
    void isFirstRun().then(async (first) => {
      if (!first) await loadPair();
      setSetupDone(!first);
    });
  }, [loadPair]);

  useEffect(() => {
    if (!setupDone || !languagesInitialized) return;
    stopPronunciation();
    useSessionStore.getState().reset();
    useExerciseStore.getState().resetForLanguagePair();
    useDeckStore.getState().resetForLanguagePair();
    useWordStore.getState().resetForLanguagePair();
    void useWordStore.getState().fetchWords();
    // Repair older imports for the active language pair without delaying navigation.
    void backfillMissingLearningContent();
  }, [languagesInitialized, pairKey, setupDone, stopPronunciation]);

  useEffect(() => {
    stopPronunciation();
  }, [page, stopPronunciation]);

  useEffect(() => {
    if (!setupDone || !authInitialized || !userId) return;
    void syncNow(userId);
  }, [authInitialized, setupDone, syncNow, userId]);

  useEffect(() => {
    if (!setupDone || !userId) return;
    let debounceTimer: ReturnType<typeof setTimeout> | undefined;
    const runSync = () => void syncNow(userId);
    const scheduleSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(runSync, 2000);
    };
    const interval = setInterval(runSync, 60_000);
    window.addEventListener(LOCAL_DATA_CHANGED_EVENT, scheduleSync);
    window.addEventListener('online', runSync);
    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      clearInterval(interval);
      window.removeEventListener(LOCAL_DATA_CHANGED_EVENT, scheduleSync);
      window.removeEventListener('online', runSync);
    };
  }, [setupDone, syncNow, userId]);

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
        {page === 'decks' && <DecksPage />}
        {page === 'learn' && <LearningPage />}
        {page === 'exercises' && <ExercisePage />}
        {page === 'translate' && <GoogleTranslatePage />}
        {page === 'stats' && <Dashboard />}
        {page === 'settings' && <SettingsPage />}
        {page === 'account' && <AccountPage />}
      </main>
    </div>
  );
}

export default App;
