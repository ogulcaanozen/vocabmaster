import { create } from 'zustand';
import { synchronizeCloud, type CloudSyncSummary } from '../lib/cloudSync';
import { useLanguageStore } from './languageStore';
import { useWordStore } from './wordStore';
import { useDeckStore } from './deckStore';

export type CloudSyncStatus = 'idle' | 'syncing' | 'success' | 'error';

interface CloudSyncState {
  status: CloudSyncStatus;
  lastSyncedAt: string | null;
  summary: CloudSyncSummary | null;
  error: string | null;
  syncNow: (userId: string) => Promise<void>;
  clearError: () => void;
}

const JWT_CLOCK_RETRY_DELAYS_MS = [1_200, 3_500, 8_000];

function isJwtIssuedInFutureError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes('JWT issued at future') || message.includes('PGRST303');
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function synchronizeWithClockSkewRetry(userId: string): Promise<CloudSyncSummary> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await synchronizeCloud(userId);
    } catch (error) {
      if (!isJwtIssuedInFutureError(error) || attempt >= JWT_CLOCK_RETRY_DELAYS_MS.length) {
        if (isJwtIssuedInFutureError(error)) {
          throw new Error(
            'Supabase is temporarily rejecting fresh sessions because its Data API clock is behind '
            + 'its Auth service. VocabMaster retried automatically; choose Sync now again in a minute. '
            + 'Your local data is safe and remains available offline.',
          );
        }
        throw error;
      }
      const jitter = Math.floor(Math.random() * 500);
      await wait(JWT_CLOCK_RETRY_DELAYS_MS[attempt] + jitter);
    }
  }
}

export const useCloudSyncStore = create<CloudSyncState>((set, get) => ({
  status: 'idle',
  lastSyncedAt: null,
  summary: null,
  error: null,

  syncNow: async (userId) => {
    if (get().status === 'syncing') return;
    set({ status: 'syncing', error: null });
    try {
      const summary = await synchronizeWithClockSkewRetry(userId);
      await useLanguageStore.getState().loadPair();
      await useWordStore.getState().fetchWords();
      await useDeckStore.getState().loadDecks();
      set({
        status: 'success',
        lastSyncedAt: new Date().toISOString(),
        summary,
        error: null,
      });
    } catch (error) {
      set({
        status: 'error',
        error: error instanceof Error ? error.message : String(error),
      });
    }
  },

  clearError: () => set({ error: null, status: 'idle' }),
}));
