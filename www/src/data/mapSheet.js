// Turns the Apps Script JSON (or a CSV export of the same tabs) into table rows,
// and turns those rows back into the shape app.js already renders.
//
// Meal calories on the sheet are the line total. The dashboard adds them up
// without multiplying by servings. The food library stores one serving
// (line total / servings). The meal row keeps the line total as a snapshot.

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const DAY_MAP = {
  sun: 'Sun', sunday: 'Sun',
  mon: 'Mon', monday: 'Mon',
  tue: 'Tue', tues: 'Tue', tuesday: 'Tue',
  wed: 'Wed', wednesday: 'Wed',
  thu: 'Thu', thur: 'Thu', thurs: 'Thu', thursday: 'Thu',
  fri: 'Fri', friday: 'Fri',
  sat: 'Sat', saturday: 'Sat'
};

export function localToday(date = new Date()) {
  return date.getFullYear() + '-'
    + String(date.getMonth() + 1).padStart(2, '0') + '-'
    + String(date.getDate()).padStart(2, '0');
}

export function asNumber(value) {
  if (value == null || value === '') return null;
  const n = Number(String(value).replace(/,/g, '').trim());
  return Number.isFinite(n) ? n : null;
}

export function round3(n) {
  return Math.round(Number(n) * 1000) / 1000;
}

export function asDate(value) {
  if (value == null || value === '') return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) return localToday(value);
  const text = String(value).trim();
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) return iso[1] + '-' + iso[2].padStart(2, '0') + '-' + iso[3].padStart(2, '0');
  const us = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (us) return us[3] + '-' + us[1].padStart(2, '0') + '-' + us[2].padStart(2, '0');
  return null;
}

export function asDone(value) {
  if (value === true || value === 1) return true;
  const text = String(value == null ? '' : value).trim().toLowerCase();
  return text === 'true' || text === 'yes' || text === 'y' || text === 'x' || text === '1';
}

export function normDay(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  return DAY_MAP[text.toLowerCase()] || '';
}

export function weekdayNumber(name) {
  const day = normDay(name);
  const index = WEEKDAYS.indexOf(day);
  return index >= 0 ? index + 1 : null;
}

export function weekdayName(number) {
  return WEEKDAYS[Number(number) - 1] || '';
}

// Cardio, abs, and the other extras. The phone uses the same words.
export function extraSection(title) {
  const text = String(title || '').toLowerCase();
  if (/\b(cardio|conditioning|treadmill|bike|run|jog)\b/.test(text)) return 'cardio';
  if (/\b(abs|core)\b/.test(text)) return 'abs';
  return 'extra';
}

export function parseSetsReps(label) {
  const text = String(label || '').trim();
  const pair = text.match(/^(\d+)\s*[x×]\s*(.+)$/i);
  if (pair) return { sets: Number(pair[1]), reps: pair[2].trim(), setsLabel: text };
  const setsOnly = text.match(/^(\d+)\s*sets?$/i);
  if (setsOnly) return { sets: Number(setsOnly[1]), reps: null, setsLabel: text };
  return { sets: null, reps: null, setsLabel: text };
}

export function perServing(total, servings) {
  const line = asNumber(total) || 0;
  const count = asNumber(servings);
  if (!count || count === 1) return round3(line);
  return round3(line / count);
}

