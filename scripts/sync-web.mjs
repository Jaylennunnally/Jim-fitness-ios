#!/usr/bin/env node
/**
 * Pull the JIM PWA web shell into www/ (Capacitor webDir).
 *
 * Source: https://github.com/Jaylennunnally/Jim-fitness-pwa
 * Branch: main, or PWA_REF. Repo URL override: PWA_REPO.
 *
 * Copies the static app only (not apps-script, supabase functions, README, or CI).
 * The root shell list is required. index.html, app.js, sw.js, and the modules
 * they import (including src/data/) are copied too.
 * Re-applies the iOS shell hooks in app.js / sw.js and keeps www/native.js.
 * The bundled phone defaults to Supabase. A one-time migration moves a saved
 * Google Sheet choice onto Supabase without deleting the sheet link, token,
 * or cached data. Choosing Google Sheet after that stays on the sheet.
 * After the copy, scripts/stamp-publishable-key.mjs writes SUPABASE_PUBLISHABLE_KEY
 * from .env.local into the sb_publishable_UNSET placeholder when a key is present.
 * A missing key warns and leaves the placeholder so build 5 phones keep their saved key.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, normalize, resolve } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { reportStamp, stampPublishableKey } from './stamp-publishable-key.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const www = join(root, 'www');
const ref = process.env.PWA_REF || 'main';
const repo = process.env.PWA_REPO || 'https://github.com/Jaylennunnally/Jim-fitness-pwa.git';
const rootFiles = [
  'index.html',
  'app.js',
  'sw.js',
  'manifest.json',
  'demo.html',
  'demo.js',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
];
const assetExt = new Set(['js', 'mjs', 'css', 'html', 'json', 'png', 'svg', 'webp', 'ico', 'woff', 'woff2']);

export function ensureImplicitFlowComment(source) {
  if (source.includes('WKWebView')) return source;
  const flow = /^([ \t]*)flowType:\s*(['"])implicit\2/m;
  const match = flow.exec(source);
  if (!match) return source;
  const pad = match[1];
  const comment = `${pad}// Email links open in Safari, which does not share storage with WKWebView, so PKCE would strand users.\n`;
  const prior = source.slice(0, match.index);
  const pwaNote = `${pad}// Email links open in Safari, which does not have the app's PKCE verifier.\n${pad}// Implicit puts the session in the link so the public site can finish it.\n`;
  if (prior.endsWith(pwaNote)) {
    return source.slice(0, match.index - pwaNote.length) + comment + source.slice(match.index);
  }
  return source.slice(0, match.index) + comment + source.slice(match.index);
}

function applyImplicitFlowComment(rel) {
  const file = join(root, rel);
  if (!existsSync(file)) return;
  const before = readFileSync(file, 'utf8');
  const after = ensureImplicitFlowComment(before);
  if (after !== before) writeFileSync(file, after);
}

const isDirect = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

function main() {
const dir = mkdtempSync(join(tmpdir(), 'jim-pwa-'));
try {
  execFileSync('git', ['clone', '--depth', '1', '--branch', ref, repo, dir], { stdio: 'inherit' });
  const sha = execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  for (const file of rootFiles) {
    if (!existsSync(join(dir, file))) {
      console.error(`PWA checkout is missing ${file}. Refusing to leave www/ half-updated.`);
      process.exit(1);
    }
  }
  const files = discoverAssets(dir, rootFiles);
  rmSync(join(www, 'src'), { recursive: true, force: true });
  for (const file of files) {
    if (isFinderDuplicate(file)) continue;
    const dest = join(www, file);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(join(dir, file), dest);
  }
  writeFileSync(join(www, 'app.js'), patchApp(readFileSync(join(www, 'app.js'), 'utf8'), sha));
  const shellFiles = [...files.filter((file) => file !== 'sw.js').sort(), 'native.js'];
  writeFileSync(join(www, 'sw.js'), patchServiceWorker(readFileSync(join(www, 'sw.js'), 'utf8'), sha, shellFiles));
  writeFileSync(join(www, 'index.html'), injectNativeScript(readFileSync(join(www, 'index.html'), 'utf8')));
  writeFileSync(join(www, 'src/data/backend.js'), patchBackend(readFileSync(join(www, 'src/data/backend.js'), 'utf8')));
  writeFileSync(join(www, 'index.html'), patchSupabaseDefault(readFileSync(join(www, 'index.html'), 'utf8')));
  applyImplicitFlowComment('www/src/data/supabaseClient.js');
  applyImplicitFlowComment('ios/App/App/public/src/data/supabaseClient.js');
  assertBundledApp(www);
  writeFileSync(join(www, 'PWA_SOURCE.json'), JSON.stringify({
    repo: 'https://github.com/Jaylennunnally/Jim-fitness-pwa',
    ref,
    sha,
    syncedAt: new Date().toISOString(),
    files,
    shellHooks: [
      'app.js calls window.jimNative.onExerciseChecked when an exercise is checked on',
      'app.js calls window.jimNative.onFoodData after a nutrition reload',
      'index.html loads native.js before app.js',
      'sw.js cache name and app.js SHELL_V are both jim-shell-v-ios-<sha>, shellToken matches that name, and the precache includes native.js plus every copied shell file except sw.js',
      'Supabase is the default. jim_backend_default_supabase migrates a saved Google Sheet choice once and does not delete jim_url, jim_key, or jim_data. Choosing Google Sheet after that stays on the sheet.',
    ],
  }, null, 2) + '\n');
  const stamped = stampPublishableKey({ root });
  reportStamp(stamped);
  if (!stamped.ok) {
    process.exitCode = 1;
    return;
  }
  console.log(`Synced PWA ${sha} (${ref}) into www/ (${files.length} files)`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
}

if (isDirect) main();

function isFinderDuplicate(rel) {
  const base = String(rel || '').split('/').pop();
  return / 2\./.test(base);
}

function discoverAssets(checkout, seeds) {
  const found = new Set();
  const queue = [...seeds];
  while (queue.length) {
    const rel = queue.shift();
    if (found.has(rel)) continue;
    const abs = join(checkout, rel);
    if (!existsSync(abs) || !statSync(abs).isFile()) {
      console.error(`PWA checkout is missing ${rel}. Refusing to leave www/ half-updated.`);
      process.exit(1);
    }
    if (isFinderDuplicate(rel)) {
      console.warn(`Skipping Finder duplicate ${rel}.`);
      continue;
    }
    found.add(rel);
    let text;
    try {
      text = readFileSync(abs, 'utf8');
    } catch {
      continue;
    }
    for (const spec of referencesIn(rel, text)) {
      const next = resolveRef(rel, spec);
      if (!next || found.has(next) || queue.includes(next)) continue;
      if (!existsSync(join(checkout, next))) {
        if (spec.startsWith('.')) {
          console.error(`PWA file ${rel} imports ${spec}, which is not in the checkout (${next}).`);
          process.exit(1);
        }
        continue;
      }
      queue.push(next);
    }
  }
  return [...found].sort();
}

function referencesIn(rel, text) {
  const refs = [];
  if (rel.endsWith('.html') || rel.endsWith('.css')) {
    for (const match of text.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) refs.push(match[1]);
    for (const match of text.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) refs.push(match[1]);
  }
  if (rel.endsWith('.json')) {
    try {
      const json = JSON.parse(text);
      for (const icon of json.icons || []) {
        if (icon && icon.src) refs.push(icon.src);
      }
    } catch {
      /* A non-manifest JSON file has no asset list. */
    }
  }
  if (rel.endsWith('.js') || rel.endsWith('.mjs')) {
    const code = stripJsComments(text);
    const shell = code.match(/SHELL\s*=\s*\[([^\]]*)\]/);
    if (shell) {
      for (const match of shell[1].matchAll(/["']([^"']+)["']/g)) refs.push(match[1]);
    }
    for (const match of code.matchAll(/\bfrom\s*["']([^"']+)["']/g)) refs.push(match[1]);
    for (const match of code.matchAll(/["'](\.\.?\/[^"']+)["']/g)) refs.push(match[1]);
    if (!text.startsWith('/* Generated')) {
      for (const match of code.matchAll(/["']([^"']+\.(?:js|mjs|css|html|json|png|svg|webp|ico|woff2?))["']/g)) {
        refs.push(match[1]);
      }
    }
  }
  return refs;
}

