// Pure food-search helpers. No API keys and no network.
// The browser uses these for Recent, My Foods, duplicate preview, and ranking.
// The edge function uses the same normalizers so tests cover the live path.

export const FOOD_SOURCES = ['manual', 'openfoodfacts', 'usda', 'fatsecret'];

const FLAVOR = new Set(['vanilla', 'chocolate', 'strawberry', 'plain', 'berry', 'banana']);
const NAME_NOISE = new Set([
  'oz', 'fl', 'ml', 'g', 'kg', 'lb', 'lbs', 'cup', 'cups',
  'large', 'medium', 'small', 'original', 'the', 'and'
]);

export function fold(value) {
  return String(value || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\s+/g, ' ').trim();
}

// Drops parentheticals, "x2", and a trailing size so "Diet Coke (medium)"
// and "Eggs (large) x2" can be recognized as the same food.
export function canonicalName(value) {
  let text = String(value || '').toLowerCase();
  text = text.replace(/\([^)]*\)/g, ' ');
  text = text.replace(/\bx\s*\d+\b/g, ' ');
  text = text.replace(/\b\d+(?:\.\d+)?\s*(?:fl\s*oz|oz|ml|g|kg|lb|lbs|cup|cups)\b/g, ' ');
  text = text.replace(/[^a-z0-9]+/g, ' ');
  return text.split(' ').filter(token => token && !NAME_NOISE.has(token) && !/^\d+$/.test(token)).join(' ');
}

function round3(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 1000) / 1000;
}

