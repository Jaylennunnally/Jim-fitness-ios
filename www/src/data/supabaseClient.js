import { createClient } from '@supabase/supabase-js';
import { assertBrowserKey, assertSecretKey } from './keys.js';

export function validSupabaseUrl(url) {
  try {
    const parsed = new URL(String(url || '').trim());
    if (parsed.protocol === 'https:') return true;
    const local = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    return parsed.protocol === 'http:' && local;
  } catch {
    return false;
  }
}

// role: 'browser' (publishable / anon) or 'secret' (import script only).
export function createSupabaseClient(url, key, { role = 'browser' } = {}) {
  const projectUrl = String(url || '').trim().replace(/\/$/, '');
  if (!validSupabaseUrl(projectUrl)) {
    throw new Error('The Supabase URL should look like https://YOUR_PROJECT.supabase.co');
  }
  if (role === 'secret') assertSecretKey(key);
  else assertBrowserKey(key);
  const secret = role === 'secret';
  return createClient(projectUrl, String(key).trim(), {
    auth: {
      persistSession: !secret,
      autoRefreshToken: !secret,
      detectSessionInUrl: !secret,
      // Email links open in Safari, which does not share storage with WKWebView, so PKCE would strand users.
      flowType: 'implicit'
    }
  });
}