function resolveRef(fromRel, spec) {
  if (!spec) return null;
  let raw = String(spec).trim();
  if (!raw || raw === '.' || raw === './' || raw.startsWith('#') || raw.startsWith('@')) return null;
  if (raw.startsWith('data:') || raw.startsWith('blob:') || raw.startsWith('mailto:') || raw.startsWith('tel:') || raw.startsWith('javascript:')) return null;
  if (raw.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(raw)) return null;
  raw = raw.split('#')[0].split('?')[0];
  if (!raw || (!raw.startsWith('.') && !raw.startsWith('/') && !raw.startsWith('src/') && !/^[\w.-]+\.[a-z0-9]+$/i.test(raw))) return null;
  const rooted = raw.startsWith('/') || raw.startsWith('src/') || /^[\w.-]+\.[a-z0-9]+$/i.test(raw);
  const base = rooted ? raw.replace(/^\//, '') : join(dirname(fromRel), raw);
  const rel = normalize(base).split('\\').join('/').replace(/^\.\//, '');
  if (!rel || rel === '.' || rel.split('/').includes('..')) return null;
  const baseName = rel.split('/').pop();
  if (baseName === '.env' || baseName.startsWith('.env')) {
    console.error(`Refusing to copy ${rel}.`);
    process.exit(1);
  }
  const ext = baseName.includes('.') ? baseName.split('.').pop().toLowerCase() : '';
  if (!assetExt.has(ext)) return null;
  if (rel.startsWith('apps-script/') || rel.startsWith('supabase/') || rel.startsWith('test/') || rel.startsWith('docs/') || rel.startsWith('scripts/') || rel.startsWith('.github/') || rel.startsWith('node_modules/')) {
    return null;
  }
  return rel;
}

function stripJsComments(source) {
  let out = '';
  let i = 0;
  while (i < source.length) {
    const c = source[i];
    const next = source[i + 1];
    if (c === '/' && next === '/') {
      i += 2;
      while (i < source.length && source[i] !== '\n') i += 1;
      continue;
    }
    if (c === '/' && next === '*') {
      i += 2;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      const quote = c;
      out += c;
      i += 1;
      while (i < source.length) {
        if (source[i] === '\\') {
          out += source[i] + (source[i + 1] || '');
          i += 2;
          continue;
        }
        out += source[i];
        if (source[i] === quote) {
          i += 1;
          break;
        }
        i += 1;
      }
      continue;
    }
    out += c;
    i += 1;
  }
  return out;
}

function assertBundledApp(webRoot) {
  const index = readFileSync(join(webRoot, 'index.html'), 'utf8');
  const tabs = ['Home', 'Nutrition', 'Workout', 'Progress', 'Profile'];
  if (!index.includes('id="tabbar"') || tabs.some((name) => !index.includes(`>${name}</span>`)) || !index.includes('Your daily overview') || !index.includes('id="homeRing"')) {
    console.error('Synced index.html is missing the bottom bar or the Home daily overview.');
    process.exit(1);
  }
  if (!index.includes('<script src="native.js"></script>') || index.indexOf('native.js') > index.indexOf('src="app.js"')) {
    console.error('index.html does not load native.js before app.js.');
    process.exit(1);
  }
  const app = readFileSync(join(webRoot, 'app.js'), 'utf8');
  const backend = readFileSync(join(webRoot, 'src/data/backend.js'), 'utf8');
  if (!app.includes("return window.JIM_DATA_BACKEND;return 'supabase'}") || !/return 'supabase';\s*\}\s*$/.test(backend.trim())) {
    console.error('The bundled app does not default to Supabase.');
    process.exit(1);
  }
  if (!app.includes("if(DEMO)return 'sheet'") || !backend.includes("if (fromPhone === 'supabase' || fromPhone === 'sheet') return fromPhone;")) {
    console.error('An explicit Google Sheet choice would no longer stick.');
    process.exit(1);
  }
  if (!index.includes("localStorage.setItem('jim_data_backend','supabase')") || !index.includes('jim_backend_default_supabase') || index.includes('removeItem')) {
    console.error('The one-time Supabase migration is missing, or it deletes saved data.');
    process.exit(1);
  }
  for (const file of ['src/data/install.js', 'src/data/backend.js', 'src/data/foodSearch.js', 'src/data/jim-data.js']) {
    if (!existsSync(join(webRoot, file))) {
      console.error(`Synced www/ is missing ${file}.`);
      process.exit(1);
    }
  }
  const sw = readFileSync(join(webRoot, 'sw.js'), 'utf8');
  const shell = shellEntries(sw);
  for (const file of ['native.js', 'src/data/install.js', 'src/data/backend.js', 'src/data/foodSearch.js', 'src/data/jim-data.js']) {
    if (!shell.includes(file)) {
      console.error(`sw.js shell cache is missing ${file}.`);
      process.exit(1);
    }
  }
  const workerVersion = (sw.match(/const V='([^']+)'/) || [])[1];
  const pageVersion = (app.match(/const SHELL_V='([^']+)'/) || [])[1];
  const token = /jim-shell-v-ios-[0-9a-f]{7}|jim-shell-v\d+/.exec(app);
  if (!workerVersion || workerVersion !== pageVersion || !token || token[0] !== workerVersion) {
    console.error(`Shell version check would miss an update. Worker ${workerVersion || '(missing)'}, page ${pageVersion || '(missing)'}, token ${token && token[0]}.`);
    process.exit(1);
  }
  if (/^jim-shell-v\d+$/.test(workerVersion)) {
    console.error(`Cache name ${workerVersion} is the web numbering. The iOS name must be jim-shell-v-ios-<sha> so Build 4's cache is a different key.`);
    process.exit(1);
  }
}

function shellEntries(source) {
  const match = source.match(/SHELL\s*=\s*\[([^\]]*)\]/);
  if (!match) return [];
  return [...match[1].matchAll(/["']([^"']+)["']/g)].map((item) => item[1]);
}

