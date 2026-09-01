import type { Session, User } from '@supabase/supabase-js';
import { create } from 'zustand';
import { supabase } from '../lib/supabase';
import { normalizeUsername, usernameValidationError } from '../lib/usernames';

interface UsernameLoginResponse {
  access_token?: string;
  refresh_token?: string;
  error?: string;
}

interface AuthState {
  initialized: boolean;
  loading: boolean;
  profileLoading: boolean;
  user: User | null;
  username: string | null;
  error: string | null;
  usernameError: string | null;
  message: string | null;
  initialize: () => Promise<void>;
  loadUsername: () => Promise<void>;
  claimUsername: (username: string) => Promise<boolean>;
  signUp: (email: string, password: string, username: string) => Promise<boolean>;
  signIn: (identifier: string, password: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  clearFeedback: () => void;
}

let authListenerStarted = false;
const PROFILE_RETRY_DELAYS_MS = [1_200, 3_500];

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isJwtIssuedInFutureError(error: unknown): boolean {
  const message = errorMessage(error);
  return message.includes('JWT issued at future') || message.includes('PGRST303');
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function readUsername(userId: string): Promise<string | null> {
  for (let attempt = 0; ; attempt += 1) {
    const { data, error } = await supabase
      .from('profiles')
      .select('username')
      .eq('user_id', userId)
      .maybeSingle();
    if (!error) return typeof data?.username === 'string' ? data.username : null;
    if (!isJwtIssuedInFutureError(error) || attempt >= PROFILE_RETRY_DELAYS_MS.length) {
      throw error;
    }
    await wait(PROFILE_RETRY_DELAYS_MS[attempt]);
  }
}

async function requireAvailableUsername(value: string): Promise<string> {
  const validationError = usernameValidationError(value);
  if (validationError) throw new Error(validationError);
  const username = normalizeUsername(value);
  const { data, error } = await supabase.rpc('is_username_available', {
    candidate: username,
  });
  if (error) {
    if (error.code === 'PGRST202' || error.message.includes('schema cache')) {
      throw new Error('Username support is not installed in Supabase yet. Run the username migration first.');
    }
    throw error;
  }
  if (data !== true) throw new Error('That username is already taken.');
  return username;
}

async function installSession(data: UsernameLoginResponse): Promise<Session> {
  if (!data.access_token || !data.refresh_token) {
    throw new Error(data.error || 'Invalid email/username or password.');
  }
  const { data: sessionData, error } = await supabase.auth.setSession({
    access_token: data.access_token,
    refresh_token: data.refresh_token,
  });
  if (error || !sessionData.session) throw error ?? new Error('Could not start the signed-in session.');
  return sessionData.session;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  initialized: false,
  loading: false,
  profileLoading: false,
  user: null,
  username: null,
  error: null,
  usernameError: null,
  message: null,

  initialize: async () => {
    if (authListenerStarted) return;
    authListenerStarted = true;
    set({ loading: true, error: null });

    const { data, error } = await supabase.auth.getSession();
    if (error) {
      set({ initialized: true, loading: false, error: error.message });
    } else {
      const user = data.session?.user ?? null;
      set({ initialized: true, loading: false, user, username: null });
      if (user) void get().loadUsername();
    }

    supabase.auth.onAuthStateChange((_event, session) => {
      const user = session?.user ?? null;
      set({
        initialized: true,
        loading: false,
        user,
        username: user ? get().username : null,
        error: null,
      });
      if (user) void get().loadUsername();
    });
  },

  loadUsername: async () => {
    const user = get().user;
    if (!user) {
      set({ username: null, profileLoading: false, usernameError: null });
      return;
    }
    set({ profileLoading: true, usernameError: null });
    try {
      const username = await readUsername(user.id);
      if (get().user?.id === user.id) {
        set({ username, profileLoading: false });
      }
    } catch (error) {
      const message = errorMessage(error);
      const missingTable = message.includes('profiles') && (
        message.includes('schema cache') || message.includes('does not exist')
      );
      set({
        profileLoading: false,
        usernameError: missingTable
          ? 'Username support is not installed in Supabase yet.'
          : `Could not load username: ${message}`,
      });
    }
  },

  claimUsername: async (value) => {
    const user = get().user;
    if (!user) return false;
    set({ profileLoading: true, usernameError: null, message: null });
    try {
      const username = await requireAvailableUsername(value);
      const { error } = await supabase.from('profiles').insert({
        user_id: user.id,
        username,
      });
      if (error) {
        if (error.code === '23505') throw new Error('That username is already taken.');
        throw error;
      }
      // Metadata is display-only; the protected profile row remains the canonical username.
      await supabase.auth.updateUser({ data: { username } });
      set({
        username,
        profileLoading: false,
        usernameError: null,
        message: `Username @${username} is ready.`,
      });
      return true;
    } catch (error) {
      set({ profileLoading: false, usernameError: errorMessage(error) });
      return false;
    }
  },

  signUp: async (email, password, usernameValue) => {
    set({ loading: true, error: null, message: null });
    try {
      const username = await requireAvailableUsername(usernameValue);
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { username } },
      });
      if (error) throw error;
      set({
        loading: false,
        user: data.session?.user ?? null,
        username: data.session ? username : null,
        message: data.session
          ? 'Account created. Your local library is ready to sync.'
          : 'Account created. Check your email to confirm it, then sign in with your email or username.',
      });
      return true;
    } catch (error) {
      set({ loading: false, error: errorMessage(error) });
      return false;
    }
  },

  signIn: async (identifierValue, password) => {
    set({ loading: true, error: null, message: null });
    try {
      const identifier = identifierValue.trim();
      let user: User;
      if (identifier.includes('@')) {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: identifier,
          password,
        });
        if (error) throw error;
        user = data.user;
      } else {
        const validationError = usernameValidationError(identifier);
        if (validationError) throw new Error(validationError);
        const { data, error } = await supabase.functions.invoke<UsernameLoginResponse>(
          'username-login',
          { body: { identifier: normalizeUsername(identifier), password } },
        );
        if (error) {
          throw new Error('Username sign-in service is unavailable. You can still sign in with email.');
        }
        const session = await installSession(data ?? {});
        user = session.user;
      }
      set({ loading: false, user, message: 'Signed in successfully.' });
      void get().loadUsername();
      return true;
    } catch (error) {
      set({ loading: false, error: errorMessage(error) });
      return false;
    }
  },

  signOut: async () => {
    set({ loading: true, error: null, message: null });
    const { error } = await supabase.auth.signOut();
    if (error) {
      set({ loading: false, error: error.message });
      return;
    }
    set({
      loading: false,
      user: null,
      username: null,
      usernameError: null,
      message: 'Signed out. Local data remains available offline.',
    });
  },

  clearFeedback: () => set({ error: null, usernameError: null, message: null }),
}));
