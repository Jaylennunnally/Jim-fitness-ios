// Classifies Supabase keys without logging them.
// Publishable / anon keys are safe in the browser because Row Level Security
// limits what they can see. Secret / service_role keys bypass those rules.

function decodeBase64Url(segment) {
  const pad = String(segment || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = pad + '='.repeat((4 - (pad.length % 4)) % 4);
  const text = atob(padded);
  return JSON.parse(text);
}

export function jwtPayload(key) {
  const parts = String(key || '').split('.');
  if (parts.length < 3 || !parts[1]) return null;
  try {
    return decodeBase64Url(parts[1]);
  } catch {
    return null;
  }
}

export function keyKind(key) {
  const value = String(key || '').trim();
  if (!value || /your[-_]|YOUR_|CHANGE-ME|placeholder/i.test(value)) return 'placeholder';
  if (value.startsWith('sb_publishable_')) return 'publishable';
  if (value.startsWith('sb_secret_')) return 'secret';
  const payload = jwtPayload(value);
  if (payload && payload.role === 'service_role') return 'service_role';
  if (payload && payload.role === 'anon') return 'anon';
  return 'unknown';
}

export function assertBrowserKey(key) {
  const kind = keyKind(key);
  if (kind === 'publishable' || kind === 'anon') return kind;
  if (kind === 'secret' || kind === 'service_role') {
    throw new Error('That is the secret key. The phone uses the publishable (anon) key. The secret key stays on your computer.');
  }
  throw new Error('That key does not look like a Supabase publishable or anon key.');
}

export function assertSecretKey(key) {
  const kind = keyKind(key);
  if (kind === 'secret' || kind === 'service_role') return kind;
  if (kind === 'publishable' || kind === 'anon') {
    throw new Error('That is the public key. The import needs the secret key from Project Settings → API Keys.');
  }
  throw new Error('That key does not look like a Supabase secret or service_role key.');
}

export function scrub(message, secrets) {
  let text = String(message == null ? '' : message);
  for (const secret of secrets || []) {
    if (secret && String(secret).length > 4) text = text.split(String(secret)).join('[redacted]');
  }
  return text;
}
