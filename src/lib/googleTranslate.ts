import {
  identifySupportedLanguage,
  languagePairKey,
  normalizeVocabularyTerm,
  type LanguagePair,
} from './languages';

export interface GoogleTranslation {
  id: string;
  sourceLanguage: string;
  targetLanguage: string;
  sourceText: string;
  translatedText: string;
  learningText: string;
  appTranslation: string;
  languagePair: LanguagePair;
}

function looksLikeHeader(row: string[]): boolean {
  const text = row.join(' ').toLocaleLowerCase('en-US');
  return (
    (text.includes('source') || text.includes('original'))
    && (text.includes('translation') || text.includes('translated') || text.includes('target'))
  );
}

type ParsedTranslation = Pick<
  GoogleTranslation,
  'sourceLanguage' | 'targetLanguage' | 'sourceText' | 'translatedText'
>;

function parseRow(row: string[]): ParsedTranslation | null {
  const cells = row.map((cell) => cell.trim());
  if (cells.length < 4 || cells.slice(0, 4).some((cell) => !cell) || looksLikeHeader(cells)) {
    return null;
  }

  // Google Translate exports each row as:
  // source language | target language | source text | translated text
  if (identifySupportedLanguage(cells[0]) || identifySupportedLanguage(cells[1])) {
    return {
      sourceLanguage: cells[0],
      targetLanguage: cells[1],
      sourceText: cells[2],
      translatedText: cells[3],
    };
  }

  // Retain support for older sheets that put the language labels last.
  if (identifySupportedLanguage(cells[2]) || identifySupportedLanguage(cells[3])) {
    return {
      sourceLanguage: cells[2],
      targetLanguage: cells[3],
      sourceText: cells[0],
      translatedText: cells[1],
    };
  }

  return null;
}

export async function parseGoogleTranslations(
  rows: string[][],
  languagePair: LanguagePair,
): Promise<GoogleTranslation[]> {
  const translations = rows.map((row, index) => {
      const parsed = parseRow(row);
      if (!parsed || !parsed.sourceText || !parsed.translatedText) return null;

      const sourceLanguage = identifySupportedLanguage(parsed.sourceLanguage);
      const targetLanguage = identifySupportedLanguage(parsed.targetLanguage);
      if (
        sourceLanguage !== languagePair.learningLanguage
        || targetLanguage !== languagePair.translationLanguage
      ) {
        return null;
      }

      const learningText = normalizeVocabularyTerm(
        parsed.sourceText,
        languagePair.learningLanguage,
      );
      if (!learningText) return null;
      return {
        ...parsed,
        learningText,
        appTranslation: parsed.translatedText.trim(),
        languagePair,
        id: `${languagePairKey(languagePair)}:${index}:${learningText}`,
      };
    });

  return translations.filter((translation): translation is GoogleTranslation => translation !== null);
}