function patchApp(source, sha) {
  let next = source;
  const exerciseNeedle = 'window.jimNative.onExerciseChecked()';
  const exerciseFrom = "mark.done=next;splitMsg='';renderSplit();";
  const exerciseTo = "mark.done=next;if(next&&window.jimNative)window.jimNative.onExerciseChecked();splitMsg='';renderSplit();";
  if (!next.includes(exerciseNeedle)) {
    if (!next.includes(exerciseFrom)) {
      fail('app.js exercise hook', exerciseFrom);
    }
    next = next.replace(exerciseFrom, exerciseTo);
  }
  const foodNeedle = 'window.jimNative.onFoodData';
  const foodFrom = 'D=d;view=mine;';
  const foodTo = 'const prevFood=D&&D.food;D=d;if(window.jimNative)window.jimNative.onFoodData(prevFood,d.food,d.today);view=mine;';
  if (!next.includes(foodNeedle)) {
    const hits = next.split(foodFrom).length - 1;
    if (hits !== 1) fail('app.js food hook', `${foodFrom} (found ${hits} times)`);
    next = next.replace(foodFrom, foodTo);
  }
  const backendFrom = "return window.JIM_DATA_BACKEND;return 'sheet'}";
  const backendTo = "return window.JIM_DATA_BACKEND;return 'supabase'}";
  if (!next.includes(backendTo)) {
    if (!next.includes(backendFrom)) fail('app.js backend default', backendFrom);
    next = next.replace(backendFrom, backendTo);
  }
  const version = iosShellVersion(sha);
  if (!/const SHELL_V='[^']+'/.test(next)) fail('app.js shell version', "const SHELL_V='…'");
  return next.replace(/const SHELL_V='[^']+'/, `const SHELL_V='${version}'`);
}

