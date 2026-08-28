import { normalizeEnglishWord } from './englishDictionary';

export interface GoogleTranslation {
  id: string;
  sourceLanguage: string;
  targetLanguage: string;
  sourceText: string;
  translatedText: string;
  englishText: string | null;
  appTranslation: string | null;
}

const ENGLISH_LABELS = new Set([
  'en', 'english', 'ingilizce', 'anglais', 'englisch', 'ingles', 'inglese',
]);

function normalizeLabel(value: string): string {
  return value
    .trim()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('en-US');
}

function isEnglish(value: string): boolean {
  return ENGLISH_LABELS.has(normalizeLabel(value));
}

function looksLikeHeader(row: string[]): boolean {
  const text = row.join(' ').toLocaleLowerCase('en-US');
  return (
    (text.includes('source') || text.includes('original'))
    && (text.includes('translation') || text.includes('translated') || text.includes('target'))
  );
}

function parseRow(row: string[]): Omit<GoogleTranslation, 'id' | 'englishText' | 'appTranslation'> | null {
  const cells = row.map((cell) => cell.trim());
  if (cells.length < 4 || cells.slice(0, 4).some((cell) => !cell) || looksLikeHeader(cells)) {
    return null;
  }

  // Google Translate exports each row as:
  // source language | target language | source text | translated text
  if (isEnglish(cells[0]) || isEnglish(cells[1])) {
    return {
      sourceLanguage: cells[0],
      targetLanguage: cells[1],
      sourceText: cells[2],
      translatedText: cells[3],
    };
  }

  // Retain support for older sheets that put the language labels last.
  if (isEnglish(cells[2]) || isEnglish(cells[3])) {
    return {
      sourceLanguage: cells[2],
      targetLanguage: cells[3],
      sourceText: cells[0],
      translatedText: cells[1],
    };
  }

  return null;
}

async function identifyEnglishSide(
  translation: Omit<GoogleTranslation, 'id' | 'englishText' | 'appTranslation'>,
): Promise<{ englishText: string | null; appTranslation: string | null }> {
  if (isEnglish(translation.sourceLanguage)) {
    return {
      englishText: normalizeEnglishWord(translation.sourceText),
      appTranslation: translation.translatedText,
    };
  }
  if (isEnglish(translation.targetLanguage)) {
    return {
      englishText: normalizeEnglishWord(translation.translatedText),
      appTranslation: translation.sourceText,
    };
  }

  return { englishText: null, appTranslation: null };
}

export async function parseGoogleTranslations(rows: string[][]): Promise<GoogleTranslation[]> {
  const translations = await Promise.all(
    rows.map(async (row, index) => {
      const parsed = parseRow(row);
      if (!parsed || !parsed.sourceText || !parsed.translatedText) return null;
      const englishSide = await identifyEnglishSide(parsed);
      if (!englishSide.englishText) return null;
      return {
        ...parsed,
        ...englishSide,
        id: `${index}:${normalizeEnglishWord(parsed.sourceText)}:${normalizeEnglishWord(parsed.translatedText)}`,
      };
    }),
  );

  return translations.filter((translation): translation is GoogleTranslation => translation !== null);
}
