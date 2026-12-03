# JIM Fitness – iPhone app (Capacitor)

Shared instructions for agents are in [AGENTS.md](AGENTS.md). Current status is in [HANDOFF.md](HANDOFF.md).

This wraps the JIM PWA in a real iOS app. Capacitor’s `webDir` is `www/`. That folder is a copy of the static shell from [Jim-fitness-pwa](https://github.com/Jaylennunnally/Jim-fitness-pwa) (`index.html`, `app.js`, icons, and the demo), plus `native.js` for the iOS shell. It talks to your Apps Script JSON API (Code.v2), so it needs that pasted and deployed with **Who has access: Anyone**, plus your token (see the PWA README).

Build 3 is Capacitor **6.2.2** (do not jump to Capacitor 7/8). Bundle id `com.jaylennunnally.jim`. Marketing version **1.0**, build number **3**. The app and every Pod target use iOS **17.0**.

## Refresh the bundled web app

`www/` does not track the PWA git history. When My Split (or anything else) changes on PWA `main`, pull it in from this repo:

```bash
npm run sync-web     # clones Jim-fitness-pwa main into www/ and re-applies the iOS hooks
npx cap sync ios     # copies www/ into the Xcode app
```

`PWA_REF` overrides the branch or tag. The script writes `www/PWA_SOURCE.json` with the exact commit it copied. It refuses to finish if it cannot re-apply the shell hooks or if My Split is missing.

What the script keeps on top of the PWA, and what to upstream later (do not push this repo’s copy back):

- `www/native.js` is iOS-only. It is not in the PWA. It asks for notification permission, schedules the 8:00 PM reminder, fires a light haptic, and provides pull-to-refresh when the native control is absent.
- `app.js` gets two no-op-on-the-web calls, re-applied by `scripts/sync-web.mjs`:
  - when an exercise is checked on: `if(next&&window.jimNative)window.jimNative.onExerciseChecked();`
  - after a nutrition reload: `if(window.jimNative)window.jimNative.onFoodData(prevFood,d.food,d.today);`
- `index.html` loads `native.js` before `app.js`.
- `sw.js` cache name becomes `jim-shell-v-ios-<commit>` (so the PWA’s demo page still accepts the shell) and the precache list includes `native.js`.

Upstream those two `window.jimNative` lines to Jim-fitness-pwa if you want the next sync to be a plain copy. They do nothing when `native.js` is absent. Meals are still logged by texting JIM, not by a form in the PWA, so the haptic for a new meal fires when a refresh shows more food rows for today than the previous payload.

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

## Archive and upload (build 3)

On the Mac, from a clean tree (stash local edits first if `git pull` would overwrite them):

```bash
git stash push -u -m "wip before build 3"   # only if you have local changes
git pull
npm install
npx cap sync ios
npx cap open ios
```

In Xcode, open **App.xcworkspace** (not the `.xcodeproj`). Confirm:

- Target **App** → **Signing & Capabilities** → Team is your Apple Developer team, Automatically manage signing is on.
- Target **App** → **General** → Version **1.0**, Build **3**.
- Deployment target **iOS 17.0**. Product → Clean Build Folder, then **Product → Archive**.
- In the Organizer: **Distribute App → App Store Connect → Upload**.
- Export compliance is answered in `Info.plist` (`ITSAppUsesNonExemptEncryption` = NO). If App Store Connect still asks, choose **None of the algorithms**.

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
