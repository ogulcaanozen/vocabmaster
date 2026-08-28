let dictionaryPromise: Promise<Set<string>> | null = null;

export function normalizePronunciationText(word: string): string {
  return word
    .normalize('NFKC')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u00ad\u2010-\u2015\u2212]/g, '-')
    .replace(/\s+/gu, ' ')
    .trim()
    .replace(/^to\s+(?=\p{L})/iu, '');
}

export function normalizeEnglishWord(word: string): string {
  return normalizePronunciationText(word).toLocaleLowerCase('en-US');
}

function dictionaryTokens(term: string): string[] {
  return term.match(/\p{L}+(?:'\p{L}+)*/gu) ?? [];
}

function isKnownDictionaryToken(dictionary: Set<string>, token: string): boolean {
  if (dictionary.has(token)) return true;
  if (token.endsWith("'s")) return dictionary.has(token.slice(0, -2));
  if (token.endsWith("s'")) return dictionary.has(token.slice(0, -1));
  return false;
}

export function isKnownEnglishTerm(dictionary: Set<string>, word: string): boolean {
  const normalized = normalizeEnglishWord(word);
  if (dictionary.has(normalized)) return true;
  if (/\p{N}/u.test(normalized)) return false;

  const tokens = dictionaryTokens(normalized);
  return tokens.length > 0 && tokens.every((token) => isKnownDictionaryToken(dictionary, token));
}

async function loadDictionary(): Promise<Set<string>> {
  const { default: rawDictionary } = await import('../assets/scowl/english-words.txt?raw');
  return new Set(
    rawDictionary
      .split(/\r?\n/)
      .map(normalizeEnglishWord)
      .filter(Boolean),
  );
}

export async function isKnownEnglishWord(word: string): Promise<boolean> {
  dictionaryPromise ??= loadDictionary();
  const dictionary = await dictionaryPromise;
  // Google Translate exports phrases as well as single words. A phrase or
  // compound is valid when every lexical component exists in the dictionary.
  // This accepts entries such as "compelling reason" and "low-key" while an
  // unknown component still causes the confirmation warning.
  return isKnownEnglishTerm(dictionary, word);
}
