#!/usr/bin/env node
/**
 * Pull the JIM PWA web shell into www/ (Capacitor webDir).
 *
 * Source: https://github.com/Jaylennunnally/Jim-fitness-pwa
 * Branch: main, or PWA_REF. Repo URL override: PWA_REPO.
 *
 * Copies the static app only (not apps-script, README, or CI).
 * Re-applies the iOS shell hooks in app.js / sw.js and keeps www/native.js.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const www = join(root, 'www');
const ref = process.env.PWA_REF || 'main';
const repo = process.env.PWA_REPO || 'https://github.com/Jaylennunnally/Jim-fitness-pwa.git';
const files = [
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

const dir = mkdtempSync(join(tmpdir(), 'jim-pwa-'));
try {
  execFileSync('git', ['clone', '--depth', '1', '--branch', ref, repo, dir], { stdio: 'inherit' });
  const sha = execFileSync('git', ['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  for (const file of files) {
    const src = join(dir, file);
    if (!existsSync(src)) {
      console.error(`PWA checkout is missing ${file}. Refusing to leave www/ half-updated.`);
      process.exit(1);
    }
    cpSync(src, join(www, file));
  }
  writeFileSync(join(www, 'app.js'), patchApp(readFileSync(join(www, 'app.js'), 'utf8')));
  writeFileSync(join(www, 'sw.js'), patchServiceWorker(readFileSync(join(www, 'sw.js'), 'utf8'), sha));
  writeFileSync(join(www, 'index.html'), injectNativeScript(readFileSync(join(www, 'index.html'), 'utf8')));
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
      'sw.js cache name is jim-shell-v-ios-<sha> and includes native.js',
    ],
  }, null, 2) + '\n');
  const index = readFileSync(join(www, 'index.html'), 'utf8');
  if (!index.includes('My Split')) {
    console.error('Synced index.html has no My Split tab. The PWA ref does not look like current main.');
    process.exit(1);
  }
  console.log(`Synced PWA ${sha} (${ref}) into www/`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

function patchApp(source) {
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
  return next;
}

function patchServiceWorker(source, sha) {
  // demo.html only treats versions named jim-shell-v* (and not the stale v1) as safe.
  const version = `jim-shell-v-ios-${sha.slice(0, 7)}`;
  if (!/const V='[^']+'/.test(source)) fail('sw.js cache version', "const V='…'");
  let next = source.replace(/const V='[^']+'/, `const V='${version}'`);
  if (!next.includes('native.js')) {
    if (!/SHELL=\[[^\]]*\]/.test(next)) fail('sw.js shell list', 'SHELL=[…]');
    next = next.replace(/SHELL=\[([^\]]*)\]/, (match, inner) => `SHELL=[${inner},'native.js']`);
  }
  return next;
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
