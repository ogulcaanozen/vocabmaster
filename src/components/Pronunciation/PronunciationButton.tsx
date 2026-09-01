import { pronunciationKey, usePronunciationStore } from '../../stores/pronunciationStore';
import { useLanguageStore } from '../../stores/languageStore';

interface PronunciationButtonProps {
  word: string;
  className?: string;
}

function SpeakerIcon({ playing }: { playing: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-4 w-4 fill-none stroke-current">
      <path
        d="M11 5 6.8 8.5H3.5v7h3.3L11 19V5Z"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14.5 9a4.2 4.2 0 0 1 0 6"
        strokeWidth="1.8"
        strokeLinecap="round"
        className={playing ? 'animate-pulse' : ''}
      />
      <path
        d="M17.5 6.5a7.7 7.7 0 0 1 0 11"
        strokeWidth="1.8"
        strokeLinecap="round"
        className={playing ? 'animate-pulse' : ''}
      />
    </svg>
  );
}

export function PronunciationButton({ word, className = '' }: PronunciationButtonProps) {
  const learningLanguage = useLanguageStore((state) => state.pair.learningLanguage);
  const key = pronunciationKey(word);
  const activeKey = usePronunciationStore((state) => state.activeKey);
  const status = usePronunciationStore((state) => state.status);
  const error = usePronunciationStore((state) => state.error);
  const speak = usePronunciationStore((state) => state.speak);
  const active = activeKey === key;
  const loading = active && status === 'loading';
  const playing = active && status === 'playing';
  const failed = active && status === 'error';
  const label = loading
    ? `Preparing pronunciation for ${word}`
    : playing
      ? `Stop pronunciation for ${word}`
      : `Pronounce ${word}`;

  // KittenTTS Bella is the app's English voice. Avoid presenting misleading
  // pronunciation controls for Turkish until a Turkish voice is bundled.
  if (learningLanguage !== 'English') return null;

  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        void speak(word);
      }}
      aria-label={label}
      title={failed && error ? error : label}
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-all cursor-pointer ${
        failed
          ? 'border-danger/50 bg-danger/10 text-danger'
          : active
            ? 'border-primary/60 bg-primary/20 text-primary-light'
            : 'border-surface-lighter bg-surface text-text-muted hover:border-primary/60 hover:bg-primary/10 hover:text-primary-light'
      } ${className}`}
    >
      {loading ? (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      ) : (
        <SpeakerIcon playing={playing} />
      )}
      {failed && error && <span className="sr-only">{error}</span>}
    </button>
  );
}
