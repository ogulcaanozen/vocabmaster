import { useEffect, useMemo, useState } from 'react';
import { getSetting, updateSetting } from '../../lib/database';
import { normalizeEnglishWord } from '../../lib/englishDictionary';
import { parseGoogleTranslations, type GoogleTranslation } from '../../lib/googleTranslate';
import {
  connectGoogle,
  disconnectGoogle,
  fetchGoogleSheet,
  getGoogleAuthStatus,
  listGoogleSheets,
  openGooglePage,
  type GoogleSheetFile,
} from '../../lib/tauriCommands';
import { useGoogleImportQueueStore } from '../../stores/googleImportQueueStore';
import { useWordStore } from '../../stores/wordStore';

const PAGE_SIZE = 5;
const SHEET_ID_SETTING = 'google_translation_sheet_id';

function normalizeSheetName(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('en-US');
}

function isLikelyTranslationSheet(sheet: GoogleSheetFile): boolean {
  const name = normalizeSheetName(sheet.name);
  return ['vocab', 'translation', 'phrasebook', 'kaydedilen', 'ceviri', 'kelime']
    .some((term) => name.includes(term));
}

async function readTranslations(spreadsheetId: string): Promise<GoogleTranslation[]> {
  const sheet = await fetchGoogleSheet(spreadsheetId);
  return await parseGoogleTranslations(sheet.values);
}

async function preferredSheet(
  sheets: GoogleSheetFile[],
  savedSheetId: string | null,
): Promise<{ sheet: GoogleSheetFile; translations: GoogleTranslation[] } | null> {
  const candidates = [
    sheets.find((sheet) => sheet.id === savedSheetId),
    ...sheets.filter(isLikelyTranslationSheet),
  ].filter((sheet): sheet is GoogleSheetFile => Boolean(sheet));
  const uniqueCandidates = candidates.filter(
    (sheet, index) => candidates.findIndex((candidate) => candidate.id === sheet.id) === index,
  );

  for (const sheet of uniqueCandidates) {
    try {
      const translations = await readTranslations(sheet.id);
      if (translations.length > 0) return { sheet, translations };
    } catch {
      // A single unreadable candidate should not prevent choosing another translation sheet.
    }
  }
  return null;
}

const FORMAT_ERROR =
  'This spreadsheet does not match the Google Translate export format. Expected: source language, target language, source text, and translated text in columns A–D.';

