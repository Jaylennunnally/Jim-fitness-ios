// DATA_BACKEND / VITE_DATA_BACKEND. Anything other than "supabase" is the sheet.

export function resolveDataBackend({ vite, stored } = {}) {
  const fromPhone = String(stored || '').trim().toLowerCase();
  if (fromPhone === 'supabase' || fromPhone === 'sheet') return fromPhone;
  const fromEnv = String(vite || '').trim().toLowerCase();
  if (fromEnv === 'supabase') return 'supabase';
  return 'sheet';
}
