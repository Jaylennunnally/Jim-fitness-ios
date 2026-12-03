// Repository calls mirror the Apps Script actions the phone already uses:
//   (no action)     dashboard: goals, food, daily
//   action=add      log weight (replace) or add water for a date
//   action=split    semester / break plans plus extras
//   action=splitDone  check an exercise or an extra
// Editing (meals, foods, goals, split days, exercises, extras) is Supabase-only.
// The sheet screen keeps the original actions.

import {
  extraSection,
  lbToKg,
  localToday,
  nextDaily,
  parseAction,
  parseSetsReps,
  parseSyntheticRow,
  toDashboard,
  toSplitPayload,
  weekdayName,
  weekdayNumber
} from './mapSheet.js';

async function selectAll(makeQuery) {
  const pageSize = 1000;
  const rows = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await makeQuery().range(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    const batch = data || [];
    rows.push(...batch);
    if (batch.length < pageSize) break;
  }
  return rows;
}

function throwIf(error) {
  if (!error) return;
  if (/archived_at|source_id|serving_source_id|serving_grams|food_merges|merge_foods|undo_food_merge|schema cache/i.test(error.message || '')) {
    throw new Error('Run migration 0004 in the Supabase SQL editor, then try again.');
  }
  throw new Error(error.message);
}

