// Runs in the browser before the app finishes booting.
// On the default sheet backend this file does not load the Supabase client.
import { resolveDataBackend } from './backend.js';

function storedFlag() {
  try {
    return localStorage.getItem('jim_data_backend');
  } catch {
    return null;
  }
}

function viteFlag(name) {
  try {
    const env = import.meta.env;
    return env && env[name];
  } catch {
    return undefined;
  }
}

const backend = resolveDataBackend({
  stored: storedFlag(),
  vite: viteFlag('VITE_DATA_BACKEND')
});
window.JIM_DATA_BACKEND = backend;

async function install() {
  if (backend !== 'supabase') return;
  const useSource = Boolean(viteFlag('DEV'));
  const mod = await import(useSource ? './browser-entry.js' : './jim-data.js');
  window.jimSupabase = {
    signIn: mod.signIn,
    signOut: mod.signOut,
    hasSession: mod.hasSession,
    userId: mod.userId,
    searchFoods: mod.searchFoods
  };
  window.jimSupabaseApi = (extra, _conn, signal) => mod.query(extra, { signal });
}

install().catch(err => {
  window.JIM_DATA_ERROR = err;
}).finally(() => {
  if (typeof window.JIM_DATA_RESOLVE === 'function') window.JIM_DATA_RESOLVE();
});
