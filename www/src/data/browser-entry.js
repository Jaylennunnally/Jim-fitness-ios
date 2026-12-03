// Browser entry. Bundled to src/data/jim-data.js for the static site.
// The secret key is refused here. The phone only gets the publishable / anon key.
import { createSupabaseClient } from './supabaseClient.js';
import { createRepository } from './repository.js';

let client = null;

function vite(name) {
  try {
    const env = import.meta.env;
    return env && env[name] ? String(env[name]) : '';
  } catch {
    return '';
  }
}

export function readConfig() {
  let storedUrl = '';
  let storedKey = '';
  try {
    storedUrl = localStorage.getItem('jim_supabase_url') || '';
    storedKey = localStorage.getItem('jim_supabase_anon_key') || '';
  } catch {
    storedUrl = '';
    storedKey = '';
  }
  return {
    url: (storedUrl || vite('VITE_SUPABASE_URL')).trim(),
    anonKey: (storedKey || vite('VITE_SUPABASE_ANON_KEY')).trim()
  };
}

function getClient() {
  if (client) return client;
  const config = readConfig();
  if (!config.url || !config.anonKey) return null;
  client = createSupabaseClient(config.url, config.anonKey, { role: 'browser' });
  return client;
}

export async function signIn({ url, anonKey, email, password }) {
  const projectUrl = String(url || '').trim();
  const key = String(anonKey || '').trim();
  try {
    localStorage.setItem('jim_supabase_url', projectUrl);
    localStorage.setItem('jim_supabase_anon_key', key);
    if (email) localStorage.setItem('jim_supabase_email', String(email).trim());
  } catch {
    // Private mode can block storage. The client below still uses the values.
  }
  client = createSupabaseClient(projectUrl, key, { role: 'browser' });
  const { data, error } = await client.auth.signInWithPassword({
    email: String(email || '').trim(),
    password: String(password || '')
  });
  if (error) throw new Error(error.message);
  return data.session;
}

export async function signOut() {
  if (!client) getClient();
  if (client) await client.auth.signOut();
  client = null;
}

export async function userId() {
  const current = getClient();
  if (!current) return '';
  const { data, error } = await current.auth.getSession();
  if (error || !data.session || !data.session.user) return '';
  return data.session.user.id;
}

export async function hasSession() {
  const current = getClient();
  if (!current) return false;
  const { data, error } = await current.auth.getSession();
  if (error) return false;
  return !!(data.session && data.session.user);
}

export async function query(extra) {
  const current = getClient();
  if (!current) throw new Error('Add your Supabase project URL and publishable key first.');
  const repo = createRepository(current);
  if (extra && typeof extra === 'object') return repo.mutate(extra);
  return repo.handle(extra);
}

export async function searchFoods(queryText, history) {
  const current = getClient();
  if (!current) throw new Error('Add your Supabase project URL and publishable key first.');
  const { data, error } = await current.functions.invoke('food-search', {
    body: {
      query: String(queryText || '').slice(0, 80),
      history: Array.isArray(history) ? history.slice(0, 40) : []
    }
  });
  if (error) {
    let message = error.message || 'Food search failed';
    try {
      if (error.context && typeof error.context.json === 'function') {
        const body = await error.context.json();
        if (body && body.error) message = String(body.error);
      }
    } catch {
      // Keep the client message. It does not include API keys.
    }
    throw new Error(message);
  }
  if (!data || data.error) throw new Error((data && data.error) || 'Food search failed');
  return data;
}