function normText(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function cell(row, ...keys) {
  for (const key of keys) {
    if (row[key] != null && row[key] !== '') return row[key];
  }
  return '';
}

export function parseAction(extra) {
  const params = new URLSearchParams(String(extra || '').replace(/^\?/, '').replace(/^&/, ''));
  return {
    action: params.get('action') || '',
    date: params.get('date'),
    field: params.get('field'),
    value: params.get('value'),
    mutation: params.get('mutation') || '',
    sheet: params.get('sheet') || '',
    row: params.get('row'),
    col: params.get('col') || '',
    done: params.get('done'),
    expect: params.get('expect') || ''
  };
}

export function syntheticRow(group, index) {
  return Number(group) * 1000 + Number(index);
}

export function parseSyntheticRow(row) {
  const n = Number(row);
  if (!Number.isFinite(n)) return { group: null, index: null };
  return { group: Math.floor(n / 1000), index: n % 1000 };
}

export function nextDaily(existing, field, value) {
  const weight = existing ? existing.weight_lb : null;
  const water = existing ? existing.water_l : null;
  const amount = asNumber(value);
  if (amount == null) throw new Error('Enter a number');
  if (field === 'weight') return { weight_lb: amount, water_l: water };
  if (field === 'water') return { weight_lb: weight, water_l: round3(Number(water || 0) + amount) };
  throw new Error('unknown field');
}

export function groupPlanRows(rows) {
  const map = new Map();
  let day = '';
  let focus = '';
  for (const row of rows || []) {
    const dayCell = normDay(row.day);
    const focusCell = String(row.focus || '').trim();
    if (dayCell) {
      day = dayCell;
      focus = focusCell;
    } else if (focusCell) focus = focusCell;
    if (!day) continue;
    if (!map.has(day)) map.set(day, { day, focus, exercises: [] });
    else if (dayCell) map.get(day).focus = focus;
    const name = String(row.name || '').trim();
    if (!name) continue;
    map.get(day).exercises.push(row);
  }
  return [...map.values()];
}

function emptyPlan() {
  return {
    macroTargets: [],
    foods: [],
    mealEntries: [],
    dailyLogs: [],
    splits: [],
    splitDays: [],
    exercises: [],
    workoutLogs: [],
    exerciseLogs: [],
    reminders: [],
    extraBlocks: [],
    extraItems: [],
    extraChecks: [],
    warnings: [],
    duplicates: [],
    notes: []
  };
}

export const LB_PER_KG = 2.2046226218;

export function lbToKg(pounds) {
  if (pounds == null || pounds === '') return null;
  const n = Number(pounds);
  return Number.isFinite(n) ? round3(n / LB_PER_KG) : null;
}

export function kgToLb(kg) {
  if (kg == null || kg === '') return null;
  const n = Number(kg);
  return Number.isFinite(n) ? round3(n * LB_PER_KG) : null;
}

export function mapDashboard(dashboard, { onDate } = {}) {
  const plan = emptyPlan();
  const data = dashboard || {};
  const foods = new Map();
  const mealSeen = new Map();
  let earliest = null;

  (Array.isArray(data.food) ? data.food : []).forEach((row, index) => {
    const eatenOn = asDate(cell(row, 'date', 'eaten_on'));
    const name = String(cell(row, 'item', 'food', 'name') || '').trim();
    if (!eatenOn || !name) {
      plan.warnings.push('Skipped a food row missing a date or name (row ' + (index + 1) + ').');
      return;
    }
    if (!earliest || eatenOn < earliest) earliest = eatenOn;
    const brand = String(cell(row, 'brand') || '').trim();
    const servingsRaw = asNumber(cell(row, 'servings', 'serv', 'qty'));
    const servings = servingsRaw && servingsRaw > 0 ? servingsRaw : 1;
    const calories = asNumber(cell(row, 'cal', 'calories')) || 0;
    const protein = asNumber(cell(row, 'p', 'protein')) || 0;
    const carbs = asNumber(cell(row, 'c', 'carbs')) || 0;
    const fat = asNumber(cell(row, 'f', 'fat')) || 0;
    const per = {
      calories: perServing(calories, servings),
      protein: perServing(protein, servings),
      carbs: perServing(carbs, servings),
      fat: perServing(fat, servings)
    };
    const recipe = [normText(name), normText(brand), per.calories, per.protein, per.carbs, per.fat].join('|');
    if (!foods.has(recipe)) {
      foods.set(recipe, {
        legacy_key: 'food|' + index,
        name,
        brand,
        serving_label: '1 serving',
        serving_qty: 1,
        serving_unit: 'serving',
        calories: per.calories,
        protein: per.protein,
        carbs: per.carbs,
        fat: per.fat
      });
    }
    const foodKey = foods.get(recipe).legacy_key;
    const mealSlot = String(cell(row, 'meal', 'meal_slot') || 'Other').trim() || 'Other';
    const base = [eatenOn, normText(mealSlot), recipe].join('|');
    const occurrence = (mealSeen.get(base) || 0) + 1;
    mealSeen.set(base, occurrence);
    if (occurrence > 1) plan.duplicates.push({ date: eatenOn, meal: mealSlot, name });
    const sourceText = String(cell(row, 'source') || '').trim().toLowerCase();
    const source = sourceText === 'app' || sourceText === 'ai' || sourceText === 'import' ? sourceText : 'import';
    plan.mealEntries.push({
      legacy_key: 'meal|' + index,
      eaten_on: eatenOn,
      meal_slot: mealSlot,
      food_legacy_key: foodKey,
      name,
      brand,
      servings,
      calories,
      protein,
      carbs,
      fat,
      source
    });
  });
  plan.foods = [...foods.values()];

  const dailyByDate = new Map();
  (Array.isArray(data.daily) ? data.daily : []).forEach((row, index) => {
    const logDate = asDate(cell(row, 'date', 'log_date'));
    if (!logDate) {
      plan.warnings.push('Skipped a daily row missing a date (row ' + (index + 1) + ').');
      return;
    }
    const weight = asNumber(cell(row, 'weight', 'weight_lb'));
    const water = asNumber(cell(row, 'water', 'water_l'));
    if (weight == null && water == null) return;
    const existing = dailyByDate.get(logDate);
    if (existing) {
      plan.duplicates.push({ table: 'daily_logs', date: logDate });
      if (weight != null) existing.weight_lb = weight;
      if (water != null) existing.water_l = water;
      return;
    }
    const entry = {
      legacy_key: 'day|' + logDate,
      log_date: logDate,
      weight_lb: weight,
      water_l: water
    };
    dailyByDate.set(logDate, entry);
    plan.dailyLogs.push(entry);
  });

  const goals = data.goals || {};
  const calories = asNumber(cell(goals, 'calories', 'cal'));
  const protein = asNumber(cell(goals, 'protein', 'p'));
  const carbs = asNumber(cell(goals, 'carbs', 'c'));
  const fat = asNumber(cell(goals, 'fat', 'f'));
  if (calories != null || protein != null || carbs != null || fat != null) {
    if (!earliest) {
      plan.warnings.push('Goals were found, but no meal had a date, so no effective date was stored.');
    } else {
      plan.macroTargets.push({
        legacy_key: 'goals|' + earliest,
        effective_date: earliest,
        calories: calories || 0,
        protein: protein || 0,
        carbs: carbs || 0,
        fat: fat || 0
      });
    }
  } else {
    plan.warnings.push('No calorie or macro goals were found.');
  }
  return plan;
}

export function mapSplit(split, { onDate } = {}) {
  const plan = emptyPlan();
  const data = split || {};
  const plans = data.plans || {};
  const recordChecks = typeof onDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(onDate);
  let activeAssigned = false;
  let sawDone = false;

  for (const mode of ['semester', 'break']) {
    const block = plans[mode];
    if (!block) {
      plan.warnings.push('No ' + mode + ' split was in the sheet response.');
      continue;
    }
    const splitKey = 'split|' + mode;
    const isActive = !activeAssigned;
    activeAssigned = true;
    plan.splits.push({
      legacy_key: splitKey,
      name: mode === 'break' ? 'Break' : 'Semester',
      mode,
      is_active: isActive,
      banner: String(block.banner || '')
    });
    const workoutKey = recordChecks ? 'wk|' + mode + '|' + onDate : '';
    if (recordChecks) {
      plan.workoutLogs.push({
        legacy_key: workoutKey,
        split_legacy_key: splitKey,
        workout_date: onDate,
        note: 'Imported checkbox state from the sheet'
      });
    }
    const days = groupPlanRows(block.rows || []);
    days.forEach((day, dayIndex) => {
      const weekday = weekdayNumber(day.day);
      const dayKey = 'day|' + mode + '|' + (weekday || day.day);
      plan.splitDays.push({
        legacy_key: dayKey,
        split_legacy_key: splitKey,
        weekday,
        sort_order: dayIndex,
        title: day.focus || ''
      });
      day.exercises.forEach((exercise, exerciseIndex) => {
        const name = String(exercise.name || '').trim();
        const parsed = parseSetsReps(exercise.sets);
        const exerciseKey = ['ex', mode, weekday || day.day, exerciseIndex].join('|');
        if (asDone(exercise.done)) sawDone = true;
        plan.exercises.push({
          legacy_key: exerciseKey,
          split_day_legacy_key: dayKey,
          name,
          sets: parsed.sets,
          reps: parsed.reps,
          target_weight: asNumber(exercise.target_weight),
          sets_label: parsed.setsLabel,
          rest: String(exercise.rest || ''),
          notes: String(exercise.notes || ''),
          number_label: exercise.n == null ? '' : String(exercise.n),
          sort_order: exerciseIndex
        });
        if (recordChecks) {
          plan.exerciseLogs.push({
            legacy_key: 'log|' + exerciseKey + '|' + onDate,
            workout_legacy_key: workoutKey,
            exercise_legacy_key: exerciseKey,
            completed: asDone(exercise.done),
            weight_done: asNumber(exercise.weight_done),
            reps_done: exercise.reps_done == null ? null : String(exercise.reps_done)
          });
        }
      });
    });
  }
  if (!recordChecks && sawDone) {
    plan.notes.push('Checkbox state was not copied. The sheet does not date those checks. Pass --date YYYY-MM-DD to store them on that day.');
  }

  const extras = data.extras || {};
  const banner = String(extras.banner || '');
  (extras.blocks || []).forEach((block, blockIndex) => {
    const blockKey = 'block|' + blockIndex;
    plan.extraBlocks.push({
      legacy_key: blockKey,
      title: String(block.title || ''),
      kind: block.kind === 'checks' ? 'checks' : 'info',
      sort_order: blockIndex,
      section_banner: blockIndex === 0 ? banner : ''
    });
    (block.items || []).forEach((item, itemIndex) => {
      const name = String(item.name || '').trim();
      if (!name) return;
      const itemKey = 'item|' + blockKey + '|' + itemIndex;
      plan.extraItems.push({
        legacy_key: itemKey,
        block_legacy_key: blockKey,
        name,
        meta: String(item.meta || ''),
        note: String(item.note || ''),
        sort_order: itemIndex
      });
      (item.checks || []).forEach(check => {
        const weekday = weekdayNumber(check.col || check.day);
        if (!weekday) return;
        plan.extraChecks.push({
          legacy_key: 'check|' + itemKey + '|' + weekday,
          item_legacy_key: itemKey,
          weekday,
          done: asDone(check.done)
        });
      });
    });
  });
  return plan;
}

export function mergePlans(...parts) {
  const plan = emptyPlan();
  for (const part of parts) {
    if (!part) continue;
    for (const key of Object.keys(plan)) {
      if (key === 'warnings') plan.warnings.push(...(part.warnings || []));
      else plan[key].push(...(part[key] || []));
    }
  }
  return plan;
}

export function mapApi(bundle, opts = {}) {
  const source = bundle || {};
  return mergePlans(mapDashboard(source.dashboard, opts), mapSplit(source.split, opts));
}

export function isNewerImport(row) {
  if (!row || !row.updated_at || !row.last_imported_at) return false;
  return String(row.updated_at) > String(row.last_imported_at);
}

export function importDiff(existing, plan, { prune = false } = {}) {
  const tables = {
    macroTargets: 'macro_targets',
    foods: 'foods',
    mealEntries: 'meal_entries',
    dailyLogs: 'daily_logs',
    splits: 'splits',
    splitDays: 'split_days',
    exercises: 'exercises',
    workoutLogs: 'workout_logs',
    exerciseLogs: 'exercise_logs',
    extraBlocks: 'extra_blocks',
    extraItems: 'extra_items',
    extraChecks: 'extra_checks'
  };
  const diff = {};
  for (const [planKey, table] of Object.entries(tables)) {
    const rows = (plan && plan[planKey]) || [];
    const have = new Map();
    for (const row of (existing && existing[table]) || []) {
      if (row.legacy_key) have.set(row.legacy_key, row);
    }
    let create = 0;
    let update = 0;
    let skip = 0;
    const seen = new Set();
    for (const row of rows) {
      seen.add(row.legacy_key);
      const prev = have.get(row.legacy_key);
      if (!prev) create += 1;
      else if (isNewerImport(prev)) skip += 1;
      else update += 1;
    }
    let pruneCount = 0;
    if (prune) {
      for (const row of have.values()) {
        if (!seen.has(row.legacy_key) && row.last_imported_at && !isNewerImport(row)) pruneCount += 1;
      }
    }
    diff[table] = { create, update, skip, prune: pruneCount };
  }
  return diff;
}

const PLAN_TABLES = {
  macroTargets: 'macro_targets',
  foods: 'foods',
  mealEntries: 'meal_entries',
  dailyLogs: 'daily_logs',
  splits: 'splits',
  splitDays: 'split_days',
  exercises: 'exercises',
  workoutLogs: 'workout_logs',
  exerciseLogs: 'exercise_logs',
  extraBlocks: 'extra_blocks',
  extraItems: 'extra_items',
  extraChecks: 'extra_checks'
};

export function distinctLegacyCount(rows) {
  return new Set((rows || []).map(row => row.legacy_key).filter(Boolean)).size;
}

export function assertWritten(plan, result) {
  const problems = [];
  for (const [key, table] of Object.entries(PLAN_TABLES)) {
    const planned = distinctLegacyCount(plan[key]);
    const present = result && result.tables && result.tables[table] ? Number(result.tables[table].present) : null;
    if (present !== planned) problems.push(table + ': planned ' + planned + ', present ' + present);
  }
  if (problems.length) {
    const error = new Error('Import did not write every planned row:\n- ' + problems.join('\n- '));
    error.exitCode = 2;
    throw error;
  }
}

export function assertCommittable(plan, { allowWarnings = false } = {}) {
  const warnings = (plan && plan.warnings) || [];
  if (warnings.length && !allowWarnings) {
    const error = new Error('Commit aborted because the source has warnings:\n- ' + warnings.join('\n- '));
    error.exitCode = 1;
    throw error;
  }
  const missing = [];
  if (!plan.mealEntries.length) missing.push('meals');
  if (!plan.foods.length) missing.push('foods');
  if (!plan.macroTargets.length) missing.push('macro targets');
  if (missing.length) {
    const error = new Error('Commit aborted. The source has no ' + missing.join(', ') + '. Nothing was written.');
    error.exitCode = 1;
    throw error;
  }
}

export function countPlan(plan) {
  const counts = {};
  for (const [key, value] of Object.entries(plan || {})) {
    if (key === 'warnings') continue;
    if (key === 'duplicates' || key === 'notes') continue;
    counts[key] = Array.isArray(value) ? value.length : 0;
  }
  return counts;
}

function goalFor(targets, today) {
  const rows = (targets || []).filter(row => row && row.effective_date);
  const past = rows
    .filter(row => String(row.effective_date) <= today)
    .sort((a, b) => String(b.effective_date).localeCompare(String(a.effective_date)));
  const chosen = past[0] || rows.sort((a, b) => String(a.effective_date).localeCompare(String(b.effective_date)))[0];
  return {
    calories: chosen ? Number(chosen.calories) || 0 : 0,
    protein: chosen ? Number(chosen.protein) || 0 : 0,
    carbs: chosen ? Number(chosen.carbs) || 0 : 0,
    fat: chosen ? Number(chosen.fat) || 0 : 0,
    asOf: chosen ? String(chosen.effective_date) : ''
  };
}

export function toDashboard(rows, today = localToday()) {
  const meals = rows.meals || rows.mealEntries || [];
  const daily = rows.daily || rows.dailyLogs || [];
  return {
    today,
    goals: goalFor(rows.targets || rows.macroTargets || [], today),
    food: meals.map(row => ({
      id: row.id || '',
      foodId: row.food_id || row.foodId || '',
      date: row.eaten_on || row.date,
      meal: row.meal_slot || row.meal || 'Other',
      item: row.name || row.item || '',
      brand: row.brand || '',
      servings: Number(row.servings) || 1,
      loggedAt: row.created_at || row.loggedAt || '',
      cal: Number(row.calories != null ? row.calories : row.cal) || 0,
      p: Number(row.protein != null ? row.protein : row.p) || 0,
      c: Number(row.carbs != null ? row.carbs : row.c) || 0,
      f: Number(row.fat != null ? row.fat : row.f) || 0
    })),
    daily: daily.map(row => {
      const weight = row.weight_kg != null && row.weight_kg !== ''
        ? kgToLb(row.weight_kg)
        : (row.weight_lb == null ? row.weight : Number(row.weight_lb));
      return {
        date: row.log_date || row.date,
        weight,
        water: row.water_l == null ? row.water : Number(row.water_l)
      };
    }).filter(row => row.date)
  };
}

function latestCompleted(logs) {
  const sorted = [...(logs || [])].sort((a, b) => {
    const byDate = String(a.workout_date || '').localeCompare(String(b.workout_date || ''));
    if (byDate) return byDate;
    return String(a.updated_at || '').localeCompare(String(b.updated_at || ''));
  });
  const map = new Map();
  for (const log of sorted) map.set(log.exercise_id, !!log.completed);
  return map;
}

export function toSplitPayload(rows) {
  const splits = rows.splits || [];
  const days = rows.splitDays || rows.days || [];
  const exercises = rows.exercises || [];
  const done = latestCompleted(rows.exerciseLogs || rows.logs || []);
  const plans = {};
  for (const mode of ['semester', 'break']) {
    const split = splits.find(item => item.mode === mode);
    if (!split) continue;
    const sheet = mode === 'break' ? 'Break Split' : 'Semester Split';
    const modeDays = days
      .filter(day => day.split_id === split.id || (day.split_legacy_key && day.split_legacy_key === split.legacy_key))
      .sort((a, b) => a.sort_order - b.sort_order);
    const flat = [];
    for (const day of modeDays) {
      const weekday = weekdayName(day.weekday);
      const list = exercises
        .filter(item => item.split_day_id === day.id || (item.split_day_legacy_key && item.split_day_legacy_key === day.legacy_key))
        .sort((a, b) => a.sort_order - b.sort_order);
      list.forEach(exercise => {
        flat.push({
          id: exercise.id || '',
          dayId: day.id || '',
          sheet,
          row: syntheticRow(day.weekday || 0, exercise.sort_order),
          col: 'Done',
          day: weekday,
          focus: day.title || '',
          n: exercise.number_label || '',
          name: exercise.name,
          sets: exercise.sets_label || '',
          rest: exercise.rest || '',
          notes: exercise.notes || '',
          done: exercise.id ? !!done.get(exercise.id) : !!exercise.completed
        });
      });
    }
    plans[mode] = { banner: split.banner || '', rows: flat };
  }

  const blocksIn = rows.extraBlocks || [];
  const items = rows.extraItems || [];
  const checks = rows.extraChecks || [];
  const banner = (blocksIn.find(block => block.section_banner) || {}).section_banner || rows.extrasBanner || '';
  const blocks = blocksIn
    .slice()
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(block => {
      const blockItems = items
        .filter(item => item.block_id === block.id || (item.block_legacy_key && item.block_legacy_key === block.legacy_key))
        .sort((a, b) => a.sort_order - b.sort_order)
        .map(item => {
          const itemChecks = checks
            .filter(check => check.item_id === item.id || (check.item_legacy_key && check.item_legacy_key === item.legacy_key))
            .sort((a, b) => a.weekday - b.weekday)
            .map(check => ({ col: weekdayName(check.weekday), done: !!check.done }));
          return {
            id: item.id || '',
            blockId: block.id || item.block_id || '',
            sheet: 'Abs & Extras',
            row: syntheticRow(block.sort_order, item.sort_order),
            name: item.name,
            meta: item.meta || '',
            note: item.note || '',
            checks: itemChecks
          };
        });
      const columns = [];
      for (const item of blockItems) {
        for (const check of item.checks) {
          if (check.col && !columns.includes(check.col)) columns.push(check.col);
        }
      }
      columns.sort((a, b) => WEEKDAYS.indexOf(a) - WEEKDAYS.indexOf(b));
      return {
        id: block.id || '',
        title: block.title || '',
        kind: block.kind === 'checks' || columns.length ? (block.kind || 'checks') : 'info',
        columns,
        sheet: 'Abs & Extras',
        items: blockItems
      };
    });
  return { plans, extras: { banner, blocks } };
}

// --- CSV (fallback when the /exec link is not used) ---

export function parseCsv(text, { keepEmpty = false } = {}) {
  const rows = [];
  let row = [];
  let current = '';
  let quoted = false;
  const source = String(text || '').replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          current += '"';
          i += 1;
        } else quoted = false;
      } else current += char;
    } else if (char === '"') quoted = true;
    else if (char === ',') {
      row.push(current);
      current = '';
    } else if (char === '\n') {
      row.push(current);
      rows.push(row);
      row = [];
      current = '';
    } else if (char !== '\r') current += char;
  }
  if (current.length || row.length) {
    row.push(current);
    rows.push(row);
  }
  if (keepEmpty) return rows;
  return rows.filter(cells => cells.some(value => String(value).trim() !== ''));
}