function num(value) {
  if (value == null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? round3(n) : null;
}

export function sourceLabel(source) {
  if (source === 'usda') return 'USDA FoodData Central';
  if (source === 'openfoodfacts') return 'Open Food Facts';
  if (source === 'fatsecret') return 'fatsecret';
  if (source === 'mine' || source === 'manual') return 'My foods';
  return 'Food';
}

function oneServing(hit) {
  return {
    id: hit.servingId || '',
    description: hit.serving || '1 serving',
    grams: hit.grams == null ? null : num(hit.grams),
    calories: round3(hit.calories),
    protein: round3(hit.protein),
    carbs: round3(hit.carbs),
    fat: round3(hit.fat)
  };
}

export function shapeHit(hit) {
  const row = hit || {};
  const base = oneServing(row);
  const servings = Array.isArray(row.servings) && row.servings.length
    ? row.servings.map(serving => ({
      id: serving.id || '',
      description: serving.description || serving.serving || '1 serving',
      grams: serving.grams == null ? null : num(serving.grams),
      calories: round3(serving.calories),
      protein: round3(serving.protein),
      carbs: round3(serving.carbs),
      fat: round3(serving.fat)
    }))
    : [base];
  const first = servings[0];
  return {
    id: row.id || '',
    name: String(row.name || '').trim(),
    brand: String(row.brand || '').trim(),
    serving: first.description,
    grams: first.grams,
    calories: first.calories,
    protein: first.protein,
    carbs: first.carbs,
    fat: first.fat,
    source: row.source || 'manual',
    sourceId: String(row.sourceId || row.source_id || ''),
    servingId: first.id || String(row.servingId || ''),
    verified: row.verified === true,
    url: row.url || '',
    servings
  };
}

function listOf(value) {
  if (!value) return [];
  return Array.isArray(value) ? value : [value];
}

export function normalizeOpenFoodFacts(product) {
  if (!product || typeof product !== 'object') return null;
  const name = String(product.product_name || product.product_name_en || '').trim();
  if (!name) return null;
  const nutriments = product.nutriments || {};
  const perServing = nutriments['energy-kcal_serving'] != null || nutriments.proteins_serving != null;
  const calories = num(perServing ? nutriments['energy-kcal_serving'] : nutriments['energy-kcal_100g']);
  if (calories == null) return null;
  const states = listOf(product.states_tags).map(tag => String(tag));
  return shapeHit({
    name,
    brand: String(product.brands || '').split(',')[0].trim(),
    serving: perServing ? (product.serving_size || '1 serving') : '100 g',
    grams: perServing ? num(product.serving_quantity) : 100,
    calories,
    protein: num(perServing ? nutriments.proteins_serving : nutriments.proteins_100g) || 0,
    carbs: num(perServing ? nutriments.carbohydrates_serving : nutriments.carbohydrates_100g) || 0,
    fat: num(perServing ? nutriments.fat_serving : nutriments.fat_100g) || 0,
    source: 'openfoodfacts',
    sourceId: String(product.code || product._id || ''),
    verified: states.includes('en:nutrition-facts-completed') && Number(product.completeness) >= 0.9 && states.includes('en:checked'),
    url: product.url || (product.code ? 'https://world.openfoodfacts.org/product/' + product.code : '')
  });
}

function usdaNutrient(food, ids, numbers) {
  const list = food.foodNutrients || [];
  const hit = list.find(row => ids.includes(row.nutrientId) || numbers.includes(String(row.nutrientNumber || '')));
  return hit ? num(hit.value) : null;
}

export function normalizeUsda(food) {
  if (!food || typeof food !== 'object') return null;
  const name = String(food.description || food.lowercaseDescription || '').trim();
  if (!name) return null;
  let calories = usdaNutrient(food, [1008], ['208']);
  if (calories == null) {
    const kj = usdaNutrient(food, [1062, 2047], ['268']);
    if (kj != null) calories = round3(kj / 4.184);
  }
  if (calories == null) return null;
  const dataType = String(food.dataType || '');
  const branded = dataType === 'Branded';
  const household = String(food.householdServingFullText || '').trim();
  const amount = num(food.servingSize);
  const unit = String(food.servingSizeUnit || '').trim();
  const serving = branded
    ? (household || (amount ? amount + ' ' + (unit || 'g') : '1 serving'))
    : '100 g';
  const grams = branded ? (unit.toLowerCase() === 'g' ? amount : null) : 100;
  return shapeHit({
    name,
    brand: String(food.brandName || food.brandOwner || '').trim(),
    serving,
    grams,
    calories,
    protein: usdaNutrient(food, [1003], ['203']) || 0,
    carbs: usdaNutrient(food, [1005], ['205']) || 0,
    fat: usdaNutrient(food, [1004], ['204']) || 0,
    source: 'usda',
    sourceId: String(food.fdcId || ''),
    verified: dataType === 'Foundation' || dataType === 'SR Legacy',
    url: food.fdcId ? 'https://fdc.nal.usda.gov/food-details/' + food.fdcId + '/nutrients' : ''
  });
}

function fatSecretServing(serving) {
  const unit = String(serving.metric_serving_unit || '').toLowerCase();
  return {
    id: String(serving.serving_id || ''),
    description: String(serving.serving_description || '1 serving'),
    grams: unit === 'g' ? num(serving.metric_serving_amount) : null,
    calories: num(serving.calories) || 0,
    protein: num(serving.protein) || 0,
    carbs: num(serving.carbohydrate) || 0,
    fat: num(serving.fat) || 0,
    isDefault: String(serving.is_default || '') === '1'
  };
}

export function normalizeFatSecret(food) {
  if (!food || typeof food !== 'object') return null;
  const name = String(food.food_name || '').trim();
  if (!name) return null;
  const servings = listOf(food.servings && food.servings.serving).map(fatSecretServing).filter(serving => serving.description);
  if (!servings.length) return null;
  const preferred = servings.find(serving => serving.isDefault) || servings[0];
  const ordered = [preferred, ...servings.filter(serving => serving !== preferred)];
  return shapeHit({
    name,
    brand: String(food.brand_name || '').trim(),
    source: 'fatsecret',
    sourceId: String(food.food_id || ''),
    verified: food.verified === true || String(food.verified || '') === 'true',
    url: food.food_url || '',
    servings: ordered
  });
}

function sourceWeight(source) {
  if (source === 'mine' || source === 'manual') return 5;
  if (source === 'usda') return 4;
  if (source === 'fatsecret') return 3;
  if (source === 'openfoodfacts') return 2;
  return 1;
}

function historyHit(hit, history) {
  const name = fold(hit.name);
  const brand = fold(hit.brand);
  return (history || []).some(row => {
    const theirs = fold(row.name || row.item);
    if (!theirs || theirs !== name) return false;
    const theirBrand = fold(row.brand);
    return !theirBrand || !brand || theirBrand === brand;
  });
}

export function scoreHit(hit, query, history) {
  const q = fold(query);
  const name = fold(hit.name);
  const brand = fold(hit.brand);
  if (!q || !name) return 0;
  let score = 0;
  if (name === q) score += 100;
  else if (name.startsWith(q)) score += 70;
  else if (name.includes(q)) score += 40;
  const tokens = q.split(' ').filter(Boolean);
  const matched = tokens.filter(token => name.includes(token) || brand.includes(token)).length;
  if (!matched) return 0;
  score += matched * 8;
  if (tokens.length && matched === tokens.length) score += 12;
  if (brand && (q === brand || q.includes(brand) || brand.includes(q))) score += 25;
  if (historyHit(hit, history)) score += 30;
  if (hit.verified) score += 5;
  score += sourceWeight(hit.source);
  return score;
}

function caloriesClose(a, b) {
  const left = Number(a) || 0;
  const right = Number(b) || 0;
  if (!left || !right) return true;
  const diff = Math.abs(left - right);
  return diff / Math.max(left, right) <= 0.15;
}

function brandsCompatible(a, b) {
  const left = fold(a);
  const right = fold(b);
  if (!left || !right) return true;
  return left === right || left.includes(right) || right.includes(left);
}

export function sameFood(a, b) {
  const left = canonicalName(a.name);
  const right = canonicalName(b.name);
  if (!left || left !== right) return false;
  if (!brandsCompatible(a.brand, b.brand)) return false;
  return caloriesClose(a.calories, b.calories);
}

export function rankAndDedupe(hits, query, history) {
  const scored = (hits || [])
    .map(hit => shapeHit(hit))
    .filter(hit => hit.name)
    .map(hit => ({ ...hit, score: scoreHit(hit, query, history) }))
    .filter(hit => hit.score > 0);
  scored.sort((a, b) => b.score - a.score || sourceWeight(b.source) - sourceWeight(a.source) || Number(b.verified) - Number(a.verified) || a.name.localeCompare(b.name));
  const kept = [];
  for (const hit of scored) {
    if (kept.some(other => sameFood(other, hit))) continue;
    kept.push(hit);
  }
  return kept;
}

export function recentFoods(meals, library) {
  const byId = new Map((library || []).filter(food => food && food.id && !food.archived).map(food => [food.id, food]));
  const indexed = (meals || []).map((meal, index) => ({ meal, index }));
  indexed.sort((a, b) => {
    const stamp = String(b.meal.loggedAt || b.meal.date || '').localeCompare(String(a.meal.loggedAt || a.meal.date || ''));
    if (stamp) return stamp;
    return b.index - a.index;
  });
  const seen = new Set();
  const out = [];
  for (const { meal } of indexed) {
    const saved = meal.foodId ? byId.get(meal.foodId) : null;
    const name = (saved && saved.name) || meal.item || meal.name || '';
    if (!name) continue;
    const key = meal.foodId || (canonicalName(name) + '|' + fold(meal.brand || (saved && saved.brand)));
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const servings = Number(meal.servings) || 1;
    const hit = saved ? shapeHit({
      ...saved,
      serving: saved.serving || saved.serving_label,
      source: saved.source === 'manual' ? 'mine' : (saved.source || 'mine'),
      sourceId: saved.sourceId || saved.source_id || ''
    }) : shapeHit({
      name,
      brand: meal.brand || '',
      serving: '1 serving',
      calories: (Number(meal.cal != null ? meal.cal : meal.calories) || 0) / servings,
      protein: (Number(meal.p != null ? meal.p : meal.protein) || 0) / servings,
      carbs: (Number(meal.c != null ? meal.c : meal.carbs) || 0) / servings,
      fat: (Number(meal.f != null ? meal.f : meal.fat) || 0) / servings,
      source: 'mine'
    });
    if (saved) hit.id = saved.id;
    out.push(hit);
  }
  return out;
}

export function filterFoods(foods, query) {
  const tokens = fold(query).split(' ').filter(Boolean);
  if (!tokens.length) return foods || [];
  return (foods || []).filter(food => {
    const hay = fold((food.name || '') + ' ' + (food.brand || ''));
    return tokens.every(token => hay.includes(token));
  });
}

function chooseCanonical(foods, counts) {
  return [...foods].sort((a, b) => {
    const score = food => {
      let value = (counts[food.id] || 0) * 100;
      if (/\bx\s*\d+/i.test(food.name)) value -= 40;
      if (/\([^)]*\)/.test(food.name)) value -= 15;
      value -= String(food.name || '').length / 1000;
      return value;
    };
    return score(b) - score(a) || String(a.id).localeCompare(String(b.id));
  })[0];
}

