#!/usr/bin/env node
/** Static checks for the iOS build-3 shell. No Xcode required. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];

function read(path) {
  return readFileSync(join(root, path), 'utf8');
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

const index = read('www/index.html');
const app = read('www/app.js');
const sw = read('www/sw.js');
const native = read('www/native.js');
check('My Split tab', index.includes('My Split') && index.includes('id="tabSplit"'), 'missing from www/index.html');
check('native.js tag', index.includes('<script src="native.js"></script>'), 'index.html does not load native.js');
check('native before app', index.indexOf('native.js') < index.indexOf('app.js'), 'native.js should load first');
check('exercise hook', app.includes('window.jimNative.onExerciseChecked()'), 'app.js hook missing');
check('food hook', app.includes('window.jimNative.onFoodData'), 'app.js hook missing');
check('split loader', app.includes("action=split") && app.includes('setMode'), 'My Split runtime missing from app.js');
check('service worker', sw.includes('native.js') && /jim-shell-v-ios-[0-9a-f]{7}/.test(sw), 'sw.js was not patched');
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
check('no iOS 13 target', !project.includes('IPHONEOS_DEPLOYMENT_TARGET = 13.0'), 'project.pbxproj still has 13.0');
check('iOS 17 target', project.split('IPHONEOS_DEPLOYMENT_TARGET = 17.0').length - 1 >= 4, 'expected project and App target Debug/Release at 17.0');
check('build 3', project.split('CURRENT_PROJECT_VERSION = 3').length - 1 >= 2, 'CURRENT_PROJECT_VERSION is not 3');
check('marketing 1.0', project.includes('MARKETING_VERSION = 1.0'), 'MARKETING_VERSION changed');
check('bundle id', project.includes('PRODUCT_BUNDLE_IDENTIFIER = com.jaylennunnally.jim'), 'bundle id changed');
check('native refresh', read('ios/App/App/SceneDelegate.swift').includes('UIRefreshControl'), 'SceneDelegate has no refresh control');

const plist = read('ios/App/App/Info.plist');
check('export compliance', plist.includes('<key>ITSAppUsesNonExemptEncryption</key>') && plist.includes('<false/>'), 'missing ITSAppUsesNonExemptEncryption');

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

if (failures.length) {
  console.error(failures.map((line) => `FAIL ${line}`).join('\n'));
  process.exit(1);
}
console.log(`Build 3 checks passed. PWA ${source.sha.slice(0, 7)} bundled in www/.`);
