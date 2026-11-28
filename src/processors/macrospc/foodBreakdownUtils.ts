import { isMetadataLine } from '../macros/weight';

/**
 * Pure helpers for the macrospc "food contribution breakdown". Free of
 * Obsidian/plugin imports so the aggregation/sorting/filtering logic can be
 * unit-tested in isolation.
 */

export interface FoodContribution {
  name: string;
  protein: number;
  fat: number;
  carbs: number;
  calories: number;
}

export type MacroKey = 'protein' | 'fat' | 'carbs';

/**
 * Parse block lines into a list of food item texts (bullet content or
 * standalone lines), skipping metadata and meal/group headers. Mirrors the
 * line iteration in `MacroService.calculateMacrosFromLinesAsync`.
 */
export function parseFoodItems(lines: string[]): string[] {
  const items: string[] = [];
  let currentMeal = '';

  for (const line of lines) {
    if (line.toLowerCase().startsWith('meal:')) {
      currentMeal = line.substring(5).trim();
    } else if (line.startsWith('-') && currentMeal) {
      items.push(line.substring(1).trim());
    } else if (!line.startsWith('-') && !isMetadataLine(line)) {
      currentMeal = '';
      items.push(line);
    }
  }

  return items;
}

/**
 * Merge contributions by food name (case-insensitive), summing each macro. This
 * is sum-preserving: the merged totals equal the input totals.
 */
export function mergeFoodContributions(entries: FoodContribution[]): FoodContribution[] {
  const map = new Map<string, FoodContribution>();
  for (const e of entries) {
    const key = e.name.toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.protein += e.protein;
      existing.fat += e.fat;
      existing.carbs += e.carbs;
      existing.calories += e.calories;
    } else {
      map.set(key, { ...e });
    }
  }
  return Array.from(map.values());
}

/** Sort contributions descending by the given macro (returns a new array). */
export function sortByMacro(entries: FoodContribution[], macro: MacroKey): FoodContribution[] {
  return [...entries].sort((a, b) => b[macro] - a[macro]);
}

/** Filter out foods with zero contribution to the given macro (returns a new array). */
export function filterNonZero(entries: FoodContribution[], macro: MacroKey): FoodContribution[] {
  return entries.filter((e) => e[macro] > 0);
}
