import { withSupabase } from 'npm:@supabase/server@^1';

interface LoginRequest {
  identifier?: unknown;
  password?: unknown;
}

const USERNAME_PATTERN = /^[a-z][a-z0-9_]{2,23}$/;
const INVALID_CREDENTIALS = 'Invalid email/username or password.';

export default {
  fetch: withSupabase({ auth: 'publishable' }, async (request, context) => {
    if (request.method !== 'POST') {
      return Response.json({ error: 'Method not allowed.' }, { status: 405 });
    }

    let body: LoginRequest;
    try {
      body = await request.json() as LoginRequest;
    } catch {
      return Response.json({ error: INVALID_CREDENTIALS });
    }

    const identifier = typeof body.identifier === 'string'
      ? body.identifier.trim().toLowerCase()
      : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!USERNAME_PATTERN.test(identifier) || password.length < 6 || password.length > 256) {
      return Response.json({ error: INVALID_CREDENTIALS });
    }

    const { data: profile, error: profileError } = await context.supabaseAdmin
      .from('profiles')
      .select('user_id')
      .eq('username', identifier)
      .maybeSingle();
    if (profileError) {
      console.error('Username lookup failed:', profileError.code);
      return Response.json({ error: 'Username sign-in is temporarily unavailable.' }, { status: 503 });
    }
    if (!profile?.user_id) return Response.json({ error: INVALID_CREDENTIALS });

    const { data: userData, error: userError } = await context.supabaseAdmin.auth.admin
      .getUserById(profile.user_id);
    const email = userData.user?.email;
    if (userError || !email) return Response.json({ error: INVALID_CREDENTIALS });

    const { data, error } = await context.supabase.auth.signInWithPassword({
      email,
      password,
    });
    if (error || !data.session) return Response.json({ error: INVALID_CREDENTIALS });

    return Response.json({
      access_token: data.session.access_token,
      refresh_token: data.session.refresh_token,
    });
  }),
};