function concreteBrands(group, food) {
  const brands = group.map(item => fold(item.brand)).filter(Boolean);
  const mine = fold(food.brand);
  if (!brands.length || !mine) {
    if (!mine) return brands.every(brand => brandsCompatible(brand, brands[0]));
    return true;
  }
  return brands.every(brand => brandsCompatible(brand, mine));
}

function clusterByBrand(foods) {
  const groups = [];
  for (const food of foods) {
    const group = groups.find(rows => rows.every(other => brandsCompatible(other.brand, food.brand)) && concreteBrands(rows, food));
    if (group) group.push(food);
    else groups.push([food]);
  }
  return groups;
}

export function duplicateGroups(foods, meals) {
  const active = (foods || []).filter(food => food && food.id && !food.archived && !food.archived_at);
  const counts = {};
  for (const meal of meals || []) {
    const id = meal.foodId || meal.food_id;
    if (id) counts[id] = (counts[id] || 0) + 1;
  }
  const buckets = new Map();
  for (const food of active) {
    const key = canonicalName(food.name);
    if (!key) continue;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(food);
  }
  const keys = [...buckets.keys()].sort((a, b) => a.length - b.length || a.localeCompare(b));
  const used = new Set();
  const groups = [];
  for (const key of keys) {
    if (used.has(key)) continue;
    used.add(key);
    let items = buckets.get(key).slice();
    if (key.split(' ').length >= 2) {
      for (const other of keys) {
        if (used.has(other) || !other.startsWith(key + ' ')) continue;
        const extra = other.slice(key.length + 1).split(' ');
        if (!extra.length || extra.length > 2 || extra.some(token => !FLAVOR.has(token))) continue;
        items = items.concat(buckets.get(other));
        used.add(other);
      }
    }
    for (const cluster of clusterByBrand(items)) {
      if (cluster.length < 2) continue;
      const canonical = chooseCanonical(cluster, counts);
      const withLogs = food => ({ ...food, logs: counts[food.id] || 0 });
      groups.push({
        key,
        canonical: withLogs(canonical),
        duplicates: cluster.filter(food => food.id !== canonical.id).map(withLogs).sort((a, b) => String(a.name).localeCompare(String(b.name)) || String(a.id).localeCompare(String(b.id)))
      });
    }
  }
  return groups.sort((a, b) => a.canonical.name.localeCompare(b.canonical.name));
}