export function createRepository(supabase, { today = localToday } = {}) {
  async function requireUser() {
    const { data, error } = await supabase.auth.getSession();
    throwIf(error);
    const user = data && data.session && data.session.user;
    if (!user) throw new Error('Sign in required');
    return user;
  }

  async function loadFoods() {
    const rich = 'id, name, brand, serving_label, serving_qty, serving_unit, serving_grams, calories, protein, carbs, fat, source, source_id, serving_source_id, verified, archived_at, created_at';
    try {
      return await selectAll(() => supabase.from('foods').select(rich).is('archived_at', null).order('name', { ascending: true }));
    } catch (error) {
      if (!/column|schema cache|archived_at|source_id/i.test(error.message || '')) throw error;
      return selectAll(() => supabase.from('foods').select('id, name, brand, serving_label, calories, protein, carbs, fat').order('name', { ascending: true }));
    }
  }

  function libraryRow(row) {
    return {
      id: row.id,
      name: row.name || '',
      brand: row.brand || '',
      serving: row.serving_label || '1 serving',
      grams: row.serving_grams == null || row.serving_grams === '' ? null : Number(row.serving_grams),
      calories: Number(row.calories) || 0,
      protein: Number(row.protein) || 0,
      carbs: Number(row.carbs) || 0,
      fat: Number(row.fat) || 0,
      source: row.source || 'manual',
      sourceId: row.source_id || '',
      servingId: row.serving_source_id || '',
      verified: row.verified === true
    };
  }

  async function dashboard() {
    const day = today();
    const [targets, meals, daily, foods] = await Promise.all([
      selectAll(() => supabase.from('macro_targets').select('effective_date, calories, protein, carbs, fat').order('effective_date', { ascending: true })),
      selectAll(() => supabase.from('meal_entries').select('id, eaten_on, meal_slot, food_id, name, brand, servings, calories, protein, carbs, fat, created_at').order('eaten_on', { ascending: true })),
      selectAll(() => supabase.from('daily_logs').select('log_date, weight_lb, weight_kg, water_l').order('log_date', { ascending: true })),
      loadFoods()
    ]);
    const view = toDashboard({ targets, meals, daily }, day);
    view.library = foods.map(libraryRow);
    view.undoMerge = '';
    const { data: merges, error: mergeError } = await supabase.from('food_merges').select('id, created_at').is('undone_at', null).order('created_at', { ascending: false }).limit(1);
    if (mergeError && !/food_merges|schema cache|does not exist|relation/i.test(mergeError.message || '')) {
      throw new Error(mergeError.message);
    }
    if (!mergeError && merges && merges[0]) view.undoMerge = merges[0].id;
    return view;
  }

  async function add(action) {
    const user = await requireUser();
    const date = action.date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new Error('bad date');
    const { data: existing, error: readError } = await supabase
      .from('daily_logs')
      .select('weight_lb, water_l')
      .eq('log_date', date)
      .maybeSingle();
    throwIf(readError);
    const next = nextDaily(existing, action.field, action.value);
    if (action.field === 'water' && action.mutation) {
      const { error: waterError } = await supabase.from('hydration_entries').insert({
        user_id: user.id,
        logged_on: date,
        amount_ml: Math.round(Number(action.value) * 1000),
        client_mutation_id: action.mutation
      });
      if (waterError && waterError.code === '23505') return dashboard();
      throwIf(waterError);
    }
    const { error } = await supabase.from('daily_logs').upsert({
      user_id: user.id,
      log_date: date,
      weight_lb: next.weight_lb,
      weight_kg: lbToKg(next.weight_lb),
      water_l: next.water_l
    }, { onConflict: 'user_id,log_date' });
    throwIf(error);
    return dashboard();
  }

  async function split() {
    const [splits, days, exercises, workouts, logs, blocks, items, checks] = await Promise.all([
      selectAll(() => supabase.from('splits').select('id, mode, banner, name, is_active').is('archived_at', null).order('name')),
      selectAll(() => supabase.from('split_days').select('id, split_id, weekday, sort_order, title, legacy_key').order('sort_order')),
      selectAll(() => supabase.from('exercises').select('id, split_day_id, name, sets_label, rest, notes, number_label, sort_order').order('sort_order')),
      selectAll(() => supabase.from('workout_logs').select('id, workout_date').order('workout_date')),
      selectAll(() => supabase.from('exercise_logs').select('exercise_id, completed, updated_at, workout_log_id').order('updated_at')),
      selectAll(() => supabase.from('extra_blocks').select('id, title, kind, sort_order, section_banner, legacy_key').order('sort_order')),
      selectAll(() => supabase.from('extra_items').select('id, block_id, name, meta, note, sort_order, legacy_key').order('sort_order')),
      selectAll(() => supabase.from('extra_checks').select('item_id, weekday, done'))
    ]);
    const day = today();
    const workoutDate = new Map(workouts.map(row => [row.id, row.workout_date]));
    const exerciseLogs = logs.map(row => ({
      exercise_id: row.exercise_id,
      completed: row.completed,
      updated_at: row.updated_at,
      workout_date: workoutDate.get(row.workout_log_id) || ''
    })).filter(row => row.workout_date === day);
    return toSplitPayload({
      splits,
      splitDays: days,
      exercises,
      exerciseLogs,
      extraBlocks: blocks,
      extraItems: items,
      extraChecks: checks
    });
  }

  async function setExerciseDone(action, completed) {
    const user = await requireUser();
    const mode = action.sheet === 'Break Split' ? 'break' : 'semester';
    const { group: weekday, index: sortOrder } = parseSyntheticRow(action.row);
    if (!weekday) throw new Error('bad row');
    const { data: splitRows, error: splitError } = await supabase
      .from('splits').select('id').eq('mode', mode).is('archived_at', null).order('is_active', { ascending: false }).limit(1);
    throwIf(splitError);
    const split = splitRows && splitRows[0];
    if (!split) throw new Error('unknown sheet');
    const { data: day, error: dayError } = await supabase
      .from('split_days').select('id').eq('split_id', split.id).eq('weekday', weekday).maybeSingle();
    throwIf(dayError);
    if (!day) throw new Error('That row changed in the sheet. Refresh and try again.');
    const { data: exercise, error: exerciseError } = await supabase
      .from('exercises').select('id, name').eq('split_day_id', day.id).eq('sort_order', sortOrder).maybeSingle();
    throwIf(exerciseError);
    if (!exercise) throw new Error('That row changed in the sheet. Refresh and try again.');
    if (action.expect && exercise.name !== action.expect) {
      throw new Error('That row changed in the sheet. Refresh and try again.');
    }
    const dayKey = today();
    const { data: existingWorkouts, error: findError } = await supabase.from('workout_logs')
      .select('id').eq('split_id', split.id).eq('workout_date', dayKey).order('created_at', { ascending: true }).limit(1);
    throwIf(findError);
    let workoutId = existingWorkouts && existingWorkouts[0] && existingWorkouts[0].id;
    if (!workoutId) {
      const { data: workout, error: workoutError } = await supabase.from('workout_logs').insert({
        user_id: user.id,
        split_id: split.id,
        workout_date: dayKey,
        note: ''
      }).select('id').single();
      throwIf(workoutError);
      workoutId = workout.id;
    }
    const { error: logError } = await supabase.from('exercise_logs').upsert({
      user_id: user.id,
      workout_log_id: workoutId,
      exercise_id: exercise.id,
      exercise_name: exercise.name,
      completed
    }, { onConflict: 'workout_log_id,exercise_id' });
    throwIf(logError);
    const { error: setError } = await supabase.from('set_logs').upsert({
      user_id: user.id,
      workout_log_id: workoutId,
      exercise_id: exercise.id,
      exercise_name: exercise.name,
      set_no: 1,
      completed
    }, { onConflict: 'workout_log_id,exercise_id,set_no' });
    throwIf(setError);
  }

  async function setExtraDone(action, completed) {
    const user = await requireUser();
    const { group: blockOrder, index: itemOrder } = parseSyntheticRow(action.row);
    const weekday = weekdayNumber(action.col);
    if (blockOrder == null || !weekday) throw new Error('bad row');
    const { data: blocks, error: blockError } = await supabase
      .from('extra_blocks').select('id, sort_order').eq('sort_order', blockOrder);
    throwIf(blockError);
    const block = (blocks || [])[0];
    if (!block) throw new Error('That row changed in the sheet. Refresh and try again.');
    const { data: item, error: itemError } = await supabase
      .from('extra_items').select('id, name').eq('block_id', block.id).eq('sort_order', itemOrder).maybeSingle();
    throwIf(itemError);
    if (!item) throw new Error('That row changed in the sheet. Refresh and try again.');
    if (action.expect && item.name !== action.expect) {
      throw new Error('That row changed in the sheet. Refresh and try again.');
    }
    const { error } = await supabase.from('extra_checks').upsert({
      user_id: user.id,
      item_id: item.id,
      weekday,
      done: completed
    }, { onConflict: 'item_id,weekday' });
    throwIf(error);
  }

  async function splitDone(action) {
    const completed = action.done === '1' || action.done === 'true';
    if (action.sheet === 'Abs & Extras') await setExtraDone(action, completed);
    else if (action.sheet === 'Semester Split' || action.sheet === 'Break Split') await setExerciseDone(action, completed);
    else throw new Error('unknown sheet');
    return split();
  }

  async function listReminders() {
    return selectAll(() => supabase.from('reminders').select('id, label, remind_time, enabled').order('remind_time'));
  }

  async function saveReminder({ id, label, remindTime, enabled }) {
    const user = await requireUser();
    const row = {
      user_id: user.id,
      label: label || 'Reminder',
      remind_time: remindTime,
      enabled: enabled !== false
    };
    if (id) row.id = id;
    const { data, error } = await supabase.from('reminders').upsert(row).select('id, label, remind_time, enabled').single();
    throwIf(error);
    return data;
  }

  async function logMeal(entry) {
    const user = await requireUser();
    const source = entry.source === 'ai' || entry.source === 'import' ? entry.source : 'app';
    const row = {
      user_id: user.id,
      eaten_on: entry.date,
      meal_slot: entry.meal || 'Other',
      food_id: entry.foodId || null,
      name: entry.name,
      brand: entry.brand || '',
      servings: entry.servings || 1,
      calories: entry.calories || 0,
      protein: entry.protein || 0,
      carbs: entry.carbs || 0,
      fat: entry.fat || 0,
      source,
      client_mutation_id: entry.clientMutationId || null
    };
    const query = entry.clientMutationId
      ? supabase.from('meal_entries').upsert(row, { onConflict: 'user_id,client_mutation_id' })
      : supabase.from('meal_entries').insert(row);
    const { data, error } = await query.select('id').single();
    throwIf(error);
    return data;
  }

  function num(value, label, min, max) {
    const n = Number(value);
    if (!Number.isFinite(n)) throw new Error(label + ' needs a number');
    if (n < min || n > max) throw new Error(label + ' is out of range');
    return Math.round(n * 1000) / 1000;
  }

  function requiredText(value, label, max) {
    const text = String(value || '').trim();
    if (!text) throw new Error(label + ' is required');
    if (text.length > max) throw new Error(label + ' is too long');
    return text;
  }

  function clip(value, max) {
    return String(value || '').trim().slice(0, max);
  }

  function normalizeDays(days) {
    const out = [];
    for (const day of days || []) {
      const name = weekdayName(weekdayNumber(day));
      if (name && !out.includes(name)) out.push(name);
    }
    return out;
  }

  async function saveGoals(body) {
    const user = await requireUser();
    const date = body.date || today();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new Error('bad date');
    const { error } = await supabase.from('macro_targets').upsert({
      user_id: user.id,
      effective_date: date,
      calories: num(body.calories, 'Calories', 0, 20000),
      protein: num(body.protein, 'Protein', 0, 2000),
      carbs: num(body.carbs, 'Carbs', 0, 2000),
      fat: num(body.fat, 'Fat', 0, 2000)
    }, { onConflict: 'user_id,effective_date' });
    throwIf(error);
  }

  async function saveMeal(body) {
    const user = await requireUser();
    const date = body.date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new Error('bad date');
    const row = {
      user_id: user.id,
      eaten_on: date,
      meal_slot: requiredText(body.meal || 'Other', 'Meal', 40),
      food_id: body.foodId || null,
      name: requiredText(body.name, 'Name', 200),
      brand: clip(body.brand, 200),
      servings: num(body.servings == null || body.servings === '' ? 1 : body.servings, 'Servings', 0.001, 100),
      calories: num(body.calories || 0, 'Calories', 0, 20000),
      protein: num(body.protein || 0, 'Protein', 0, 2000),
      carbs: num(body.carbs || 0, 'Carbs', 0, 2000),
      fat: num(body.fat || 0, 'Fat', 0, 2000)
    };
    if (body.id) {
      const { error } = await supabase.from('meal_entries').update(row).eq('id', body.id);
      throwIf(error);
      return;
    }
    row.source = 'app';
    row.client_mutation_id = body.clientMutationId || null;
    const query = row.client_mutation_id
      ? supabase.from('meal_entries').upsert(row, { onConflict: 'user_id,client_mutation_id' })
      : supabase.from('meal_entries').insert(row);
    const { error } = await query.select('id').single();
    throwIf(error);
  }

  async function deleteMeal(id) {
    await requireUser();
    if (!id) throw new Error('That meal is missing');
    const { error } = await supabase.from('meal_entries').delete().eq('id', id);
    throwIf(error);
  }

  const FOOD_SOURCES = ['manual', 'openfoodfacts', 'usda', 'fatsecret'];

  function foodSource(value) {
    const source = String(value || 'manual');
    if (!FOOD_SOURCES.includes(source)) throw new Error('Unknown food source');
    return source;
  }

  function emptyToNull(value) {
    const text = String(value || '').trim();
    return text || null;
  }

  function foodRow(user, body) {
    const grams = body.grams == null || body.grams === '' ? null : num(body.grams, 'Grams', 0, 10000);
    return {
      user_id: user.id,
      name: requiredText(body.name, 'Name', 200),
      brand: clip(body.brand, 200),
      serving_label: clip(body.serving || '1 serving', 80) || '1 serving',
      serving_qty: body.servingQty == null || body.servingQty === '' ? null : num(body.servingQty, 'Serving size', 0.001, 10000),
      serving_unit: emptyToNull(clip(body.servingUnit, 40)),
      serving_grams: grams,
      calories: num(body.calories || 0, 'Calories', 0, 20000),
      protein: num(body.protein || 0, 'Protein', 0, 2000),
      carbs: num(body.carbs || 0, 'Carbs', 0, 2000),
      fat: num(body.fat || 0, 'Fat', 0, 2000),
      source: foodSource(body.source),
      source_id: emptyToNull(clip(body.sourceId, 80)),
      serving_source_id: emptyToNull(clip(body.servingId, 80)),
      verified: body.verified === true
    };
  }

  async function saveFood(body) {
    const user = await requireUser();
    const row = foodRow(user, body);
    if (body.id) {
      const { error } = await supabase.from('foods').update(row).eq('id', body.id);
      throwIf(error);
      return;
    }
    const { error } = await supabase.from('foods').insert(row).select('id').single();
    throwIf(error);
  }

  async function deleteFood(id) {
    await requireUser();
    if (!id) throw new Error('That food is missing');
    const { error } = await supabase.from('foods').update({
      archived_at: new Date().toISOString(),
      merged_into: null
    }).eq('id', id);
    if (error && /archived_at|column|schema cache/i.test(error.message || '')) {
      throw new Error('Run migration 0004 in the Supabase SQL editor, then try again.');
    }
    throwIf(error);
  }

  async function ensureFood(user, body) {
    if (body.foodId) return body.foodId;
    const source = foodSource(body.source);
    const sourceId = emptyToNull(clip(body.sourceId, 80));
    if (source !== 'manual' && sourceId) {
      const { data, error } = await supabase.from('foods').select('id').eq('source', source).eq('source_id', sourceId).is('archived_at', null).maybeSingle();
      throwIf(error);
      if (data && data.id) return data.id;
    }
    const row = foodRow(user, body);
    const { data, error } = await supabase.from('foods').insert(row).select('id').single();
    throwIf(error);
    return data.id;
  }

  async function logFood(body) {
    const user = await requireUser();
    const date = body.date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) throw new Error('bad date');
    const servings = num(body.servings == null || body.servings === '' ? 1 : body.servings, 'Servings', 0.001, 100);
    const per = {
      calories: num(body.calories || 0, 'Calories', 0, 20000),
      protein: num(body.protein || 0, 'Protein', 0, 2000),
      carbs: num(body.carbs || 0, 'Carbs', 0, 2000),
      fat: num(body.fat || 0, 'Fat', 0, 2000)
    };
    const foodId = body.saveFood === false ? null : await ensureFood(user, { ...body, calories: per.calories, protein: per.protein, carbs: per.carbs, fat: per.fat });
    const row = {
      user_id: user.id,
      eaten_on: date,
      meal_slot: requiredText(body.meal || 'Other', 'Meal', 40),
      food_id: foodId,
      name: requiredText(body.name, 'Name', 200),
      brand: clip(body.brand, 200),
      servings,
      calories: num(per.calories * servings, 'Calories', 0, 20000),
      protein: num(per.protein * servings, 'Protein', 0, 2000),
      carbs: num(per.carbs * servings, 'Carbs', 0, 2000),
      fat: num(per.fat * servings, 'Fat', 0, 2000),
      source: 'app',
      client_mutation_id: body.clientMutationId || null
    };
    const query = row.client_mutation_id
      ? supabase.from('meal_entries').upsert(row, { onConflict: 'user_id,client_mutation_id' })
      : supabase.from('meal_entries').insert(row);
    const { error } = await query.select('id').single();
    throwIf(error);
  }

  async function mergeFoods(body) {
    await requireUser();
    const canonicalId = String(body.canonicalId || '');
    const duplicateIds = Array.isArray(body.duplicateIds) ? [...new Set(body.duplicateIds.filter(id => id && id !== canonicalId))] : [];
    if (!canonicalId || !duplicateIds.length) throw new Error('Pick a food to keep and at least one duplicate');
    const { error } = await supabase.rpc('merge_foods', { p_canonical: canonicalId, p_duplicates: duplicateIds });
    throwIf(error);
  }

  async function undoFoodMerge(body) {
    await requireUser();
    const id = body.id || body.mergeId;
    if (!id) throw new Error('That merge is missing');
    const { error } = await supabase.rpc('undo_food_merge', { p_merge: id });
    throwIf(error);
  }

  async function splitByMode(mode) {
    if (mode !== 'semester' && mode !== 'break') throw new Error('unknown split');
    const { data, error } = await supabase.from('splits').select('id, mode').eq('mode', mode).is('archived_at', null).limit(1);
    throwIf(error);
    const splitRow = data && data[0];
    if (!splitRow) throw new Error('That split is not in Supabase yet');
    return splitRow;
  }

  async function dayByWeekday(splitId, weekday, titleIfCreate, userId) {
    const { data, error } = await supabase.from('split_days').select('id, title, weekday, sort_order').eq('split_id', splitId).eq('weekday', weekday).maybeSingle();
    throwIf(error);
    if (data) return data;
    if (titleIfCreate == null) throw new Error('That day is not on this split yet');
    const { data: created, error: insertError } = await supabase.from('split_days').insert({
      user_id: userId,
      split_id: splitId,
      weekday,
      sort_order: weekday,
      title: titleIfCreate
    }).select('id, title, weekday, sort_order').single();
    throwIf(insertError);
    return created;
  }

  async function saveDay(body) {
    const user = await requireUser();
    const weekday = weekdayNumber(body.day || body.weekday);
    if (!weekday) throw new Error('Pick a day');
    const title = requiredText(body.title, 'Focus', 80);
    const plan = await splitByMode(body.mode);
    const day = await dayByWeekday(plan.id, weekday, title, user.id);
    if (day.title === title) return;
    const { error } = await supabase.from('split_days').update({ title }).eq('id', day.id);
    throwIf(error);
  }

  async function nextSort(table, column, id) {
    const { data, error } = await supabase.from(table).select('sort_order').eq(column, id).order('sort_order', { ascending: false }).limit(1);
    throwIf(error);
    return data && data[0] ? Number(data[0].sort_order) + 1 : 0;
  }

  async function saveExercise(body) {
    const user = await requireUser();
    const weekday = weekdayNumber(body.day || body.weekday);
    if (!weekday) throw new Error('Pick a day');
    const name = requiredText(body.name, 'Exercise', 200);
    const setsLabel = clip(body.sets, 80);
    const parsed = parseSetsReps(setsLabel);
    const patch = {
      name,
      sets_label: setsLabel,
      sets: parsed.sets,
      reps: parsed.reps,
      rest: clip(body.rest, 80),
      notes: clip(body.notes, 400)
    };
    if (body.id) {
      const { error } = await supabase.from('exercises').update(patch).eq('id', body.id);
      throwIf(error);
      return;
    }
    const plan = await splitByMode(body.mode);
    const day = await dayByWeekday(plan.id, weekday, clip(body.focus, 80) || weekdayName(weekday), user.id);
    const sort = await nextSort('exercises', 'split_day_id', day.id);
    const { error } = await supabase.from('exercises').insert({
      ...patch,
      user_id: user.id,
      split_day_id: day.id,
      sort_order: sort,
      number_label: String(sort + 1)
    }).select('id').single();
    throwIf(error);
  }

  async function deleteExercise(id) {
    await requireUser();
    if (!id) throw new Error('That exercise is missing');
    const { error } = await supabase.from('exercises').delete().eq('id', id);
    throwIf(error);
  }

  async function writeSort(table, pairs, withNumber) {
    for (const pair of pairs) {
      const patch = { sort_order: pair.sort };
      if (withNumber) patch.number_label = pair.number;
      const { error } = await supabase.from(table).update(patch).eq('id', pair.id);
      throwIf(error);
    }
  }

  async function reorderExercises(body) {
    await requireUser();
    const ids = Array.isArray(body.ids) ? body.ids.filter(Boolean) : [];
    if (ids.length < 2) return;
    await writeSort('exercises', ids.map((id, index) => ({ id, sort: 1000 + index })), false);
    await writeSort('exercises', ids.map((id, index) => ({ id, sort: index, number: String(index + 1) })), true);
  }

  const SECTION_TITLE = { abs: 'Abs', cardio: 'Cardio', extra: 'Extras' };

  async function loadBlocks() {
    const { data, error } = await supabase.from('extra_blocks').select('id, title, sort_order, kind').order('sort_order', { ascending: true });
    throwIf(error);
    return data || [];
  }

  async function ensureBlock(user, section) {
    const rows = await loadBlocks();
    const matches = rows.filter(block => extraSection(block.title) === section && block.kind !== 'info');
    if (section === 'extra') {
      const generic = matches.find(block => /^(extras|other)$/i.test(String(block.title || '').trim()));
      if (generic) return generic;
    } else if (matches[0]) return matches[0];
    const sort = rows.reduce((max, block) => Math.max(max, Number(block.sort_order) || 0), -1) + 1;
    const { data, error } = await supabase.from('extra_blocks').insert({
      user_id: user.id,
      title: SECTION_TITLE[section] || 'Extras',
      kind: 'checks',
      sort_order: sort,
      section_banner: ''
    }).select('id, title, sort_order, kind').single();
    throwIf(error);
    return data;
  }

  async function setItemDays(user, itemId, days) {
    const wanted = new Set(normalizeDays(days).map(weekdayNumber));
    const { data, error } = await supabase.from('extra_checks').select('id, weekday, done').eq('item_id', itemId);
    throwIf(error);
    for (const row of data || []) {
      if (wanted.has(row.weekday)) continue;
      const { error: deleteError } = await supabase.from('extra_checks').delete().eq('id', row.id);
      throwIf(deleteError);
    }
    for (const weekday of wanted) {
      if ((data || []).some(row => row.weekday === weekday)) continue;
      const { error: insertError } = await supabase.from('extra_checks').insert({
        user_id: user.id,
        item_id: itemId,
        weekday,
        done: false
      });
      throwIf(insertError);
    }
  }

  async function saveExtra(body) {
    const user = await requireUser();
    const section = body.section === 'abs' || body.section === 'cardio' ? body.section : 'extra';
    const name = requiredText(body.name, 'Name', 200);
    const meta = clip(body.meta, 200);
    const note = clip(body.note, 400);
    const blocks = await loadBlocks();
    let itemId = body.id || '';
    let block;
    if (itemId) {
      const { data: current, error } = await supabase.from('extra_items').select('id, block_id, sort_order').eq('id', itemId).maybeSingle();
      throwIf(error);
      if (!current) throw new Error('That extra is gone. Refresh and try again.');
      const currentBlock = blocks.find(row => row.id === current.block_id);
      const currentSection = currentBlock ? extraSection(currentBlock.title) : 'extra';
      block = currentBlock && currentSection === section ? currentBlock : await ensureBlock(user, section);
      let sort = current.sort_order;
      if (current.block_id !== block.id) sort = await nextSort('extra_items', 'block_id', block.id);
      const { error: updateError } = await supabase.from('extra_items').update({
        block_id: block.id,
        name,
        meta,
        note,
        sort_order: sort
      }).eq('id', itemId);
      throwIf(updateError);
    } else {
      block = await ensureBlock(user, section);
      const sort = await nextSort('extra_items', 'block_id', block.id);
      const { data: created, error } = await supabase.from('extra_items').insert({
        user_id: user.id,
        block_id: block.id,
        name,
        meta,
        note,
        sort_order: sort
      }).select('id').single();
      throwIf(error);
      itemId = created.id;
    }
    if (Array.isArray(body.days) && block.kind !== 'info') await setItemDays(user, itemId, body.days);
  }

  async function deleteExtra(id) {
    await requireUser();
    if (!id) throw new Error('That extra is missing');
    const { error: checksError } = await supabase.from('extra_checks').delete().eq('item_id', id);
    throwIf(checksError);
    const { error } = await supabase.from('extra_items').delete().eq('id', id);
    throwIf(error);
  }

  async function reorderExtras(body) {
    await requireUser();
    const ids = Array.isArray(body.ids) ? body.ids.filter(Boolean) : [];
    if (ids.length < 2) return;
    await writeSort('extra_items', ids.map((id, index) => ({ id, sort: 1000 + index })), false);
    await writeSort('extra_items', ids.map((id, index) => ({ id, sort: index })), false);
  }

  async function mutate(body) {
    const op = body && body.op;
    if (op === 'saveGoals') { await saveGoals(body); return dashboard(); }
    if (op === 'saveMeal') { await saveMeal(body); return dashboard(); }
    if (op === 'deleteMeal') { await deleteMeal(body.id); return dashboard(); }
    if (op === 'saveFood') { await saveFood(body); return dashboard(); }
    if (op === 'deleteFood') { await deleteFood(body.id); return dashboard(); }
    if (op === 'logFood') { await logFood(body); return dashboard(); }
    if (op === 'mergeFoods') { await mergeFoods(body); return dashboard(); }
    if (op === 'undoFoodMerge') { await undoFoodMerge(body); return dashboard(); }
    if (op === 'saveDay') { await saveDay(body); return split(); }
    if (op === 'saveExercise') { await saveExercise(body); return split(); }
    if (op === 'deleteExercise') { await deleteExercise(body.id); return split(); }
    if (op === 'reorderExercises') { await reorderExercises(body); return split(); }
    if (op === 'saveExtra') { await saveExtra(body); return split(); }
    if (op === 'deleteExtra') { await deleteExtra(body.id); return split(); }
    if (op === 'reorderExtras') { await reorderExtras(body); return split(); }
    throw new Error('unknown action');
  }

  async function handle(extra) {
    const action = parseAction(extra);
    if (!action.action) return dashboard();
    if (action.action === 'add') return add(action);
    if (action.action === 'split') return split();
    if (action.action === 'splitDone') return splitDone(action);
    throw new Error('unknown action');
  }

  return {
    handle, mutate, dashboard, add, split, splitDone, listReminders, saveReminder, logMeal,
    saveGoals, saveMeal, deleteMeal, saveFood, deleteFood, logFood, mergeFoods, undoFoodMerge, saveDay, saveExercise, deleteExercise,
    reorderExercises, saveExtra, deleteExtra, reorderExtras
  };
}
