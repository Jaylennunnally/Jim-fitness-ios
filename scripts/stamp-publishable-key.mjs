#!/usr/bin/env node
// Writes the publishable key into the quoted sb_publishable_UNSET placeholder.
// Same idea as Jim-fitness-pwa/scripts/stamp-publishable-key.mjs.
// Reads SUPABASE_PUBLISHABLE_KEY, then VITE_SUPABASE_PUBLISHABLE_KEY, then
// VITE_SUPABASE_ANON_KEY, from the environment or from .env.local (then .env).
// Never prints the key. Refuses a secret or service-role key. A missing key
// warns and continues so a phone upgrading from build 5 can keep its saved key.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { assertBrowserKey, keyKind } from '../www/src/data/keys.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SLOT = 'sb_publishable_UNSET';
const KEY_NAMES = ['SUPABASE_PUBLISHABLE_KEY', 'VITE_SUPABASE_PUBLISHABLE_KEY', 'VITE_SUPABASE_ANON_KEY'];
const targets = [
  'www/src/data/supabaseConfig.js',
  'www/src/data/jim-data.js',
  'ios/App/App/public/src/data/supabaseConfig.js',
  'ios/App/App/public/src/data/jim-data.js',
];

export function stampPublishableKey({ root: destRoot = root, env = process.env } = {}) {
  const values = { ...env };
  loadEnvFile(join(destRoot, '.env.local'), values);
  loadEnvFile(join(destRoot, '.env'), values);
  const key = String(KEY_NAMES.map((name) => values[name] || '').find((value) => String(value).trim()) || '').trim();
  if (!key || isPlaceholder(key)) {
    const warning = 'No publishable key found. Set SUPABASE_PUBLISHABLE_KEY in .env.local (sb_publishable_…) or in the environment. Continuing without stamping. Phones upgrading from build 5 keep their saved key. Fresh installs cannot sign in until a key is stamped.';
    return { ok: true, stamped: 0, warning };
  }
  const refusal = refusalReason(key);
  if (refusal) {
    return { ok: false, stamped: 0, error: refusal };
  }
  let stamped = 0;
  for (const rel of targets) {
    const file = join(destRoot, rel);
    if (!existsSync(file)) continue;
    const before = readFileSync(file, 'utf8');
    const after = replacePlaceholder(before, key);
    if (after == null || after === before) continue;
    writeFileSync(file, after);
    stamped += 1;
  }
  if (!stamped) {
    const warning = `Publishable key is set, but no ${SLOT} placeholder was found to update. Nothing was stamped.`;
    return { ok: true, stamped: 0, warning };
  }
  return { ok: true, stamped, message: `Stamped the publishable key into ${stamped} file${stamped === 1 ? '' : 's'}.` };
}

function isPlaceholder(key) {
  if (key === SLOT || key.endsWith('_UNSET')) return true;
  return keyKind(key) === 'placeholder';
}

function refusalReason(key) {
  if (/['"\\`]/.test(key) || /\s/.test(key)) {
    return 'Refusing to stamp this key. It contains a quote or whitespace.';
  }
  const kind = keyKind(key);
  if (kind === 'secret' || kind === 'service_role' || key.startsWith('sb_secret_')) {
    return 'Refusing to stamp a secret or service-role key. Use the publishable key (sb_publishable_…).';
  }
  if (!key.startsWith('sb_publishable_')) {
    return 'Refusing to stamp this key. The iOS shell only accepts a publishable key that starts with sb_publishable_.';
  }
  try {
    const browserKind = assertBrowserKey(key);
    if (browserKind !== 'publishable') {
      return 'Refusing to stamp this key. assertBrowserKey did not accept it as a publishable key.';
    }
  } catch (error) {
    return `Refusing to stamp this key. ${error instanceof Error ? error.message : 'assertBrowserKey rejected it.'}`;
  }
  return '';
}

function replacePlaceholder(before, key) {
  const markerSingle = `'${SLOT}'`;
  const markerDouble = `"${SLOT}"`;
  if (!before.includes(markerSingle) && !before.includes(markerDouble)) return null;
  const quote = before.includes(markerSingle) ? "'" : '"';
  return before.split(`${quote}${SLOT}${quote}`).join(`${quote}${key}${quote}`);
}

function loadEnvFile(path, values) {
  if (!existsSync(path)) return;
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!match || !KEY_NAMES.includes(match[1]) || values[match[1]]) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    values[match[1]] = value;
  }
}

const isDirect = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
export function reportStamp(result) {
  if (result.message) console.log(result.message);
  if (result.warning) console.warn(result.warning);
  if (result.error) console.error(result.error);
}

if (isDirect) {
  const result = stampPublishableKey({ root: resolve(process.argv[2] || root) });
  reportStamp(result);
  if (!result.ok) process.exit(1);
}