function headerIndex(headers) {
  const map = {};
  headers.forEach((header, index) => {
    const key = String(header || '').trim().toLowerCase();
    if (key && map[key] == null) map[key] = index;
  });
  return map;
}

function pick(map, row, names) {
  for (const name of names) {
    if (map[name] != null) return row[map[name]];
  }
  return '';
}

const HEADER_WORDS = new Set([
  'day', 'focus', '#', 'no', 'exercise', 'rest', 'notes', 'done', 'target', 'amount',
  'round', 'work', 'reps', 'when', 'what', 'details', 'detail', 'rule',
  'sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat',
  'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'
]);

function isHeaderCell(value) {
  const key = String(value || '').trim().toLowerCase();
  if (!key) return false;
  if (DAY_MAP[key]) return true;
  if (key.startsWith('sets')) return true;
  return HEADER_WORDS.has(key);
}

function isHeaderRow(row) {
  let filled = 0;
  for (const value of row) {
    if (String(value || '').trim() === '') continue;
    filled += 1;
    if (!isHeaderCell(value)) return false;
  }
  return filled >= 2;
}

function rowEmpty(row) {
  return (row || []).every(value => String(value || '').trim() === '');
}

export function parsePlanGrid(grid) {
  const rows = grid || [];
  let headerAt = -1;
  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][0] || '').trim().toLowerCase() === 'day' && isHeaderRow(rows[i])) {
      headerAt = i;
      break;
    }
  }
  if (headerAt < 0) return { banner: '', rows: [] };
  const map = headerIndex(rows[headerAt]);
  const setsKey = Object.keys(map).find(key => key.startsWith('sets'));
  const out = [];
  for (let r = headerAt + 1; r < rows.length; r++) {
    if (rowEmpty(rows[r])) continue;
    const at = names => String(pick(map, rows[r], names) || '').trim();
    const name = at(['exercise']);
    const day = at(['day']);
    const focus = at(['focus']);
    if (!name && !day && !focus) continue;
    out.push({
      day,
      focus,
      n: at(['#', 'no']),
      name,
      sets: setsKey == null ? '' : String(rows[r][map[setsKey]] || '').trim(),
      rest: at(['rest']),
      notes: at(['notes']),
      done: asDone(at(['done']))
    });
  }
  return { banner: headerAt > 0 ? String(rows[0][0] || '').trim() : '', rows: out };
}

