# JIM Fitness – iPhone app (Capacitor)

This wraps the JIM PWA in a real iOS app. Capacitor’s `webDir` is `www/`. That folder is a copy of the static shell from [Jim-fitness-pwa](https://github.com/Jaylennunnally/Jim-fitness-pwa) (`index.html`, `app.js`, `src/data/`, icons, and the demo), plus `native.js` for the iOS shell. On the phone, Supabase is the default. The first launch of this build sets that choice once, including a phone that was on the Google Sheet, and it does not delete the saved sheet link, token, or cached sheet data. Connect can switch back to the sheet, and that later choice stays. The sheet path still uses your Apps Script JSON API (Code.v2), deployed with **Who has access: Anyone**, plus your token (see the PWA README). Nothing in this repo is a key, token, or password.

Build 6 is Capacitor **6.2.2** (do not jump to Capacitor 7/8). Bundle id `com.jaylennunnally.jim`. Marketing version **1.0**, build number **6**. The app and every Pod target use iOS **17.0**. Signing stays Automatic. This repo does not set `DEVELOPMENT_TEAM`. For Archive, choose team **J227UL4VX9** in Xcode.

## Refresh the bundled web app

`www/` does not track the PWA git history. Build 5’s committed copy is Jim-fitness-pwa branch `cursor/bottom-nav-626d` at `00bae4d6` (the Home daily overview and the five-tab bar). That branch is not `main`. A later `npm run sync-web` without `PWA_REF` copies `main` and would replace this bundle.

```bash
PWA_REF=cursor/bottom-nav-626d npm run sync-web
npx cap sync ios
```

`PWA_REF` overrides the branch or tag. The script writes `www/PWA_SOURCE.json` with the exact commit it copied. It copies the root shell and every local file `index.html`, `app.js`, or the service worker reaches, including `src/data/` (`install.js`, `jim-data.js`, `foodSearch.js`, and the modules they import). It does not copy Apps Script, Supabase functions, or env files. It refuses to finish if it cannot re-apply the shell hooks, if the bottom bar or Home overview is missing, or if Supabase is no longer the bundled default.

What the script keeps on top of the PWA, and what to upstream later (do not push this repo’s copy back):

- `www/native.js` is iOS-only. It is not in the PWA. It asks for notification permission, schedules the 8:00 PM reminder, fires a light haptic, and provides pull-to-refresh when the native control is absent.
- `app.js` gets two no-op-on-the-web calls, re-applied by `scripts/sync-web.mjs`:
  - when an exercise is checked on: `if(next&&window.jimNative)window.jimNative.onExerciseChecked();`
  - after a nutrition reload: `if(window.jimNative)window.jimNative.onFoodData(prevFood,d.food,d.today);`
- `index.html` loads `native.js` before `app.js`.
- `sw.js` cache name and `app.js` `SHELL_V` both become `jim-shell-v-ios-<commit>` (the demo page still accepts that name, and it is not Build 4’s `jim-shell-v-ios-6443d7b`). `shellToken` matches the iOS name first, so a newer shell reloads instead of comparing it to the web app’s `jim-shell-v11`. The precache list keeps the PWA’s shell files, adds `native.js`, and adds any copied local file the page or its modules load (including `src/data/jim-data.js`). Activate deletes every other `jim-shell-*` cache.

The PWA already calls `window.jimNative` through `callNative` for those two moments. `scripts/sync-web.mjs` still inserts the calls if a later sync is missing them. They do nothing when `native.js` is absent. The haptic for a new meal fires when a refresh shows more food rows for today than the previous payload.

## One-time Mac setup (free)

1. Install **Xcode** from the Mac App Store (big download). Open it once, accept the license, let it install components.
2. Install Node.js LTS from https://nodejs.org (if you don't have it).
3. Install CocoaPods: in Terminal run `sudo gem install cocoapods` (or `brew install cocoapods`).
4. Xcode → Settings → Accounts → **+** → Apple ID → sign in with your normal Apple ID (free, no $99).

## Build and put it on your iPhone

```bash
git clone https://github.com/Jaylennunnally/Jim-fitness-ios.git
cd Jim-fitness-ios
npm install
npx cap sync ios        # copies www/ into the app and runs pod install
npx cap open ios        # opens Xcode
```

In Xcode:

1. Click **App** (blue icon, top left) → target **App** → **Signing & Capabilities** → tick *Automatically manage signing* → Team: *(your name) (Personal Team)*. This repo does not set `DEVELOPMENT_TEAM`; Xcode does not contain a team id to commit.
2. If it complains about the Bundle Identifier, change `com.jaylennunnally.jim` to something unique like `com.jaylennunnally.jim2`.
3. Plug your iPhone in with a cable, unlock it, tap **Trust**. Pick your iPhone at the top of Xcode and press **▶ Run**.
4. On the iPhone: Settings → Privacy & Security → **Developer Mode** → On (restarts the phone). Then Settings → General → **VPN & Device Management** → your Apple ID → **Trust**.
5. Open JIM, paste your `/exec` link and token on the setup screen once.

## Archive and upload (build 6)

On the Mac, after this branch is merged, from a clean tree (stash local edits first if `git pull` would overwrite them):

```bash
git stash push -u -m "wip before build 6"   # only if you have local changes
git checkout main
git pull
npm install
```

Create `.env.local` in the repo root (it is gitignored). Put only the publishable key in it:

```bash
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Never put an `sb_secret_` or service-role key in that file. If Finder made copies named like `keys 2.js` under `www/src/data`, delete those. Then refresh the web bundle and the Xcode project. `npm run sync-web` copies PWA `main` and stamps the key into `www/src/data/supabaseConfig.js` and the bundled `jim-data.js`. If `.env.local` has no key, sync warns and continues; phones that already saved a key on build 5 still sign in.

```bash
find www/src/data \( -name '* 2.js' -o -name '* 2.*' \) -delete
npm run sync-web
npx cap sync ios
npx cap open ios
```

Do not commit the stamped files. The copy in git stays `sb_publishable_UNSET`.

In Xcode, open **App.xcworkspace** (not the `.xcodeproj`). Confirm:

- Target **App** → **Signing & Capabilities** → Team **J227UL4VX9**, Automatically manage signing is on. This repo does not set `DEVELOPMENT_TEAM`.
- Target **App** → **General** → Version **1.0**, Build **6**.
- Deployment target **iOS 17.0**. Product → Clean Build Folder, then **Product → Archive**.
- In the Organizer: **Distribute App → App Store Connect → Upload**.
- Export compliance is answered in `Info.plist` (`ITSAppUsesNonExemptEncryption` = NO). If App Store Connect still asks, choose **None of the algorithms**.

Build 4 on the phone uses the Google Sheet. Build 5 opens on Supabase. The saved sheet link and token are still on the phone. Build 6 can stamp the publishable key into the local bundle before Archive. That stamped copy is not committed. If the placeholder is still `sb_publishable_UNSET`, enter the Supabase project URL, publishable key, email, and password on that phone, or tap **Google Sheet** to use the saved sheet again. Nothing committed in this repo is a real key. Copying the sheet into Supabase is a separate step, `scripts/migrate-from-sheet.mjs` in Jim-fitness-pwa, and this build does not run it.

## The catch with a free Apple ID

- The app **stops opening after 7 days**. Plug into the Mac, open Xcode, press ▶ Run again to renew (your login stays).
- Only on your own devices; max 3 apps.

## Later: $99/yr Apple Developer Program

Signing lasts a year, you get **TestFlight** so your brothers can install it from a link (each would need their own sheet + Apps Script + token), and you can submit to the App Store.

## What’s in the shell

- **My Split** comes from the synced PWA (Nutrition / My Split). Pull down on either screen to reload. The iPhone uses a native `UIRefreshControl` on the web view. A touch pull-to-refresh in `native.js` covers the browser and any launch where that control is not attached.
- **Haptics** (`@capacitor/haptics` 6.x): a light impact when an exercise is checked on, and when a refresh shows new food logged for today. No haptic engine on the web, so the call returns without doing anything.
- **Daily reminder** (`@capacitor/local-notifications` 6.x): the first launch asks permission and, if you allow it, schedules “Log your protein today 💪” every day at 8:00 PM local time. The Reminder card at the bottom of Nutrition and My Split turns it off or saves a different time.
- **Icon and splash** use the blue JIM wordmark and dumbbell. The App Store icon is 1024×1024 with no transparency. `@capacitor/splash-screen` hides the launch screen after the in-app splash finishes (or after about 1.2s).
