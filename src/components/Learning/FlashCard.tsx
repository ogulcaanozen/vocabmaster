import { useEffect } from 'react';
import { usePronunciationStore } from '../../stores/pronunciationStore';
import { useSessionStore } from '../../stores/sessionStore';
import { InteractiveSentence } from './InteractiveSentence';
import { ReviewButtons } from './ReviewButtons';
import { SessionProgress } from './SessionProgress';
import { PronunciationButton } from '../Pronunciation/PronunciationButton';
import { languageOption } from '../../lib/languages';

export function FlashCard() {
  const {
    cards,
    currentIndex,
    reviewedCount,
    showAnswer,
    additionalSentences,
    loadingSentences,
    showCardAnswer,
  } = useSessionStore();
  const stopPronunciation = usePronunciationStore((state) => state.stop);

  const card = cards[currentIndex];

  useEffect(() => () => stopPronunciation(), [card?.id, stopPronunciation]);

  if (!card) return null;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <SessionProgress
        current={reviewedCount + 1}
        total={reviewedCount + cards.length - currentIndex}
      />

      <div className="bg-surface rounded-xl border border-surface-lighter">
        {/* Front: Example sentence */}
        <div className="relative p-8">
          <PronunciationButton word={card.word} className="absolute right-6 top-6" />
          <p className="text-text-dim text-xs uppercase tracking-wider mb-4 pr-10">
            What does this word mean?
          </p>
          <div className="mb-4 flex flex-wrap items-baseline gap-2">
            <span className="text-xs font-medium uppercase tracking-wider text-text-dim">
              Target
            </span>
            <span className="text-2xl font-bold text-primary-light">{card.word}</span>
          </div>
          <p className="text-xl leading-relaxed">
            {card.example_sentence ? (
              <InteractiveSentence sentence={card.example_sentence} highlightTerm={card.word} />
            ) : (
              <span className="text-primary-light text-2xl font-bold">{card.word}</span>
            )}
          </p>
        </div>

        {/* Show Answer Button or Answer */}
        {!showAnswer ? (
          <div className="border-t border-surface-lighter p-6 text-center">
            <button
              onClick={showCardAnswer}
              className="bg-surface-lighter hover:bg-surface-light text-text px-8 py-3 rounded-lg font-medium transition-colors cursor-pointer"
            >
              Show Answer
            </button>
          </div>
        ) : (
          <div className="border-t border-surface-lighter p-8 space-y-6 bg-surface-light/30">
            {/* Word and definition */}
            <div>
              <h3 className="text-2xl font-bold text-primary-light mb-2">{card.word}</h3>
              {card.part_of_speech && (
                <span className="text-xs bg-primary/20 text-primary-light px-2 py-0.5 rounded">
                  {card.part_of_speech}
                </span>
              )}
            </div>

            {card.definition && (
              <div>
                <p className="text-text-dim text-xs uppercase tracking-wider mb-1">Definition</p>
                <p className="text-text">{card.definition}</p>
              </div>
            )}

            {card.translation && (
              <div>
                <p className="text-text-dim text-xs uppercase tracking-wider mb-1">Translation</p>
              <p className="text-text text-lg">
                {languageOption(card.translation_language).flag} {card.translation}
              </p>
              </div>
            )}

            {/* Additional sentences */}
            <div>
              <p className="text-text-dim text-xs uppercase tracking-wider mb-2">
                More Examples
              </p>
              {loadingSentences ? (
                <p className="text-text-dim text-sm italic">Generating examples...</p>
              ) : additionalSentences.length > 0 ? (
                <ul className="space-y-2">
                  {additionalSentences.map((s, i) => (
                    <li key={i} className="text-text-muted text-sm pl-3 border-l-2 border-primary/30">
                      <InteractiveSentence sentence={s} highlightTerm={card.word} />
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-text-dim text-sm italic">No additional examples available.</p>
              )}
            </div>

            <ReviewButtons />
          </div>
        )}
      </div>
    </div>
  );
}
