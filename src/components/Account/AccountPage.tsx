import { useState, type FormEvent } from 'react';
import { useAuthStore } from '../../stores/authStore';
import { useCloudSyncStore } from '../../stores/cloudSyncStore';

type AuthMode = 'sign_in' | 'sign_up';

function formatSyncTime(value: string | null): string {
  if (!value) return 'Not synced yet';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}
export function AccountPage() {
  const [mode, setMode] = useState<AuthMode>('sign_in');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [claimInput, setClaimInput] = useState('');
  const [password, setPassword] = useState('');
  const user = useAuthStore((state) => state.user);
  const username = useAuthStore((state) => state.username);
  const authLoading = useAuthStore((state) => state.loading);
  const profileLoading = useAuthStore((state) => state.profileLoading);
  const authError = useAuthStore((state) => state.error);
  const usernameError = useAuthStore((state) => state.usernameError);
  const authMessage = useAuthStore((state) => state.message);
  const signIn = useAuthStore((state) => state.signIn);
  const signUp = useAuthStore((state) => state.signUp);
  const signOut = useAuthStore((state) => state.signOut);
  const claimUsername = useAuthStore((state) => state.claimUsername);
  const clearFeedback = useAuthStore((state) => state.clearFeedback);
  const syncStatus = useCloudSyncStore((state) => state.status);
  const syncError = useCloudSyncStore((state) => state.error);
  const lastSyncedAt = useCloudSyncStore((state) => state.lastSyncedAt);
  const summary = useCloudSyncStore((state) => state.summary);
  const syncNow = useCloudSyncStore((state) => state.syncNow);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (password.length < 6) return;
    if (mode === 'sign_in') {
      if (loginIdentifier.trim()) await signIn(loginIdentifier, password);
    } else if (email.trim() && usernameInput.trim()) {
      await signUp(email, password, usernameInput);
    }
  };

  const submitClaim = async (event: FormEvent) => {
    event.preventDefault();
    if (await claimUsername(claimInput)) setClaimInput('');
  };

  const selectMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setPassword('');
    clearFeedback();
  };

  if (user) {
    return (
      <div className="mx-auto max-w-3xl p-8">
        <h2 className="mb-2 text-2xl font-bold text-text">Account & cloud sync</h2>
        <p className="mb-7 text-sm text-text-muted">
          Your local SQLite library remains usable offline. Supabase keeps a private copy for this account
          and merges changes when a connection is available.
        </p>

        <section className="rounded-xl border border-surface-lighter bg-surface p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-text-dim">Signed in as</div>
              <div className="mt-1 font-medium text-text">
                {username ? `@${username}` : user.email}
              </div>
              {username && <div className="mt-0.5 text-xs text-text-dim">{user.email}</div>}
              <div className="mt-3 text-xs text-text-muted">Last successful sync: {formatSyncTime(lastSyncedAt)}</div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => void syncNow(user.id)}
                disabled={syncStatus === 'syncing'}
                className="cursor-pointer rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-60"
              >
                {syncStatus === 'syncing' ? 'Syncing…' : 'Sync now'}
              </button>
              <button
                type="button"
                onClick={() => void signOut()}
                disabled={authLoading}
                className="cursor-pointer rounded-lg border border-surface-lighter px-4 py-2 text-sm text-text-muted transition-colors hover:bg-surface-light hover:text-text disabled:opacity-60"
              >
                Sign out
              </button>
            </div>
          </div>

          {syncStatus === 'success' && summary && (
            <div className="mt-5 rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">
              Sync complete: {summary.uploaded} uploaded, {summary.downloaded} downloaded,
              {' '}{summary.deleted} cloud deletions applied.
            </div>
          )}
          {syncError && (
            <div className="mt-5 rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
              {syncError}
            </div>
          )}
        </section>

        {!profileLoading && !username && (
          <section className="mt-5 rounded-xl border border-primary/30 bg-primary/10 p-5">
            <h3 className="font-semibold text-text">Choose your unique username</h3>
            <p className="mt-1 text-sm text-text-muted">
              This account was created before usernames were introduced. Claim one to enable username sign-in.
            </p>
            <form onSubmit={(event) => void submitClaim(event)} className="mt-4 flex gap-3">
              <input
                type="text"
                value={claimInput}
                onChange={(event) => setClaimInput(event.target.value.toLocaleLowerCase('en-US'))}
                autoComplete="username"
                placeholder="username"
                minLength={3}
                maxLength={24}
                required
                className="min-w-0 flex-1 rounded-lg border border-surface-lighter bg-bg px-3 py-2 text-text outline-none focus:border-primary"
              />
              <button
                type="submit"
                disabled={profileLoading || !claimInput.trim()}
                className="cursor-pointer rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
              >
                Claim username
              </button>
            </form>
            <p className="mt-2 text-xs text-text-dim">
              3–24 characters. Start with a letter; use lowercase letters, numbers, and underscores.
            </p>
            {usernameError && <div className="mt-3 text-sm text-danger">{usernameError}</div>}
          </section>
        )}

        {profileLoading && !username && (
          <div className="mt-5 rounded-xl border border-surface-lighter bg-surface-light p-5 text-sm text-text-muted">
            Loading account profile…
          </div>
        )}

        {authMessage && (
          <div className="mt-5 rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">
            {authMessage}
          </div>
        )}

        <div className="mt-5 rounded-xl border border-surface-lighter bg-surface-light p-5 text-sm text-text-muted">
          <div className="mb-1 font-medium text-text">Account safety</div>
          This installation binds its local library to the first account that successfully syncs. Signing out
          does not erase local words, and another account cannot upload this library accidentally.
        </div>
      </div>
    );
  }

  const formReady = mode === 'sign_in'
    ? Boolean(loginIdentifier.trim()) && password.length >= 6
    : Boolean(email.trim() && usernameInput.trim()) && password.length >= 6;

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg p-8">
      <div className="w-full max-w-xl">
        <div className="mb-7 text-center">
          <h1 className="text-3xl font-bold tracking-tight text-primary-light">VocabMaster</h1>
          <h2 className="mt-4 text-2xl font-bold text-text">Sign in to continue</h2>
          <p className="mt-2 text-sm text-text-muted">
            Sign in or create an account to use your vocabulary library and keep progress synchronized.
          </p>
        </div>

        <section className="rounded-xl border border-surface-lighter bg-surface p-6">
        <div className="mb-6 grid grid-cols-2 rounded-lg bg-bg p-1">
          <button
            type="button"
            onClick={() => selectMode('sign_in')}
            className={`cursor-pointer rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              mode === 'sign_in' ? 'bg-primary text-white' : 'text-text-muted hover:text-text'
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => selectMode('sign_up')}
            className={`cursor-pointer rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              mode === 'sign_up' ? 'bg-primary text-white' : 'text-text-muted hover:text-text'
            }`}
          >
            Create account
          </button>
        </div>

        <form onSubmit={(event) => void submit(event)} className="space-y-4">
          {mode === 'sign_in' ? (
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-text">Email or username</span>
              <input
                type="text"
                value={loginIdentifier}
                onChange={(event) => setLoginIdentifier(event.target.value)}
                autoComplete="username"
                required
                className="w-full rounded-lg border border-surface-lighter bg-bg px-3 py-2.5 text-text outline-none transition-colors focus:border-primary"
              />
            </label>
          ) : (
            <>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-text">Username</span>
                <input
                  type="text"
                  value={usernameInput}
                  onChange={(event) => setUsernameInput(event.target.value.toLocaleLowerCase('en-US'))}
                  autoComplete="username"
                  minLength={3}
                  maxLength={24}
                  required
                  className="w-full rounded-lg border border-surface-lighter bg-bg px-3 py-2.5 text-text outline-none transition-colors focus:border-primary"
                />
                <span className="mt-1 block text-xs text-text-dim">
                  3–24 characters. Start with a letter; use lowercase letters, numbers, and underscores.
                </span>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-sm font-medium text-text">Email</span>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  required
                  className="w-full rounded-lg border border-surface-lighter bg-bg px-3 py-2.5 text-text outline-none transition-colors focus:border-primary"
                />
              </label>
            </>
          )}

          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-text">Password</span>
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === 'sign_in' ? 'current-password' : 'new-password'}
              minLength={6}
              required
              className="w-full rounded-lg border border-surface-lighter bg-bg px-3 py-2.5 text-text outline-none transition-colors focus:border-primary"
            />
            {mode === 'sign_up' && <span className="mt-1 block text-xs text-text-dim">At least 6 characters.</span>}
          </label>

          {authError && (
            <div className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
              {authError}
            </div>
          )}
          {authMessage && (
            <div className="rounded-lg border border-success/30 bg-success/10 px-4 py-3 text-sm text-success">
              {authMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={authLoading || !formReady}
            className="w-full cursor-pointer rounded-lg bg-primary px-4 py-2.5 font-medium text-white transition-colors hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-60"
          >
            {authLoading ? 'Please wait…' : mode === 'sign_in' ? 'Sign in' : 'Create account'}
          </button>
        </form>
        </section>
      </div>
    </div>
  );
}