function extraItem(row, headers, rowNum) {
  const map = headerIndex(headers);
  const col = (...names) => {
    for (const name of names) if (map[name] != null) return map[name];
    return -1;
  };
  let nameAt = col('exercise', 'target', 'what', 'rule');
  if (nameAt < 0) {
    for (let i = 0; i < row.length; i++) if (String(row[i] || '').trim()) { nameAt = i; break; }
  }
  if (nameAt < 0) return null;
  const name = String(row[nameAt] || '').trim();
  if (!name) return null;
  const noteAt = col('notes', 'detail', 'details');
  const note = noteAt >= 0 ? String(row[noteAt] || '').trim() : '';
  const checks = [];
  const meta = [];
  headers.forEach((header, index) => {
    const key = String(header || '').trim().toLowerCase();
    if (!key || index === nameAt || index === noteAt) return;
    if (DAY_MAP[key]) checks.push({ col: DAY_MAP[key], done: asDone(row[index]) });
    else if (String(row[index] || '').trim()) meta.push(String(row[index]).trim());
  });
  return { row: rowNum, name, meta: meta.join(' · '), note, checks };
}

export function parseExtrasGrid(grid) {
  const rows = grid || [];
  if (!rows.length) return { banner: '', blocks: [] };
  let start = 0;
  let banner = '';
  if (!isHeaderRow(rows[0]) && !(rows[1] && isHeaderRow(rows[1]))) {
    banner = String(rows[0][0] || '').trim();
    start = 1;
  }
  const blocks = [];
  let i = start;
  while (i < rows.length) {
    if (rowEmpty(rows[i])) { i += 1; continue; }
    const next = i + 1 < rows.length ? rows[i + 1] : null;
    if (next && isHeaderRow(next) && !isHeaderRow(rows[i])) {
      const title = String(rows[i][0] || '').trim();
      const headers = next;
      i += 2;
      const items = [];
      while (i < rows.length) {
        if (rowEmpty(rows[i])) break;
        const next2 = i + 1 < rows.length ? rows[i + 1] : null;
        if (next2 && isHeaderRow(next2) && !isHeaderRow(rows[i])) break;
        if (!isHeaderRow(rows[i])) {
          const item = extraItem(rows[i], headers, i + 1);
          if (item) items.push(item);
        }
        i += 1;
      }
      const columns = [];
      headers.forEach(header => {
        const day = DAY_MAP[String(header || '').trim().toLowerCase()];
        if (day && !columns.includes(day)) columns.push(day);
      });
      blocks.push({
        title,
        kind: columns.length ? 'checks' : 'info',
        columns,
        sheet: 'Abs & Extras',
        items
      });
      continue;
    }
    i += 1;
  }
  return { banner, blocks };
}

