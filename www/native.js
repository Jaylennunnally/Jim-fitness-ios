/* iOS shell for the bundled JIM web app.
   Installed by scripts/sync-web.mjs (kept across PWA syncs).
   On the web, haptics and notifications no-op. Pull-to-refresh uses a
   touch gesture here unless the native shell installed UIRefreshControl
   (window.__jimNativeRefresh). */
(function () {
  const REMINDER_ID = 81020;
  const REMINDER_KEY = 'jim_reminder';
  const DEFAULT_HOUR = 20;
  const DEFAULT_MINUTE = 0;
  let seenFood = false;
  let pullTimer = 0;

  function plugins() {
    const cap = window.Capacitor;
    if (!cap || typeof cap.isNativePlatform !== 'function' || !cap.isNativePlatform()) return null;
    return cap.Plugins || null;
  }

  function light() {
    try {
      const haptics = plugins() && plugins().Haptics;
      if (!haptics || typeof haptics.impact !== 'function') return;
      haptics.impact({ style: 'LIGHT' });
    } catch (err) {
      /* Browser and a missing plugin stay silent. */
    }
  }

  function countToday(list, today) {
    return (list || []).filter(function (row) { return row && row.date === today; }).length;
  }

  function appVisible() {
    const app = document.getElementById('app');
    return !!app && app.style.display !== 'none';
  }

  async function refresh() {
    if (!appVisible()) return;
    const button = document.getElementById('ref');
    const status = document.getElementById('status');
    if (button) button.click();
    const start = Date.now();
    await wait(60);
    if (!status || !String(status.textContent || '').startsWith('Updating')) {
      await wait(280);
      return;
    }
    while (Date.now() - start < 8000) {
      if (!String(status.textContent || '').startsWith('Updating')) return;
      await wait(80);
    }
  }

  function wait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function loadPrefs() {
    try {
      const saved = JSON.parse(localStorage.getItem(REMINDER_KEY) || 'null');
      if (saved && Number.isInteger(saved.hour) && Number.isInteger(saved.minute)) return saved;
    } catch (err) { /* fall through */ }
    return { enabled: false, hour: DEFAULT_HOUR, minute: DEFAULT_MINUTE, asked: false };
  }

  function savePrefs(prefs) {
    localStorage.setItem(REMINDER_KEY, JSON.stringify(prefs));
  }

  function parseTime(value) {
    const match = /^(\d{1,2}):(\d{2})$/.exec(value || '');
    if (!match) return null;
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour > 23 || minute > 59) return null;
    return { hour: hour, minute: minute };
  }

  function pad(n) { return String(n).padStart(2, '0'); }

  function formatTime(hour, minute) {
    const date = new Date();
    date.setHours(hour, minute, 0, 0);
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  async function scheduleReminder(hour, minute) {
    const notes = plugins() && plugins().LocalNotifications;
    if (!notes) return { ok: false, reason: 'web' };
    try {
      const perm = await notes.requestPermissions();
      if (!perm || perm.display !== 'granted') return { ok: false, reason: 'denied' };
      try { await notes.cancel({ notifications: [{ id: REMINDER_ID }] }); } catch (err) { /* none pending */ }
      await notes.schedule({
        notifications: [{
          id: REMINDER_ID,
          title: 'JIM',
          body: 'Log your protein today 💪',
          schedule: { on: { hour: hour, minute: minute }, repeats: true, allowWhileIdle: true },
        }],
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: 'error' };
    }
  }

  async function cancelReminder() {
    const notes = plugins() && plugins().LocalNotifications;
    if (!notes) return;
    try { await notes.cancel({ notifications: [{ id: REMINDER_ID }] }); } catch (err) { /* already gone */ }
  }

  function statusText(prefs, reason) {
    if (reason === 'denied') return 'iOS is blocking notifications. Turn them on in Settings → Notifications → JIM.';
    if (reason === 'web') return 'Daily reminders run in the iOS app. This browser can’t schedule them.';
    if (reason === 'error') return 'Couldn’t schedule the reminder. Try again in a moment.';
    if (prefs.enabled) return 'Every day at ' + formatTime(prefs.hour, prefs.minute) + '.';
    return 'Off. Turn it on for a daily nudge.';
  }

  function mountReminder() {
    if (document.getElementById('jimReminder')) return;
    const anchor = document.getElementById('reset');
    if (!anchor || !anchor.parentElement) return;
    const style = document.createElement('style');
    style.textContent = '#jimReminder .jimRow{display:flex;align-items:center;gap:12px;font-weight:800;font-size:16px;margin:0 0 12px}' +
      '#jimReminder .jimRow input{width:22px;height:22px;accent-color:#8ecbff}' +
      '#jimReminderStatus:empty{display:none}';
    document.head.appendChild(style);
    const card = document.createElement('div');
    card.className = 'card';
    card.id = 'jimReminder';
    card.innerHTML = '<h2>Reminder</h2>' +
      '<label class="jimRow"><input id="jimReminderOn" type="checkbox"> Daily reminder</label>' +
      '<div class="qa"><input id="jimReminderTime" type="time" aria-label="Reminder time" value="20:00">' +
      '<button type="button" id="jimReminderSave">Save time</button></div>' +
      '<p class="sub" id="jimReminderStatus"></p>';
    anchor.parentElement.before(card);

    const prefs = loadPrefs();
    const box = document.getElementById('jimReminderOn');
    const time = document.getElementById('jimReminderTime');
    const status = document.getElementById('jimReminderStatus');
    box.checked = !!prefs.enabled;
    time.value = pad(prefs.hour) + ':' + pad(prefs.minute);
    status.textContent = statusText(prefs);

    box.addEventListener('change', async function () {
      const picked = parseTime(time.value) || { hour: prefs.hour, minute: prefs.minute };
      prefs.hour = picked.hour;
      prefs.minute = picked.minute;
      prefs.asked = true;
      if (box.checked) {
        const result = await scheduleReminder(prefs.hour, prefs.minute);
        prefs.enabled = !!result.ok;
        box.checked = prefs.enabled;
        savePrefs(prefs);
        status.textContent = statusText(prefs, result.ok ? '' : result.reason);
      } else {
        prefs.enabled = false;
        savePrefs(prefs);
        await cancelReminder();
        status.textContent = statusText(prefs);
      }
    });

    document.getElementById('jimReminderSave').addEventListener('click', async function () {
      const picked = parseTime(time.value);
      if (!picked) {
        status.textContent = 'Enter a time like 8:00 PM.';
        return;
      }
      prefs.hour = picked.hour;
      prefs.minute = picked.minute;
      prefs.asked = true;
      if (box.checked || prefs.enabled) {
        const result = await scheduleReminder(prefs.hour, prefs.minute);
        prefs.enabled = !!result.ok;
        box.checked = prefs.enabled;
        savePrefs(prefs);
        status.textContent = statusText(prefs, result.ok ? '' : result.reason);
      } else {
        savePrefs(prefs);
        status.textContent = 'Saved ' + formatTime(prefs.hour, prefs.minute) + '. Turn the reminder on to use it.';
      }
    });
  }

  async function bootReminder() {
    const prefs = loadPrefs();
    if (!plugins()) return;
    if (!prefs.asked) {
      await wait(700);
      const result = await scheduleReminder(prefs.hour, prefs.minute);
      prefs.asked = true;
      prefs.enabled = !!result.ok;
      savePrefs(prefs);
      const box = document.getElementById('jimReminderOn');
      const status = document.getElementById('jimReminderStatus');
      if (box) box.checked = prefs.enabled;
      if (status) status.textContent = statusText(prefs, result.ok ? '' : result.reason);
      return;
    }
    if (prefs.enabled) await scheduleReminder(prefs.hour, prefs.minute);
  }

  function installWebPull() {
    if (document.getElementById('jimPull')) return;
    const indicator = document.createElement('div');
    indicator.id = 'jimPull';
    indicator.textContent = 'Pull to refresh';
    indicator.setAttribute('aria-hidden', 'true');
    indicator.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:40;text-align:center;color:#8ecbff;font-weight:800;font-size:13px;letter-spacing:.3px;padding-top:calc(env(safe-area-inset-top) + 6px);height:0;overflow:hidden;background:#0a1128;pointer-events:none;';
    document.body.appendChild(indicator);
    let startY = 0;
    let pulling = false;
    let dy = 0;

    function begin(y) {
      if (window.__jimNativeRefresh) return;
      if (!appVisible() || window.scrollY > 2) return;
      startY = y;
      pulling = true;
      dy = 0;
    }
    function move(y) {
      if (!pulling || window.__jimNativeRefresh) return;
      dy = y - startY;
      if (dy <= 0) {
        indicator.style.height = '0px';
        return;
      }
      indicator.style.height = Math.min(dy * 0.45, 56) + 'px';
      indicator.textContent = dy > 78 ? 'Release to refresh' : 'Pull to refresh';
    }
    function end() {
      if (!pulling) return;
      const should = dy > 78 && !window.__jimNativeRefresh && appVisible();
      pulling = false;
      dy = 0;
      indicator.style.height = '0px';
      if (should && window.jimNative) window.jimNative.refresh();
    }

    document.addEventListener('touchstart', function (e) {
      if (e.touches.length === 1) begin(e.touches[0].clientY);
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (e.touches.length === 1) move(e.touches[0].clientY);
    }, { passive: true });
    document.addEventListener('touchend', end);
    document.addEventListener('mousedown', function (e) {
      if (e.button === 0) begin(e.clientY);
    });
    document.addEventListener('mousemove', function (e) {
      if (pulling) move(e.clientY);
    });
    document.addEventListener('mouseup', end);
  }

  function hideNativeSplash() {
    const splash = plugins() && plugins().SplashScreen;
    if (!splash || typeof splash.hide !== 'function') return;
    const pageSplash = document.getElementById('splash');
    const hide = function () {
      splash.hide().catch(function () {});
    };
    if (!pageSplash) {
      hide();
      return;
    }
    const observer = new MutationObserver(function () {
      if (!document.getElementById('splash')) {
        observer.disconnect();
        hide();
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    setTimeout(hide, 1800);
  }

  window.jimNative = {
    onExerciseChecked: light,
    onFoodData: function (prev, next, today) {
      const before = countToday(prev, today);
      const after = countToday(next, today);
      if (seenFood && after > before) light();
      seenFood = true;
    },
    refresh: refresh,
    countToday: countToday,
  };

  function start() {
    mountReminder();
    hideNativeSplash();
    bootReminder();
    clearTimeout(pullTimer);
    pullTimer = setTimeout(function () {
      if (!window.__jimNativeRefresh) installWebPull();
    }, 500);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
