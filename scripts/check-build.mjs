#!/usr/bin/env node
/** Static checks for the iOS shell. No Xcode required. */
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stampPublishableKey } from './stamp-publishable-key.mjs';
import { ensureImplicitFlowComment } from './sync-web.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];

function read(path) {
  return readFileSync(join(root, path), 'utf8');
}

function stripComments(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

function check(name, ok, detail) {
  if (!ok) failures.push(`${name}: ${detail}`);
}

function pngInfo(path) {
  const buf = readFileSync(join(root, path));
  const sig = buf.subarray(0, 8).toString('hex');
  check(path, sig === '89504e470d0a1a0a', 'not a PNG');
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colorType = buf[25];
  return { width, height, colorType };
}

const pkg = JSON.parse(read('package.json'));
for (const name of ['@capacitor/core', '@capacitor/ios', '@capacitor/cli']) {
  const version = (pkg.dependencies && pkg.dependencies[name]) || (pkg.devDependencies && pkg.devDependencies[name]);
  check(name, version === '6.2.2', `expected 6.2.2, got ${version}`);
}
for (const name of ['@capacitor/haptics', '@capacitor/local-notifications', '@capacitor/splash-screen']) {
  const version = pkg.dependencies[name] || '';
  check(name, /^6\./.test(version), `expected a 6.x plugin, got ${version || 'missing'}`);
}
check('sync-web script', pkg.scripts['sync-web'] === 'node scripts/sync-web.mjs', pkg.scripts['sync-web']);
check('stamp-key script', pkg.scripts['stamp-key'] === 'node scripts/stamp-publishable-key.mjs', pkg.scripts['stamp-key'] || 'missing');

const index = read('www/index.html');
const app = read('www/app.js');
const sw = read('www/sw.js');
const native = read('www/native.js');
check('bottom bar', ['Home', 'Nutrition', 'Workout', 'Progress', 'Profile'].every((name) => index.includes(`>${name}</span>`)) && index.includes('id="tabbar"'), 'missing from www/index.html');
check('home overview', index.includes('class="brand">JIM.</p>') && index.includes('Your daily overview') && index.includes('id="homeRing"') && index.includes('id="homeBars"') && index.includes('>Goal</span>') && index.includes('>Consumed</span>') && index.includes('>Daily goal</span>') && index.includes('>Log food</span>') && index.includes('>Log water</span>') && index.includes('>Log weight</span>') && index.includes("Today's workout"), 'Home daily overview is missing');
check('native.js tag', index.includes('<script src="native.js"></script>'), 'index.html does not load native.js');
check('native before app', index.indexOf('native.js') < index.indexOf('app.js'), 'native.js should load first');
check('exercise hook', app.includes('window.jimNative.onExerciseChecked()'), 'app.js hook missing');
check('food hook', app.includes('window.jimNative.onFoodData'), 'app.js hook missing');
check('split loader', app.includes("action=split") && app.includes('setMode'), 'My Split runtime missing from app.js');
check('service worker', sw.includes('native.js') && /jim-shell-v-ios-[0-9a-f]{7}/.test(sw), 'sw.js was not patched');
const swVersion = (sw.match(/const V='([^']+)'/) || [])[1] || '';
const appVersion = (app.match(/const SHELL_V='([^']+)'/) || [])[1] || '';
const tokenMatch = /jim-shell-v-ios-[0-9a-f]{7}|jim-shell-v\d+/.exec(app);
check('shell versions match', /^jim-shell-v-ios-[0-9a-f]{7}$/.test(swVersion) && swVersion === appVersion, `worker ${swVersion || 'missing'} page ${appVersion || 'missing'}`);
check('shellToken sees ios version', !!(tokenMatch && tokenMatch[0] === swVersion), tokenMatch ? tokenMatch[0] : 'no token');
check('old shellToken misses ios name', !/^jim-shell-v\d+$/.test(swVersion), swVersion);
check('not build 4 cache', swVersion !== 'jim-shell-v-ios-6443d7b', swVersion);
check('haptics call', native.includes("impact({ style: 'LIGHT' })"), 'native.js missing light impact');
check('notification copy', native.includes('Log your protein today 💪'), 'notification body missing');
check('reminder default', native.includes('DEFAULT_HOUR = 20'), 'default reminder hour is not 8 PM');
check('pull refresh', native.includes('Pull to refresh') && native.includes('refresh: refresh'), 'web pull-to-refresh missing');

const podfile = read('ios/App/Podfile');
check('Podfile platform', podfile.includes("platform :ios, '17.0'"), 'platform is not 17.0');
check('Podfile force', podfile.includes("config.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '17.0'"), 'post_install does not force 17.0');
for (const pod of ['CapacitorHaptics', 'CapacitorLocalNotifications', 'CapacitorSplashScreen']) {
  check(pod, podfile.includes(`pod '${pod}'`), 'missing from Podfile');
}

const project = read('ios/App/App.xcodeproj/project.pbxproj');
const literalTargets = project.split('IPHONEOS_DEPLOYMENT_TARGET = 17.0').length - 1;
const recommendedTargets = project.split('IPHONEOS_DEPLOYMENT_TARGET = $(RECOMMENDED_IPHONEOS_DEPLOYMENT_TARGET)').length - 1
  + project.split('IPHONEOS_DEPLOYMENT_TARGET = "$(RECOMMENDED_IPHONEOS_DEPLOYMENT_TARGET)"').length - 1;
check('no iOS 13 target', !project.includes('IPHONEOS_DEPLOYMENT_TARGET = 13.0'), 'project.pbxproj still has 13.0');
check('iOS 17 target', literalTargets + recommendedTargets >= 4, `expected project and App target Debug/Release at 17.0 or $(RECOMMENDED_IPHONEOS_DEPLOYMENT_TARGET), found ${literalTargets} literal and ${recommendedTargets} recommended`);
const buildVersions = [...project.matchAll(/CURRENT_PROJECT_VERSION = (\d+)/g)].map((match) => Number(match[1]));
check('build number', buildVersions.length >= 2 && buildVersions.every((version) => version >= 6), `CURRENT_PROJECT_VERSION must be >= 6, found ${buildVersions.join(', ') || 'none'}`);
check('marketing 1.0', project.includes('MARKETING_VERSION = 1.0'), 'MARKETING_VERSION changed');
const teams = [...project.matchAll(/DEVELOPMENT_TEAM = ([A-Za-z0-9]+)/g)].map((match) => match[1]);
// The project does not commit a team id. Automatic signing still uses J227UL4VX9 in Xcode.
// A different team id fails. The old check rejected any DEVELOPMENT_TEAM.
check('development team', teams.every((team) => team === 'J227UL4VX9'), `DEVELOPMENT_TEAM must be J227UL4VX9 when set, found ${teams.join(', ') || 'none'}`);
check('automatic signing', project.includes('CODE_SIGN_STYLE = Automatic'), 'CODE_SIGN_STYLE is not Automatic');
check('bundle id', project.includes('PRODUCT_BUNDLE_IDENTIFIER = com.jaylennunnally.jim'), 'bundle id changed');
check('native refresh', read('ios/App/App/SceneDelegate.swift').includes('UIRefreshControl'), 'SceneDelegate has no refresh control');

const plist = read('ios/App/App/Info.plist');
check('export compliance', plist.includes('<key>ITSAppUsesNonExemptEncryption</key>') && plist.includes('<false/>'), 'missing ITSAppUsesNonExemptEncryption');
check('no armv7', !plist.includes('<string>armv7</string>'), 'UIRequiredDeviceCapabilities still requires armv7');
check('arm64 device', plist.includes('<string>arm64</string>'), 'UIRequiredDeviceCapabilities is missing arm64');

const config = JSON.parse(read('capacitor.config.json'));
check('webDir', config.webDir === 'www', config.webDir);
check('splash plugin', config.plugins && config.plugins.SplashScreen && config.plugins.SplashScreen.backgroundColor === '#0a1128', 'SplashScreen plugin not configured');

const icon = pngInfo('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
check('icon size', icon.width === 1024 && icon.height === 1024, `${icon.width}x${icon.height}`);
check('icon no alpha', icon.colorType === 2, `PNG color type ${icon.colorType} (2 is RGB, no alpha)`);
for (const name of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) {
  const splash = pngInfo(`ios/App/App/Assets.xcassets/Splash.imageset/${name}`);
  check(name, splash.width === 2732 && splash.height === 2732 && splash.colorType === 2, `${splash.width}x${splash.height} color ${splash.colorType}`);
}

const source = JSON.parse(read('www/PWA_SOURCE.json'));
check('pwa sha', /^[0-9a-f]{40}$/.test(source.sha), source.sha || 'missing');

const backendJs = read('www/src/data/backend.js');
check('supabase default', /if \(fromEnv === 'sheet'\) return 'sheet';\s*return 'supabase';/.test(backendJs), 'backend.js does not fall back to Supabase');
check('explicit sheet sticks', backendJs.includes("if (fromPhone === 'supabase' || fromPhone === 'sheet') return fromPhone;"), 'a saved sheet choice is ignored');
check('app supabase fallback', app.includes("return window.JIM_DATA_BACKEND;return 'supabase'}"), 'app.js still falls back to the sheet');
check('demo stays sheet', app.includes("if(DEMO)return 'sheet'"), 'demo mode no longer stays on sample data');
check('sheet button', index.includes('id="pickSheet"') && index.includes('>Google Sheet</button>') && index.includes('id="pickSupabase" aria-pressed="true"'), 'Connect screen is missing the Supabase default');
check('one-time migration', index.includes("localStorage.setItem('jim_data_backend','supabase')") && index.includes('jim_backend_default_supabase') && index.includes("localStorage.getItem(mark)==='1'"), 'Build 4 phones are not moved to Supabase');
const migrationAt = index.indexOf('jim_backend_default_supabase');
const migrationScript = migrationAt < 0 ? '' : index.slice(Math.max(0, migrationAt - 180), migrationAt + 280);
check('migration keeps sheet data', !migrationScript.includes('removeItem') && !migrationScript.includes('jim_url') && !migrationScript.includes('jim_key') && !migrationScript.includes('jim_data\''), 'the migration touches sheet credentials or cached data');
for (const file of ['src/data/install.js', 'src/data/backend.js', 'src/data/foodSearch.js', 'src/data/jim-data.js']) {
  check(file, existsSync(join(root, 'www', file)), 'missing from www/');
}
const shellMatch = sw.match(/SHELL\s*=\s*\[([^\]]*)\]/);
const shell = shellMatch ? [...shellMatch[1].matchAll(/["']([^"']+)["']/g)].map((item) => item[1]) : [];
check('shell list', shell.length > 0, 'sw.js has no SHELL list');
for (const file of shell) {
  if (file === './') continue;
  check(`shell file ${file}`, existsSync(join(root, 'www', file)), 'listed in sw.js but missing from www/');
}
for (const file of ['native.js', 'src/data/install.js', 'src/data/backend.js', 'src/data/foodSearch.js', 'src/data/jim-data.js']) {
  check(`shell has ${file}`, shell.includes(file), 'missing from the service worker shell cache');
}
const seen = new Set();
const missingRefs = [];
function resolveRef(fromRel, spec) {
  let raw = String(spec || '').trim();
  if (!raw || raw === '.' || raw === './' || raw.startsWith('#') || raw.startsWith('//') || raw.startsWith('@')) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith('data:') || raw.startsWith('mailto:')) return null;
  raw = raw.split('#')[0].split('?')[0];
  if (!raw || (!raw.startsWith('.') && !raw.startsWith('/') && !raw.startsWith('src/') && !/^[\w.-]+\.[a-z0-9]+$/i.test(raw))) return null;
  const rooted = raw.startsWith('/') || raw.startsWith('src/') || /^[\w.-]+\.[a-z0-9]+$/i.test(raw);
  const base = rooted ? raw.replace(/^\//, '') : join(dirname(fromRel), raw);
  const rel = normalize(base).split('\\').join('/').replace(/^\.\//, '');
  if (!rel || rel.split('/').includes('..')) return null;
  const ext = rel.split('/').pop().split('.').pop().toLowerCase();
  if (!['js', 'mjs', 'css', 'html', 'json', 'png', 'svg', 'webp', 'ico', 'woff', 'woff2'].includes(ext)) return null;
  return rel;
}
function walk(rel) {
  if (!rel || seen.has(rel)) return;
  seen.add(rel);
  const abs = join(root, 'www', rel);
  if (!existsSync(abs)) {
    missingRefs.push(rel);
    return;
  }
  const text = readFileSync(abs, 'utf8');
  const specs = [];
  if (rel.endsWith('.html')) {
    for (const match of text.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) specs.push(match[1]);
  }
  if (rel.endsWith('.js')) {
    for (const match of text.matchAll(/\bfrom\s*["']([^"']+)["']/g)) specs.push(match[1]);
    for (const match of text.matchAll(/["'](\.\.?\/[^"']+)["']/g)) specs.push(match[1]);
  }
  for (const spec of specs) walk(resolveRef(rel, spec));
}
walk('index.html');
check('bundled references', missingRefs.length === 0, `unresolved: ${missingRefs.join(', ')}`);
check('install module', seen.has('src/data/install.js') && seen.has('src/data/jim-data.js') && seen.has('src/data/foodSearch.js'), 'index.html does not reach the data modules');
const installJs = read('www/src/data/install.js');
check('prod import is the bundle', installJs.includes("import(useSource ? './browser-entry.js' : './jim-data.js')") && installJs.includes("viteFlag('DEV')"), 'install.js no longer loads jim-data.js unless DEV is set');
const bare = [];
for (const file of ['www/app.js', 'www/native.js', 'www/src/data/install.js', 'www/src/data/backend.js', 'www/src/data/foodSearch.js', 'www/src/data/jim-data.js']) {
  const code = stripComments(read(file));
  for (const match of code.matchAll(/\bfrom\s*["']([^"']+)["']/g)) {
    if (!match[1].startsWith('.') && !match[1].startsWith('/')) bare.push(`${file} -> ${match[1]}`);
  }
  for (const match of code.matchAll(/\bimport\s*\(\s*["']([^"']+)["']/g)) {
    if (!match[1].startsWith('.') && !match[1].startsWith('/')) bare.push(`${file} import() -> ${match[1]}`);
  }
}
check('no bare prod import', bare.length === 0, bare.join('; '));
check('dev client is not the prod path', read('www/src/data/supabaseClient.js').includes("from '@supabase/supabase-js'") && !installJs.includes("from '@supabase/supabase-js'"), 'the bare Supabase import leaked into the production loader');
const chooseAt = app.indexOf('function chooseBackend(next){');
const chooseEnd = chooseAt < 0 ? -1 : app.indexOf('location.reload()}', chooseAt);
const choose = chooseAt >= 0 && chooseEnd > chooseAt ? app.slice(chooseAt, chooseEnd + 'location.reload()}'.length) : '';
check('switch keeps storage', choose.includes("LS.setItem('jim_data_backend',next)") && !choose.includes('removeItem'), 'choosing a backend removes saved data');
check('sheet keys kept', app.includes("LS.getItem('jim_url')") && app.includes("LS.getItem('jim_key')") && app.includes("LS.getItem('jim_data')") && app.includes("LS.getItem('jim_split_plan')"), 'Build 4 connection keys are no longer read');

const gitignore = read('.gitignore');
check('gitignore env', gitignore.includes('.env.local'), '.env.local is not gitignored');
check('gitignore finder js', gitignore.includes('* 2.js'), 'Finder duplicate *.js pattern missing');
check('gitignore finder any', gitignore.includes('* 2.*'), 'Finder duplicate pattern missing');
const exampleEnv = read('.env.local.example');
check('env example', exampleEnv.includes('SUPABASE_PUBLISHABLE_KEY=sb_publishable_UNSET'), '.env.local.example is missing the placeholder');
check('env example is not a secret', !/sb_secret_[A-Za-z0-9]/.test(exampleEnv), '.env.local.example contains a secret key');

const clientSource = read('www/src/data/supabaseClient.js');
check('implicit flow comment', clientSource.includes("flowType: 'implicit'") && clientSource.includes('WKWebView'), 'www supabaseClient.js does not explain implicit flow');
const pwaFlow = [
  "      // Email links open in Safari, which does not have the app's PKCE verifier.",
  '      // Implicit puts the session in the link so the public site can finish it.',
  '      flowType: \'implicit\'',
].join('\n');
const rewritten = ensureImplicitFlowComment(`${pwaFlow}\n`);
check('sync keeps flow comment', rewritten.includes('WKWebView') && rewritten.includes("flowType: 'implicit'") && !rewritten.includes('PKCE verifier'), 'sync-web would drop the WKWebView note');
check('sync calls stamp', read('scripts/sync-web.mjs').includes('stampPublishableKey'), 'sync-web does not stamp the publishable key');

function walkFiles(dir, skip, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(abs, skip, out);
    else out.push(abs);
  }
  return out;
}
const skipped = new Set(['node_modules', 'Pods', 'public', '.git']);
const tracked = walkFiles(root, skipped).filter((file) => !/\.(png|jpg|jpeg|webp|ico)$/i.test(file));
const leaked = [];
for (const file of tracked) {
  const text = readFileSync(file, 'utf8');
  for (const match of text.matchAll(/sb_publishable_[A-Za-z0-9_]+/g)) {
    if (match[0] !== 'sb_publishable_UNSET') leaked.push(`${file.slice(root.length + 1)} has ${match[0]}`);
  }
  for (const match of text.matchAll(/sb_secret_[A-Za-z0-9_]+/g)) {
    leaked.push(`${file.slice(root.length + 1)} has a secret key`);
  }
}
check('no committed key', leaked.length === 0, leaked.join('; '));
const duplicates = walkFiles(join(root, 'www'), new Set()).filter((file) => / 2\./.test(file.split('/').pop()));
check('no finder duplicates', duplicates.length === 0, duplicates.map((file) => file.slice(root.length + 1)).join(', '));
const configPath = join(root, 'www/src/data/supabaseConfig.js');
if (existsSync(configPath)) {
  const configText = readFileSync(configPath, 'utf8');
  check('committed config stays unset', configText.includes("'sb_publishable_UNSET'") || configText.includes('"sb_publishable_UNSET"'), 'www supabaseConfig.js is not the UNSET placeholder');
}

const stampRoot = mkdtempSync(join(tmpdir(), 'jim-stamp-'));
try {
  const configFile = join(stampRoot, 'www/src/data/supabaseConfig.js');
  const bundleFile = join(stampRoot, 'www/src/data/jim-data.js');
  mkdirSync(dirname(configFile), { recursive: true });
  const unsetConfig = "export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_UNSET';\n";
  const unsetBundle = 'var SUPABASE_PUBLISHABLE_KEY = "sb_publishable_UNSET";\n';
  writeFileSync(configFile, unsetConfig);
  writeFileSync(bundleFile, unsetBundle);
  const missing = stampPublishableKey({ root: stampRoot, env: {} });
  check('stamp warns without key', missing.ok && missing.stamped === 0 && readFileSync(configFile, 'utf8') === unsetConfig, 'a missing key changed the placeholder or failed');
  writeFileSync(join(stampRoot, '.env.local'), 'SUPABASE_PUBLISHABLE_KEY=sb_publishable_UNSET\n');
  const placeholder = stampPublishableKey({ root: stampRoot, env: {} });
  check('stamp ignores placeholder', placeholder.ok && placeholder.stamped === 0 && readFileSync(configFile, 'utf8') === unsetConfig, 'the UNSET placeholder was written into the app');
  const secret = stampPublishableKey({ root: stampRoot, env: { SUPABASE_PUBLISHABLE_KEY: 'sb_secret_' + 'NO' } });
  check('stamp refuses secret', !secret.ok && readFileSync(configFile, 'utf8') === unsetConfig, 'a secret key was stamped');
  const service = jwt({ role: 'service_role' });
  const serviceResult = stampPublishableKey({ root: stampRoot, env: { SUPABASE_PUBLISHABLE_KEY: service } });
  check('stamp refuses service role', !serviceResult.ok && readFileSync(bundleFile, 'utf8') === unsetBundle, 'a service-role key was stamped');
  const anon = jwt({ role: 'anon' });
  const anonResult = stampPublishableKey({ root: stampRoot, env: { SUPABASE_PUBLISHABLE_KEY: anon } });
  check('stamp refuses anon jwt', !anonResult.ok && readFileSync(configFile, 'utf8') === unsetConfig, 'a legacy anon JWT was stamped');
  const publishable = 'sb_publishable_' + 'TESTKEY';
  const stamped = stampPublishableKey({ root: stampRoot, env: { SUPABASE_PUBLISHABLE_KEY: publishable } });
  const configAfter = readFileSync(configFile, 'utf8');
  const bundleAfter = readFileSync(bundleFile, 'utf8');
  check('stamp writes publishable key', stamped.ok && stamped.stamped === 2 && configAfter.includes(`'${publishable}'`) && bundleAfter.includes(`"${publishable}"`) && !configAfter.includes('UNSET'), 'the placeholder was not replaced');
} finally {
  rmSync(stampRoot, { recursive: true, force: true });
}

if (failures.length) {
  console.error(failures.map((line) => `FAIL ${line}`).join('\n'));
  process.exit(1);
}
console.log(`Build ${buildVersions[0]} checks passed. PWA ${source.sha.slice(0, 7)} bundled in www/.`);

function jwt(payload) {
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'none' })}.${encode(payload)}.sig`;
}