function objectsFromGrid(grid) {
  if (!grid || !grid.length) return [];
  const map = headerIndex(grid[0]);
  return grid.slice(1).filter(row => !rowEmpty(row)).map(row => {
    const obj = {};
    for (const [key, index] of Object.entries(map)) obj[key] = row[index];
    return obj;
  });
}

function goalsFromGrid(grid) {
  if (!grid || !grid.length) return null;
  const width = Math.max(...grid.map(row => row.length));
  if (width <= 2 && grid.length >= 2 && grid.every(row => row.length <= 2)) {
    const goals = {};
    for (const row of grid) {
      const key = String(row[0] || '').trim().toLowerCase();
      const value = asNumber(row[1]);
      if (value == null) continue;
      if (key.startsWith('cal')) goals.calories = value;
      else if (key.startsWith('prot') || key === 'p') goals.protein = value;
      else if (key.startsWith('carb') || key === 'c') goals.carbs = value;
      else if (key.startsWith('fat') || key === 'f') goals.fat = value;
    }
    return goals.calories == null && goals.protein == null ? null : goals;
  }
  const rows = objectsFromGrid(grid);
  if (!rows.length) return null;
  const goals = {
    calories: asNumber(pick(headerIndex(grid[0]), grid[1], ['calories', 'calorie', 'cal', 'kcal'])),
    protein: asNumber(pick(headerIndex(grid[0]), grid[1], ['protein', 'p'])),
    carbs: asNumber(pick(headerIndex(grid[0]), grid[1], ['carbs', 'carbohydrates', 'c'])),
    fat: asNumber(pick(headerIndex(grid[0]), grid[1], ['fat', 'f']))
  };
  if (goals.calories == null && goals.protein == null && goals.carbs == null && goals.fat == null) return null;
  return goals;
}

