import { AI_MICRONUTRIENT_KEYS, RawNutrition, ValidatedNutrition } from './types';

/**
 * Locally validate and normalise the raw JSON returned by a vision model into
 * a `ValidatedNutrition`. Pure and free of Obsidian/plugin imports so it can be
 * unit-tested in isolation.
 *
 * Invariants:
 * - missing / unreadable -> `null`
 * - a genuine printed zero -> `0`
 * - negative / non-finite / malformed -> `null`
 * - calories are normalised to kcal (kJ input converted via /4.184)
 * - micronutrients are filtered to the canonical key whitelist
 * - an Atwater consistency check is emitted as a *warning only* (never blocks)
 */

const KCAL_PER_KJ = 1 / 4.184;

const UNIT_ALIASES: Record<string, string> = {
  gram: 'g',
  grams: 'g',
  milliliter: 'ml',
  milliliters: 'ml',
  'fl oz': 'fl_oz',
  'fluid ounce': 'fl_oz',
  tablespoon: 'tbsp',
  tablespoons: 'tbsp',
  teaspoon: 'tsp',
  teaspoons: 'tsp',
  cup: 'cup',
  cups: 'cup',
  ounce: 'oz',
  ounces: 'oz',
  slice: 'slice',
  slices: 'slice',
  piece: 'piece',
  pieces: 'piece',
};

/** Coerce an unknown value to a non-negative finite number (null when invalid/missing). */
export function toNonNegativeNumber(v: unknown): number | null {
  if (typeof v === 'number') {
    return Number.isFinite(v) && v >= 0 ? v : null;
  }
  if (typeof v === 'string') {
    const s = v.trim();
    if (s === '') return null;
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }
  return null;
}

function toStringOrNull(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim();
  return s === '' ? null : s;
}

function normalizeUnit(v: unknown): string | null {
  const raw = toStringOrNull(v);
  if (raw === null) return null;
  const lower = raw.toLowerCase();
  return UNIT_ALIASES[lower] ?? lower;
}

function isKj(v: unknown): boolean {
  return typeof v === 'string' && v.trim().toLowerCase() === 'kj';
}

function extractMicronutrients(v: unknown): Record<string, number> {
  const result: Record<string, number> = {};
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return result;

  for (const key of AI_MICRONUTRIENT_KEYS) {
    const value = (v as Record<string, unknown>)[key];
    const num = toNonNegativeNumber(value);
    if (num !== null) result[key] = num;
  }
  return result;
}

export function validateNutrition(raw: unknown): ValidatedNutrition {
  const warnings: string[] = [];
  const source: RawNutrition =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? raw : {};

  const name = toStringOrNull(source.name);
  const servingAmount = toNonNegativeNumber(source.serving_amount);
  const servingUnit = normalizeUnit(source.serving_unit);

  let calories = toNonNegativeNumber(source.calories);
  if (calories !== null && isKj(source.energy_unit)) {
    calories = Math.round(calories * KCAL_PER_KJ * 10) / 10;
  }

  const protein = toNonNegativeNumber(source.protein);
  const fat = toNonNegativeNumber(source.fat);
  const carbs = toNonNegativeNumber(source.carbs);
  const micronutrients = extractMicronutrients(source.micronutrients);

  // Atwater consistency check (warning only — never blocks the user).
  if (calories !== null && protein !== null && fat !== null && carbs !== null) {
    const atwater = 4 * protein + 9 * fat + 4 * carbs;
    const diff = Math.abs(calories - atwater);
    if (diff > Math.max(20, 0.15 * calories)) {
      warnings.push(
        `Atwater check: ${calories} kcal is inconsistent with protein/fat/carbs (~${atwater.toFixed(0)} kcal).`
      );
    }
  }

  const missingCoreFields: string[] = [];
  if (name === null) missingCoreFields.push('name');
  if (servingAmount === null) missingCoreFields.push('serving');
  if (calories === null) missingCoreFields.push('calories');
  if (protein === null) missingCoreFields.push('protein');
  if (fat === null) missingCoreFields.push('fat');
  if (carbs === null) missingCoreFields.push('carbs');

  return {
    name,
    servingAmount,
    servingUnit,
    calories,
    protein,
    fat,
    carbs,
    micronutrients,
    warnings,
    missingCoreFields,
  };
}
