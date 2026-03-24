import { useState } from 'react';
import { updateSetting } from '../../lib/database';

const languages = [
  { code: 'Turkish', label: 'Türkçe', flag: '🇹🇷' },
  { code: 'German', label: 'Deutsch', flag: '🇩🇪' },
  { code: 'Spanish', label: 'Español', flag: '🇪🇸' },
  { code: 'French', label: 'Français', flag: '🇫🇷' },
  { code: 'Russian', label: 'Русский', flag: '🇷🇺' },
  { code: 'Japanese', label: '日本語', flag: '🇯🇵' },
  { code: 'English', label: 'English', flag: '🇬🇧' },
];

interface LanguageSelectProps {
  onComplete: () => void;
}

export function LanguageSelect({ onComplete }: LanguageSelectProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleContinue = async () => {
    if (!selected) return;
    setSaving(true);
    await updateSetting('native_language', selected);
    setSaving(false);
    onComplete();
  };

  return (
    <div className="h-screen bg-bg flex items-center justify-center">
      <div className="max-w-md w-full mx-4 space-y-8">
        <div className="text-center space-y-3">
          <h1 className="text-4xl font-bold text-primary-light">VocabMaster</h1>
          <p className="text-text-muted">
            Welcome! Select your native language so we can show you translations.
          </p>
        </div>

        <div className="space-y-2">
          {languages.map((lang) => (
            <button
              key={lang.code}
              onClick={() => setSelected(lang.code)}
              className={`w-full flex items-center gap-4 px-5 py-4 rounded-xl text-left transition-all cursor-pointer ${
                selected === lang.code
                  ? 'bg-primary/20 border-2 border-primary ring-2 ring-primary/30'
                  : 'bg-surface border-2 border-surface-lighter hover:border-surface-lighter hover:bg-surface-light'
              }`}
            >
              <span className="text-2xl">{lang.flag}</span>
              <div>
                <div className="font-semibold text-text">{lang.label}</div>
                <div className="text-text-dim text-sm">{lang.code}</div>
              </div>
            </button>
          ))}
        </div>

        <button
          onClick={handleContinue}
          disabled={!selected || saving}
          className="w-full bg-primary hover:bg-primary-dark disabled:opacity-40 disabled:cursor-not-allowed text-white py-4 rounded-xl font-semibold text-lg transition-colors cursor-pointer"
        >
          {saving ? 'Saving...' : 'Continue'}
        </button>
      </div>
    </div>
  );
}