function foodFromObjects(rows) {
  return rows.map(row => ({
    date: cell(row, 'date', 'day'),
    meal: cell(row, 'meal', 'meal slot', 'slot') || 'Other',
    item: cell(row, 'food', 'item', 'name', 'exercise'),
    brand: cell(row, 'brand'),
    servings: cell(row, 'servings', 'serving', 'serv', 'qty', 'quantity'),
    cal: cell(row, 'calories', 'calorie', 'cal', 'kcal'),
    p: cell(row, 'protein', 'p'),
    c: cell(row, 'carbs', 'carbohydrates', 'c'),
    f: cell(row, 'fat', 'f')
  }));
}

function dailyFromObjects(rows) {
  return rows.map(row => ({
    date: cell(row, 'date', 'day'),
    weight: cell(row, 'weight', 'weight (lb)', 'weight_lb', 'lb'),
    water: cell(row, 'water', 'water (l)', 'water_l', 'liters')
  }));
}

export function fileKey(name) {
  return String(name || '').toLowerCase().replace(/\.csv$/i, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
}

export function csvFilesToApi(files) {
  const named = {};
  for (const [name, grid] of Object.entries(files || {})) named[fileKey(name)] = grid;
  const warnings = [];
  const foodGrid = named['food log'] || named['foodlog'] || named.food;
  const dailyGrid = named['daily log'] || named['dailylog'] || named.daily;
  const goalsGrid = named.goals || named['macro targets'] || named['this week'];
  const foodRows = foodGrid ? objectsFromGrid(foodGrid) : [];
  const dailyRows = dailyGrid ? objectsFromGrid(dailyGrid) : [];
  let goals = null;
  if (named.goals || named['macro targets']) goals = goalsFromGrid(named.goals || named['macro targets']);
  if (!goals && named['this week']) {
    goals = goalsFromGrid(named['this week']);
    if (!goals) warnings.push('Skipped This Week.csv because it is not a goals table. Meals come from Food Log.csv.');
  }
  if (!foodGrid) warnings.push('No Food Log.csv was in the folder.');
  const dashboard = {
    goals: goals || {},
    food: foodFromObjects(foodRows),
    daily: dailyFromObjects(dailyRows)
  };
  const semester = named['semester split'];
  const brk = named['break split'];
  const extras = named['abs and extras'] || named['abs extras'];
  const split = {
    plans: {},
    extras: extras ? parseExtrasGrid(extras) : { banner: '', blocks: [] }
  };
  if (semester) split.plans.semester = parsePlanGrid(semester);
  if (brk) split.plans.break = parsePlanGrid(brk);
  return { dashboard, split, warnings };
}