function iosShellVersion(sha) {
  return `jim-shell-v-ios-${sha.slice(0, 7)}`;
}

function patchServiceWorker(source, sha, extraFiles) {
  // demo.html only treats versions named jim-shell-v* (and not the stale v1) as safe.
  // The web worker's shellToken only matches jim-shell-v followed by digits, which
  // never matches jim-shell-v-ios-<sha>, so the page and worker would disagree.
  const version = iosShellVersion(sha);
  if (!/const V='[^']+'/.test(source)) fail('sw.js cache version', "const V='…'");
  let next = source.replace(/const V='[^']+'/, `const V='${version}'`);
  const have = new Set(shellEntries(next));
  if (!have.size && !/SHELL=\[[^\]]*\]/.test(next)) fail('sw.js shell list', 'SHELL=[…]');
  const add = [];
  for (const file of extraFiles) {
    if (!file || file === 'sw.js' || file === './' || have.has(file) || have.has(`./${file}`)) continue;
    add.push(file);
    have.add(file);
  }
  if (add.length) {
    if (!/SHELL=\[[^\]]*\]/.test(next)) fail('sw.js shell list', 'SHELL=[…]');
    next = next.replace(/SHELL=\[([^\]]*)\]/, (match, inner) => {
      const trimmed = inner.trim();
      const sep = trimmed && !trimmed.endsWith(',') ? ',' : '';
      return `SHELL=[${inner}${sep}${add.map((file) => `'${file}'`).join(',')}]`;
    });
  }
  const tokenFn = "function shellToken(text){const m=/jim-shell-v-ios-[0-9a-f]{7}|jim-shell-v\\d+/.exec(text||'');return m?m[0]:''}";
  if (!/function shellToken\(text\)\{[^}]*\}/.test(next)) fail('sw.js shellToken', 'function shellToken(text){…}');
  return next.replace(/function shellToken\(text\)\{[^}]*\}/, tokenFn);
}

