// DATA_BACKEND / VITE_DATA_BACKEND. Supabase is the default. A saved sheet choice still selects the Google Sheet.

export function resolveDataBackend({ vite, stored } = {}) {
  const fromPhone = String(stored || '').trim().toLowerCase();
  if (fromPhone === 'supabase' || fromPhone === 'sheet') return fromPhone;
  const fromEnv = String(vite || '').trim().toLowerCase();
  if (fromEnv === 'sheet') return 'sheet';
  return 'supabase';
}
