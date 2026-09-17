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
import { DiscoverPage } from './components/Discover/DiscoverPage';
import { AchievementsPage } from './components/Achievements/AchievementsPage';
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
import {
  ACHIEVEMENT_UNLOCKED_EVENT,
  type AchievementDefinition,
} from './lib/achievements';

function App() {
  const [page, setPage] = useState<Page>('discover');
  const [achievementQueue, setAchievementQueue] = useState<AchievementDefinition[]>([]);
  const [setupState, setSetupState] = useState<{ userId: string; done: boolean } | null>(null);
  const stopPronunciation = usePronunciationStore((state) => state.stop);
  const pair = useLanguageStore((state) => state.pair);
  const languagesInitialized = useLanguageStore((state) => state.initialized);
  const loadPair = useLanguageStore((state) => state.loadPair);
  const authInitialized = useAuthStore((state) => state.initialized);
  const userId = useAuthStore((state) => state.user?.id ?? null);
  const initializeAuth = useAuthStore((state) => state.initialize);
  const syncNow = useCloudSyncStore((state) => state.syncNow);
  const pairKey = languagePairKey(pair);
  const setupDone = setupState?.userId === userId ? setupState.done : null;
  const unlockedAchievement = achievementQueue[0] ?? null;

  useEffect(() => {
    void initializeAuth();
  }, [initializeAuth]);

  useEffect(() => {
    if (!authInitialized || !userId) return;
    let cancelled = false;
    void isFirstRun().then(async (first) => {
      if (!first) await loadPair();
      if (!cancelled) setSetupState({ userId, done: !first });
    });
    return () => {
      cancelled = true;
    };
  }, [authInitialized, loadPair, userId]);

  useEffect(() => {
    if (!userId || !setupDone || !languagesInitialized) return;
    stopPronunciation();
    useSessionStore.getState().reset();
    useExerciseStore.getState().resetForLanguagePair();
    useDeckStore.getState().resetForLanguagePair();
    useWordStore.getState().resetForLanguagePair();
    void useWordStore.getState().fetchWords();
    // Repair older imports for the active language pair without delaying navigation.
    void backfillMissingLearningContent();
  }, [languagesInitialized, pairKey, setupDone, stopPronunciation, userId]);

  useEffect(() => {
    stopPronunciation();
  }, [page, stopPronunciation]);

  useEffect(() => {
    const onAchievementUnlocked = (event: Event) => {
      const achievement = (event as CustomEvent<AchievementDefinition>).detail;
      if (!achievement) return;
      setAchievementQueue((queue) => [...queue, achievement]);
    };
    window.addEventListener(ACHIEVEMENT_UNLOCKED_EVENT, onAchievementUnlocked);
    return () => window.removeEventListener(ACHIEVEMENT_UNLOCKED_EVENT, onAchievementUnlocked);
  }, []);

  useEffect(() => {
    if (!unlockedAchievement) return;
    const timer = window.setTimeout(() => {
      setAchievementQueue((queue) => queue.slice(1));
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [unlockedAchievement]);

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

  // Never mount application features until the persisted auth session is known.
  if (!authInitialized) {
    return (
      <div className="h-screen bg-bg flex items-center justify-center">
        <div className="text-text-dim">Checking your account…</div>
      </div>
    );
  }

  // Authentication is required. The sidebar and feature pages stay unmounted.
  if (!userId) return <AccountPage />;

  if (setupDone === null) {
    return (
      <div className="h-screen bg-bg flex items-center justify-center">
        <div className="text-text-dim">Loading your library…</div>
      </div>
    );
  }

  // First run — show language selection
  if (!setupDone) {
    return <LanguageSelect onComplete={() => setSetupState({ userId, done: true })} />;
  }

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar currentPage={page} onNavigate={setPage} />
      <main className="min-w-0 flex-1 overflow-y-auto">
        {page === 'words' && <WordManager />}
        {page === 'discover' && <DiscoverPage />}
        {page === 'decks' && <DecksPage />}
        {page === 'learn' && <LearningPage />}
        {page === 'exercises' && <ExercisePage />}
        {page === 'translate' && <GoogleTranslatePage />}
        {page === 'stats' && <Dashboard />}
        {page === 'achievements' && <AchievementsPage />}
        {page === 'settings' && <SettingsPage />}
        {page === 'account' && <AccountPage />}
      </main>
      {unlockedAchievement && (
        <button
          type="button"
          onClick={() => {
            setPage('achievements');
            setAchievementQueue((queue) => queue.slice(1));
          }}
          className="fixed bottom-5 right-5 z-50 flex w-96 max-w-[calc(100vw-2.5rem)] cursor-pointer items-center gap-4 overflow-hidden rounded-xl border border-amber-300/50 bg-slate-950 p-4 text-left shadow-2xl shadow-black/50 transition-transform hover:-translate-y-1"
        >
          <span className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${unlockedAchievement.accent} text-2xl text-white`}>
            {unlockedAchievement.icon}
          </span>
          <span className="min-w-0">
            <span className="block text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">
              Achievement unlocked
            </span>
            <span className="mt-1 block truncate font-bold text-white">
              {unlockedAchievement.name}
            </span>
            <span className="block text-xs text-slate-400">
              {unlockedAchievement.milestone.toLocaleString()} words learned
            </span>
          </span>
        </button>
      )}
    </div>
  );
}

export default App;
