import { useState } from 'react';
import { LANGUAGE_OPTIONS, type SupportedLanguage } from '../../lib/languages';
import { useLanguageStore } from '../../stores/languageStore';

interface LanguageSelectProps {
  onComplete: () => void;
}

export function LanguageSelect({ onComplete }: LanguageSelectProps) {
  const [learningLanguage, setLearningLanguage] = useState<SupportedLanguage>('English');
  const [translationLanguage, setTranslationLanguage] = useState<SupportedLanguage>('Turkish');
  const [saving, setSaving] = useState(false);
  const savePair = useLanguageStore((state) => state.savePair);

  const handleContinue = async () => {
    setSaving(true);
    await savePair({ learningLanguage, translationLanguage });
    setSaving(false);
    onComplete();
  };

  return (
    <div className="h-screen bg-bg flex items-center justify-center">
      <div className="max-w-md w-full mx-4 space-y-8">
        <div className="text-center space-y-3">
          <h1 className="text-4xl font-bold text-primary-light">VocabMaster</h1>
          <p className="text-text-muted">
            Choose what you want to learn and which language should explain it.
          </p>
        </div>

        <div className="space-y-4 rounded-xl border border-surface-lighter bg-surface p-5">
          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Language I am learning</span>
            <select
              value={learningLanguage}
              onChange={(event) => {
                const value = event.target.value as SupportedLanguage;
                setLearningLanguage(value);
                if (value === translationLanguage) {
                  setTranslationLanguage(value === 'English' ? 'Turkish' : 'English');
                }
              }}
              className="w-full rounded-lg border border-surface-lighter bg-surface-light px-4 py-3 text-text"
            >
              {LANGUAGE_OPTIONS.map((language) => (
                <option key={language.code} value={language.code}>{language.flag} {language.label}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="mb-2 block text-sm text-text-muted">Translate meanings into</span>
            <select
              value={translationLanguage}
              onChange={(event) => {
                const value = event.target.value as SupportedLanguage;
                setTranslationLanguage(value);
                if (value === learningLanguage) {
                  setLearningLanguage(value === 'English' ? 'Turkish' : 'English');
                }
              }}
              className="w-full rounded-lg border border-surface-lighter bg-surface-light px-4 py-3 text-text"
            >
              {LANGUAGE_OPTIONS.map((language) => (
                <option key={language.code} value={language.code}>{language.flag} {language.label}</option>
              ))}
            </select>
          </label>
        </div>

        <button
          onClick={handleContinue}
          disabled={saving}
          className="w-full bg-primary hover:bg-primary-dark disabled:opacity-40 disabled:cursor-not-allowed text-white py-4 rounded-xl font-semibold text-lg transition-colors cursor-pointer"
        >
          {saving ? 'Saving...' : 'Continue'}
        </button>
      </div>
    </div>
  );
}