function patchBackend(source) {
  const from = "if (fromEnv === 'supabase') return 'supabase';\n  return 'sheet';";
  const to = "if (fromEnv === 'sheet') return 'sheet';\n  return 'supabase';";
  if (source.includes(to)) return source;
  if (!source.includes(from)) fail('src/data/backend.js default', from);
  return source.replace(from, to).replace(
    'Anything other than "supabase" is the sheet.',
    'Supabase is the default. A saved sheet choice still selects the Google Sheet.',
  );
}

function patchSupabaseDefault(html) {
  let next = html;
  const sheetButton = '<button type="button" id="pickSheet" aria-pressed="true">Google Sheet</button>';
  const supabaseButton = '<button type="button" id="pickSupabase" aria-pressed="false">Supabase</button>';
  if (next.includes(sheetButton) && next.includes(supabaseButton)) {
    next = next
      .replace(sheetButton, '<button type="button" id="pickSheet" aria-pressed="false">Google Sheet</button>')
      .replace(supabaseButton, '<button type="button" id="pickSupabase" aria-pressed="true">Supabase</button>');
  } else if (!next.includes('id="pickSupabase" aria-pressed="true"') || !next.includes('id="pickSheet" aria-pressed="false"')) {
    fail('index.html backend buttons', `${sheetButton} / ${supabaseButton}`);
  }
  if (next.includes('<div id="sheetConnect">')) next = next.replace('<div id="sheetConnect">', '<div id="sheetConnect" hidden>');
  if (next.includes('<div id="supaConnect" hidden>')) next = next.replace('<div id="supaConnect" hidden>', '<div id="supaConnect">');
  if (next.includes('jim_backend_default_supabase')) return next;
  const ready = '<script>window.JIM_DATA_READY=new Promise(function(resolve){window.JIM_DATA_RESOLVE=resolve});</script>';
  const migration = '<script>(function(){try{if(/[?&]demo=1\\b/.test(location.search))return;var mark=\'jim_backend_default_supabase\';if(localStorage.getItem(mark)===\'1\')return;localStorage.setItem(\'jim_data_backend\',\'supabase\');localStorage.setItem(mark,\'1\')}catch(e){}})();</script>';
  if (!next.includes(ready)) fail('index.html data ready script', ready);
  return next.replace(ready, `${migration}\n${ready}`);
}

function injectNativeScript(html) {
  if (html.includes('src="native.js"')) return html;
  const app = '<script src="app.js"></script>';
  if (html.includes(app)) {
    return html.replace(app, `<script src="native.js"></script>\n${app}`);
  }
  if (!html.includes('</body>')) fail('index.html script tag', '</body> or app.js');
  return html.replace('</body>', '<script src="native.js"></script>\n</body>');
}

function fail(hook, anchor) {
  console.error(
    `sync-web could not re-apply ${hook}.\n` +
    `The PWA no longer contains the anchor:\n  ${anchor}\n` +
    'Update the replacement in scripts/sync-web.mjs, then run npm run sync-web again.',
  );
  process.exit(1);
}
