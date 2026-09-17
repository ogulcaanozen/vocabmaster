import { useEffect, useState } from 'react';
import { checkOllama } from '../../lib/tauriCommands';
import { languageOption } from '../../lib/languages';
import { useLanguageStore } from '../../stores/languageStore';
import { useAuthStore } from '../../stores/authStore';
import { useCloudSyncStore } from '../../stores/cloudSyncStore';

export type Page = 'words' | 'discover' | 'decks' | 'learn' | 'exercises' | 'translate' | 'stats' | 'achievements' | 'settings' | 'account';

interface SidebarProps {
  currentPage: Page;
  onNavigate: (page: Page) => void;
}

export function Sidebar({ currentPage, onNavigate }: SidebarProps) {
  const [ollamaOnline, setOllamaOnline] = useState(false);
  const pair = useLanguageStore((state) => state.pair);
  const accountEmail = useAuthStore((state) => state.user?.email ?? null);
  const accountUsername = useAuthStore((state) => state.username);
  const syncStatus = useCloudSyncStore((state) => state.status);

  useEffect(() => {
    const check = async () => {
      try {
        const ok = await checkOllama();
        setOllamaOnline(ok);
      } catch {
        setOllamaOnline(false);
      }
    };
    check();
    const interval = setInterval(check, 10000);
    return () => clearInterval(interval);
  }, []);

  const items: { id: Page; label: string; icon: string }[] = [
    { id: 'discover', label: 'Discover', icon: '✨' },
    { id: 'words', label: 'Words', icon: '📚' },
    { id: 'decks', label: 'Decks', icon: '🗂️' },
    { id: 'learn', label: 'Learn', icon: '🧠' },
    { id: 'exercises', label: 'Exercises', icon: '✏️' },
    { id: 'translate', label: 'Google Translate', icon: '🌐' },
    { id: 'stats', label: 'Stats', icon: '📊' },
    { id: 'achievements', label: 'Achievements', icon: '🏆' },
    { id: 'settings', label: 'Settings', icon: '⚙️' },
    { id: 'account', label: 'Account', icon: '☁️' },
  ];

  return (
    <aside className="w-56 bg-surface h-screen flex flex-col border-r border-surface-lighter">
      <div className="p-5 border-b border-surface-lighter">
        <h1 className="text-xl font-bold text-primary-light tracking-tight">VocabMaster</h1>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {items.map((item) => (
          <button
            key={item.id}
            onClick={() => onNavigate(item.id)}
            className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              currentPage === item.id
                ? 'bg-primary/20 text-primary-light'
                : 'text-text-muted hover:bg-surface-light hover:text-text'
            }`}
          >
            <span>{item.icon}</span>
            {item.label}
          </button>
        ))}
      </nav>

      <div className="p-4 border-t border-surface-lighter">
        <div className="mb-3 rounded-lg bg-surface-light px-3 py-2 text-xs text-text-muted">
          <span className="font-medium text-text">
            {languageOption(pair.learningLanguage).flag} {pair.learningLanguage}
            {' → '}
            {languageOption(pair.translationLanguage).flag} {pair.translationLanguage}
          </span>
          <span className="mt-0.5 block text-[11px] text-text-dim">Active learning direction</span>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('account')}
          className="mb-3 flex w-full cursor-pointer items-center gap-2 rounded-lg px-1 py-1 text-left text-xs text-text-dim transition-colors hover:text-text"
        >
          <span className={`h-2 w-2 rounded-full ${
            syncStatus === 'error'
              ? 'bg-danger'
              : syncStatus === 'syncing'
                ? 'bg-warning'
                : accountEmail
                  ? 'bg-success'
                  : 'bg-text-dim'
          }`} />
          <span className="truncate">
            {syncStatus === 'syncing'
              ? 'Cloud syncing…'
              : accountEmail
                ? accountUsername ? `@${accountUsername}` : accountEmail
                : 'Cloud sync signed out'}
          </span>
        </button>
        <div className="flex items-center gap-2 text-xs">
          <span
            className={`w-2 h-2 rounded-full ${ollamaOnline ? 'bg-success' : 'bg-danger'}`}
          />
          <span className="text-text-dim">
            Ollama {ollamaOnline ? 'connected' : 'offline'}
          </span>
        </div>
      </div>
    </aside>
  );
}