export function needsFatSecretAttribution(hits) {
  return (hits || []).some(hit => hit && (hit.source === 'fatsecret'));
}

const SAMPLE_HITS = [
  {
    name: 'Oikos Pro Shake',
    brand: 'Oikos',
    serving: '1 bottle',
    grams: 207,
    calories: 140,
    protein: 25,
    carbs: 5,
    fat: 2,
    source: 'usda',
    sourceId: 'fdc-oikos',
    verified: false,
    servings: [
      { id: '', description: '1 bottle', grams: 207, calories: 140, protein: 25, carbs: 5, fat: 2 },
      { id: '', description: '100 g', grams: 100, calories: 68, protein: 12, carbs: 2, fat: 1 }
    ]
  },
  {
    name: 'Oikos Pro Shake Vanilla',
    brand: 'Oikos',
    serving: '1 bottle',
    grams: 207,
    calories: 230,
    protein: 23,
    carbs: 12,
    fat: 3,
    source: 'fatsecret',
    sourceId: 'fs-oikos-vanilla',
    servingId: 'fs-oikos-vanilla-serving',
    verified: false,
    url: 'https://www.fatsecret.com/'
  },
  {
    name: 'Premier Protein Shake',
    brand: 'Premier Protein',
    serving: '1 shake',
    grams: 325,
    calories: 160,
    protein: 30,
    carbs: 5,
    fat: 3,
    source: 'openfoodfacts',
    sourceId: 'off-premier',
    verified: false,
    url: 'https://world.openfoodfacts.org/product/off-premier'
  },
  {
    name: 'Protein shake, ready-to-drink',
    brand: '',
    serving: '100 g',
    grams: 100,
    calories: 60,
    protein: 8,
    carbs: 3,
    fat: 1,
    source: 'usda',
    sourceId: 'fdc-shake',
    verified: true
  },
  {
    name: 'Egg, whole, raw',
    brand: '',
    serving: '100 g',
    grams: 100,
    calories: 143,
    protein: 13,
    carbs: 1,
    fat: 10,
    source: 'usda',
    sourceId: 'fdc-egg',
    verified: true
  }
];

export function sampleSearch(query) {
  const results = rankAndDedupe(SAMPLE_HITS, query || 'oikos', [{ name: 'Oikos Pro Shake', brand: 'Oikos' }]);
  return {
    results,
    sources: { openfoodfacts: 'ok', usda: 'ok', fatsecret: 'ok' },
    attribution: {
      fatsecret: needsFatSecretAttribution(results),
      openfoodfacts: results.some(hit => hit.source === 'openfoodfacts')
    },
    sample: true
  };
}

if (typeof window !== 'undefined') {
  window.JIM_FOOD = {
    fold,
    canonicalName,
    sourceLabel,
    shapeHit,
    recentFoods,
    filterFoods,
    duplicateGroups,
    rankAndDedupe,
    sampleSearch,
    needsFatSecretAttribution,
    scoreHit
  };
}