export function GoogleTranslatePage() {
  const [connected, setConnected] = useState(false);
  const [sheets, setSheets] = useState<GoogleSheetFile[]>([]);
  const [selectedSheetId, setSelectedSheetId] = useState('');
  const [translations, setTranslations] = useState<GoogleTranslation[]>([]);
  const [page, setPage] = useState(0);
  const [initializing, setInitializing] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { words, fetchWords } = useWordStore();
  const {
    queue: importQueue,
    active: activeImport,
    statusByKey,
    errorByKey,
    allowUnknownByKey,
    enqueueTranslation,
  } = useGoogleImportQueueStore();

  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        const [savedSheetId, authStatus] = await Promise.all([
          getSetting(SHEET_ID_SETTING),
          getGoogleAuthStatus(),
          fetchWords(),
        ]);
        if (!active) return;
        setConnected(authStatus.connected);

        if (authStatus.connected) {
          const availableSheets = await listGoogleSheets();
          if (!active) return;
          setSheets(availableSheets);
          const selected = await preferredSheet(availableSheets, savedSheetId);
          if (!active) return;
          if (selected) {
            setSelectedSheetId(selected.sheet.id);
            setTranslations(selected.translations);
            await updateSetting(SHEET_ID_SETTING, selected.sheet.id);
          } else {
            setSelectedSheetId('');
            setTranslations([]);
          }
        }
      } catch (caught) {
        if (active) setError(String(caught));
      } finally {
        if (active) setInitializing(false);
      }
    }

    void initialize();
    return () => {
      active = false;
    };
  }, [fetchWords]);

  const savedWords = useMemo(
    () => new Set(words.map((word) => normalizeEnglishWord(word.word))),
    [words],
  );
  const pageCount = Math.max(1, Math.ceil(translations.length / PAGE_SIZE));
  const visibleTranslations = translations.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const likelySheets = sheets.filter(isLikelyTranslationSheet);
  const otherSheets = sheets.filter((sheet) => !isLikelyTranslationSheet(sheet));

  const handleConnect = async () => {
    setConnecting(true);
    setError(null);
    try {
      await connectGoogle();
      setConnected(true);
      const availableSheets = await listGoogleSheets();
      setSheets(availableSheets);
      const selected = await preferredSheet(availableSheets, null);
      if (selected) {
        setSelectedSheetId(selected.sheet.id);
        await updateSetting(SHEET_ID_SETTING, selected.sheet.id);
        setTranslations(selected.translations);
      } else {
        setSelectedSheetId('');
        setTranslations([]);
      }
    } catch (caught) {
      setError(String(caught));
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    setError(null);
    try {
      await disconnectGoogle();
      setConnected(false);
      setSheets([]);
      setTranslations([]);
      setSelectedSheetId('');
      setPage(0);
    } catch (caught) {
      setError(String(caught));
    }
  };

  const handleSelectSheet = async (spreadsheetId: string) => {
    setSelectedSheetId(spreadsheetId);
    setSyncing(true);
    setError(null);
    try {
      const imported = await readTranslations(spreadsheetId);
      setTranslations(imported);
      setPage(0);
      if (imported.length === 0) {
        setError(FORMAT_ERROR);
        return;
      }
      await updateSetting(SHEET_ID_SETTING, spreadsheetId);
    } catch (caught) {
      setError(String(caught));
    } finally {
      setSyncing(false);
    }
  };

  const handleRefresh = async () => {
    if (!selectedSheetId) return;
    setSyncing(true);
    setError(null);
    try {
      const availableSheets = await listGoogleSheets();
      setSheets(availableSheets);
      const imported = await readTranslations(selectedSheetId);
      setTranslations(imported);
      setPage(0);
      if (imported.length === 0) setError(FORMAT_ERROR);
    } catch (caught) {
      setError(String(caught));
    } finally {
      setSyncing(false);
    }
  };

  const handleAdd = (translation: GoogleTranslation) => {
    if (!translation.englishText) return;
    const key = normalizeEnglishWord(translation.englishText);
    const status = statusByKey[key];
    const allowUnknown = status === 'needs_confirmation'
      || (status === 'failed' && allowUnknownByKey[key] === true);
    enqueueTranslation(translation, allowUnknown);
  };

  if (initializing) {
    return <div className="p-8 text-text-dim">Loading Google Translate import…</div>;
  }

  return (
    <div className="p-8 max-w-4xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold mb-1">Google Translate</h2>
          <p className="text-text-dim text-sm">
            Import words from the Google Sheet created by Translate’s “Export to Google Sheets” action.
          </p>
        </div>
        {connected && (
          <span className="rounded-full bg-success/15 px-3 py-1 text-xs font-medium text-success">
            Google connected
          </span>
        )}
      </div>

      {!connected ? (
        <section className="rounded-xl border border-surface-lighter bg-surface p-5 space-y-4">
          <div>
            <h3 className="font-semibold text-text">Connect your Google account</h3>
            <p className="mt-1 text-sm text-text-muted">
              Your browser will open for Google sign-in. VocabMaster requests read-only access to
              find and import your exported translation spreadsheet.
            </p>
          </div>
          <button
            type="button"
            onClick={handleConnect}
            disabled={connecting}
            className="rounded-lg bg-primary px-5 py-2.5 font-medium text-white hover:bg-primary-dark disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {connecting ? 'Waiting for Google…' : 'Sign in with Google'}
          </button>
        </section>
      ) : (
        <>
          <section className="rounded-xl border border-surface-lighter bg-surface p-5 space-y-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-64 flex-1">
                <span className="mb-1.5 block text-sm text-text-muted">Translation spreadsheet</span>
                <select
                  value={selectedSheetId}
                  onChange={(event) => handleSelectSheet(event.target.value)}
                  disabled={syncing || sheets.length === 0}
                  className="w-full rounded-lg border border-surface-lighter bg-surface-light px-3 py-2.5 text-text focus:border-primary focus:outline-none"
                >
                  <option value="">
                    {sheets.length === 0 ? 'No Google Sheets found' : 'Select a translation spreadsheet…'}
                  </option>
                  {likelySheets.length > 0 && (
                    <optgroup label="Likely translation sheets">
                      {likelySheets.map((sheet) => (
                        <option key={sheet.id} value={sheet.id}>{sheet.name}</option>
                      ))}
                    </optgroup>
                  )}
                  {otherSheets.length > 0 && (
                    <optgroup label="Other spreadsheets">
                      {otherSheets.map((sheet) => (
                        <option key={sheet.id} value={sheet.id}>{sheet.name}</option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </label>
              <button
                type="button"
                onClick={handleRefresh}
                disabled={syncing || !selectedSheetId}
                className="rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-primary-dark disabled:opacity-50 cursor-pointer"
              >
                {syncing ? 'Refreshing…' : 'Refresh'}
              </button>
              <button
                type="button"
                onClick={() => openGooglePage('translate')}
                className="rounded-lg border border-surface-lighter px-4 py-2.5 text-sm text-text-muted hover:text-text cursor-pointer"
              >
                Open Google Translate
              </button>
              <button
                type="button"
                onClick={handleDisconnect}
                className="rounded-lg px-3 py-2.5 text-sm text-danger hover:bg-danger/10 cursor-pointer"
              >
                Disconnect
              </button>
            </div>
            {sheets.length === 0 && (
              <p className="text-sm text-warning">
                No spreadsheet was found. In Google Translate, open Saved and choose “Export to Google Sheets”, then refresh here.
              </p>
            )}
          </section>

          {(activeImport || importQueue.length > 0) && (
            <section className="rounded-xl border border-primary/30 bg-primary/10 p-4">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-primary-light">Import queue</h3>
                <span className="text-xs text-text-muted">
                  {importQueue.length + (activeImport ? 1 : 0)} remaining
                </span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {activeImport && (
                  <span className="rounded-full bg-primary px-3 py-1 text-xs text-white">
                    Adding “{activeImport.word}”…
                  </span>
                )}
                {importQueue.slice(0, 4).map((item) => (
                  <span
                    key={item.key}
                    className="rounded-full bg-surface-light px-3 py-1 text-xs text-text-muted"
                  >
                    Queued: “{item.word}”
                  </span>
                ))}
                {importQueue.length > 4 && (
                  <span className="px-2 py-1 text-xs text-text-dim">
                    +{importQueue.length - 4} more
                  </span>
                )}
              </div>
            </section>
          )}

          {translations.length > 0 ? (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm text-text-muted">
                  {translations.length} saved translation{translations.length === 1 ? '' : 's'}
                </p>
                <p className="text-xs text-text-dim">Page {page + 1} of {pageCount}</p>
              </div>

              {visibleTranslations.map((translation) => {
                const alreadySaved = translation.englishText
                  ? savedWords.has(normalizeEnglishWord(translation.englishText))
                  : false;
                const wordKey = translation.englishText
                  ? normalizeEnglishWord(translation.englishText)
                  : '';
                const importStatus = wordKey ? statusByKey[wordKey] : undefined;
                const needsConfirmation = importStatus === 'needs_confirmation';
                const isPending = importStatus === 'queued' || importStatus === 'adding';
                const importError = wordKey ? errorByKey[wordKey] : undefined;
                return (
                  <article key={translation.id} className="rounded-xl bg-surface-light p-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-xs text-text-dim">
                          <span>{translation.sourceLanguage || 'Source'}</span>
                          <span>→</span>
                          <span>{translation.targetLanguage || 'Translation'}</span>
                        </div>
                        <p className="mt-1 font-semibold text-text">{translation.sourceText}</p>
                        <p className="mt-0.5 text-sm text-text-muted">{translation.translatedText}</p>
                      </div>

                      {alreadySaved ? (
                        <span className="shrink-0 rounded-lg bg-success/15 px-3 py-2 text-xs font-medium text-success">
                          Already in your vocabulary
                        </span>
                      ) : translation.englishText ? (
                        <button
                          type="button"
                          onClick={() => handleAdd(translation)}
                          disabled={isPending}
                          className={`shrink-0 rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50 cursor-pointer ${
                            needsConfirmation
                              ? 'bg-warning text-bg hover:brightness-110'
                              : importStatus === 'failed'
                                ? 'bg-danger text-white hover:brightness-110'
                              : 'bg-primary text-white hover:bg-primary-dark'
                          }`}
                        >
                          {importStatus === 'adding'
                            ? 'Adding…'
                            : importStatus === 'queued'
                              ? 'Queued'
                            : needsConfirmation
                              ? 'Add anyway'
                              : importStatus === 'failed'
                                ? 'Retry'
                              : `Add “${translation.englishText}”`}
                        </button>
                      ) : (
                        <span className="max-w-48 text-right text-xs text-warning">
                          Could not identify which side is English
                        </span>
                      )}
                    </div>
                    {needsConfirmation && (
                      <p className="mt-3 text-xs text-warning">
                        This term is not in the offline dictionary. Click “Add anyway” to confirm it.
                      </p>
                    )}
                    {importStatus === 'failed' && importError && (
                      <p className="mt-3 text-xs text-danger">{importError}</p>
                    )}
                  </article>
                );
              })}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.max(0, current - 1))}
                  disabled={page === 0}
                  className="rounded-lg border border-surface-lighter px-4 py-2 text-sm text-text-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => setPage((current) => Math.min(pageCount - 1, current + 1))}
                  disabled={page >= pageCount - 1}
                  className="rounded-lg border border-surface-lighter px-4 py-2 text-sm text-text-muted hover:text-text disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                >
                  Next
                </button>
              </div>
            </section>
          ) : selectedSheetId && !syncing ? (
            <div className="rounded-xl border border-dashed border-surface-lighter py-12 text-center text-text-dim">
              No English translation rows matching the four-column export format were found.
            </div>
          ) : null}
        </>
      )}

      {error && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
