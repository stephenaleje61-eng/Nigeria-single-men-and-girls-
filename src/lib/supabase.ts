import { createClient } from '@supabase/supabase-js';

// Public browser-safe defaults used only if Netlify/host env vars are not injected at build time.
// Never place secret or service_role keys here.
const DEFAULT_SUPABASE_URL = 'https://sdvgwwstkvhokvbxkknr.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_HEhOTM7MKD1oo5i5K5-jGg_N8j4CFqc';

const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const envKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() ||
  (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() ||
  '';

export const supabaseUrl = (envUrl || DEFAULT_SUPABASE_URL).replace(/\/+$/, '');
export const supabaseKey = envKey || DEFAULT_SUPABASE_PUBLISHABLE_KEY;

export const isUsingEnvConfig = Boolean(envUrl && envKey);
export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

export const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export const SUPABASE_BUCKETS = {
  avatars: 'avatars',
  posts: 'posts',
  marketplace: 'marketplace',
  agents: 'agents',
  messages: 'messages',
} as const;

export type SupabaseConnectionCode =
  | 'checking'
  | 'ok'
  | 'schema_missing'
  | 'invalid_key'
  | 'network_error'
  | 'missing_config';

export function formatFriendlySupabaseError(err: unknown): string {
  const raw =
    typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err
        ? String((err as { message: unknown }).message)
        : 'An unexpected error occurred.';
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';
  const status =
    err && typeof err === 'object' && 'status' in err ? Number((err as { status: unknown }).status) : 0;

  const lower = raw.toLowerCase();

  if (
    lower.includes('invalid api key') ||
    lower.includes('unauthorized_invalid_api_key') ||
    lower.includes('invalid compact jws') ||
    (status === 401 && lower.includes('api key'))
  ) {
    return 'Supabase rejected your API key (Invalid API key). Copy the active Publishable or anon key from Supabase Dashboard → Project Settings → API Keys and update VITE_SUPABASE_ANON_KEY.';
  }
  if (code === 'PGRST205' || lower.includes('could not find the table') || (lower.includes('relation') && lower.includes('does not exist'))) {
    return 'Database tables are not set up yet. Please run supabase/schema.sql in your Supabase Dashboard SQL Editor.';
  }
  if (lower.includes('bucket not found')) {
    return 'Storage bucket is not created yet. Please run supabase/schema.sql in your Supabase Dashboard SQL Editor.';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email address before signing in. Check your inbox (and spam folder).';
  }
  if (lower.includes('signups not allowed') || lower.includes('email signups are disabled')) {
    return 'Email sign-up is currently disabled in your Supabase project. Enable Email provider in Supabase Dashboard → Authentication → Providers.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'An account with this email already exists. Please sign in instead.';
  }
  if (lower.includes('password should be at least')) {
    return 'Password must be at least 6 characters long.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (lower.includes('row-level security') || code === '42501') {
    return 'Permission denied by database security policy. Please ensure you are signed in and that supabase/schema.sql policies are applied.';
  }
  if (code === '23505' || lower.includes('duplicate key')) {
    if (lower.includes('username')) {
      return 'That username is already taken. Please choose another.';
    }
    return 'This record already exists.';
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('network request failed')) {
    return `Could not reach Supabase at ${supabaseUrl}. Check that the project is active (not paused) and that your internet connection allows access to *.supabase.co.`;
  }
  if (lower.includes('jwt expired')) {
    return 'Your session expired. Please sign in again.';
  }
  return raw;
}

export async function testSupabaseConnection(): Promise<{
  code: SupabaseConnectionCode;
  authOk: boolean;
  schemaReady: boolean;
  message: string;
}> {
  if (!isSupabaseConfigured) {
    return {
      code: 'missing_config',
      authOk: false,
      schemaReady: false,
      message: 'Supabase URL or API key is missing. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
    };
  }

  try {
    const healthRes = await fetch(`${supabaseUrl}/auth/v1/health`, {
      headers: {
        apikey: supabaseKey,
      },
    });

    if (healthRes.status === 401) {
      let detail = 'Invalid API key';
      try {
        const body = (await healthRes.json()) as { message?: string };
        if (body.message) detail = body.message;
      } catch {
        // keep default detail
      }
      return {
        code: 'invalid_key',
        authOk: false,
        schemaReady: false,
        message: formatFriendlySupabaseError({ message: detail, status: 401 }),
      };
    }

    const authOk = healthRes.ok;
    const { error } = await supabase.from('profiles').select('id').limit(1);

    if (error) {
      if (error.message.toLowerCase().includes('invalid api key')) {
        return {
          code: 'invalid_key',
          authOk: false,
          schemaReady: false,
          message: formatFriendlySupabaseError(error),
        };
      }
      if (isSchemaMissingError(error)) {
        return {
          code: 'schema_missing',
          authOk,
          schemaReady: false,
          message: 'Supabase Auth is reachable, but database tables have not been created yet. Run supabase/schema.sql in Supabase Dashboard → SQL Editor.',
        };
      }
      return {
        code: 'network_error',
        authOk,
        schemaReady: false,
        message: formatFriendlySupabaseError(error),
      };
    }

    return {
      code: 'ok',
      authOk: true,
      schemaReady: true,
      message: 'Connected to Supabase.',
    };
  } catch (err) {
    return {
      code: 'network_error',
      authOk: false,
      schemaReady: false,
      message: formatFriendlySupabaseError(err),
    };
  }
}

export function isSchemaMissingError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = 'code' in err ? String((err as { code: unknown }).code) : '';
  const msg = 'message' in err ? String((err as { message: unknown }).message).toLowerCase() : '';
  return (
    code === 'PGRST205' ||
    msg.includes('could not find the table') ||
    (msg.includes('relation') && msg.includes('does not exist'))
  );
}
