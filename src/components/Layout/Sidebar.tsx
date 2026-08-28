import { useEffect, useState } from 'react';
import { checkOllama } from '../../lib/tauriCommands';

type Page = 'words' | 'learn' | 'exercises' | 'translate' | 'stats';

interface SidebarProps {
  currentPage: Page;
  onNavigate: (page: Page) => void;
}

export function Sidebar({ currentPage, onNavigate }: SidebarProps) {
  const [ollamaOnline, setOllamaOnline] = useState(false);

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
    { id: 'words', label: 'Words', icon: '📚' },
    { id: 'learn', label: 'Learn', icon: '🧠' },
    { id: 'exercises', label: 'Exercises', icon: '✏️' },
    { id: 'translate', label: 'Google Translate', icon: '🌐' },
    { id: 'stats', label: 'Stats', icon: '📊' },
  ];

  return (
    <aside className="w-56 bg-surface h-screen flex flex-col border-r border-surface-lighter">
      <div className="p-5 border-b border-surface-lighter">
        <h1 className="text-xl font-bold text-primary-light tracking-tight">VocabMaster</h1>
      </div>

      <nav className="flex-1 p-3 space-y-1">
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
