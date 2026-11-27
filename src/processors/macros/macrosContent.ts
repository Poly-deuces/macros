import {
  extractWeightFromLines,
  isMetadataLine,
  isWeightLine,
  serializeWeightLine,
  isValidBodyWeight,
} from './weight';

/**
 * Pure helpers for parsing/serializing a `macros` block's food content into the
 * structured form used by the "add food" write-back pipeline. Kept free of
 * Obsidian/plugin imports so the weight-preservation behaviour can be unit
 * tested in isolation.
 */

export interface MacrosStructure {
  meals: Map<string, Map<string, number>>; // mealName -> (foodName -> quantity)
  individualItems: Map<string, number>; // foodName -> quantity
  weight: number | null; // body-weight snapshot (kg)
}

export interface NewItemsStructure {
  meals: Map<string, Map<string, number>>;
  individualItems: Map<string, number>;
}

/**
 * Parse item text into a food name + quantity. No food-file lookup (items in
 * this pipeline always carry a `:qty` suffix); a missing quantity defaults to
 * 100g.
 */
export function parseItemText(itemText: string): { foodName: string; quantity: number } {
  if (itemText.includes(':')) {
    const parts = itemText.split(':').map((s) => s.trim());
    const foodName = parts[0];
    const quantityStr = parts[1];
    const quantity = parseFloat(quantityStr.replace(/g$/i, '')) || 0;
    return { foodName, quantity };
  }
  return { foodName: itemText.trim(), quantity: 100 };
}

/**
 * Parse existing macros block content into a structured format. `weight:` is
 * recognised as metadata (captured into `structure.weight`) and every other
 * metadata line is skipped, never treated as a food record.
 */
export function parseMacrosContent(
  blockContent: string,
  parseItem: (itemText: string) => { foodName: string; quantity: number } = parseItemText
): MacrosStructure {
  const lines = blockContent
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l !== '' && !l.startsWith('interactive:'));

  const structure: MacrosStructure = {
    meals: new Map(),
    individualItems: new Map(),
    weight: null,
  };

  let currentMealName: string | null = null;

  for (const line of lines) {
    if (isWeightLine(line)) {
      if (structure.weight === null) {
        structure.weight = extractWeightFromLines([line]);
      }
      continue;
    }
    if (isMetadataLine(line)) {
      continue;
    }
    if (line.toLowerCase().startsWith('meal:')) {
      currentMealName = line.substring(5).trim();

      if (!structure.meals.has(currentMealName)) {
        structure.meals.set(currentMealName, new Map());
      }
    } else if (line.startsWith('-') && currentMealName) {
      const itemText = line.substring(1).trim();
      const { foodName, quantity } = parseItem(itemText);

      if (foodName) {
        const mealItems = structure.meals.get(currentMealName);
        if (mealItems) {
          const existingQuantity = mealItems.get(foodName) || 0;
          mealItems.set(foodName, existingQuantity + quantity);
        }
      }
    } else if (!line.startsWith('-') && !line.toLowerCase().startsWith('meal:')) {
      currentMealName = null;
      const { foodName, quantity } = parseItem(line);

      if (foodName) {
        const existingQuantity = structure.individualItems.get(foodName) || 0;
        structure.individualItems.set(foodName, existingQuantity + quantity);
      }
    }
  }

  return structure;
}

/**
 * Merge new interactive items into an existing structure. The existing body
 * weight snapshot is always preserved; new items never carry a weight.
 */
export function mergeMacrosStructures(
  existing: MacrosStructure,
  newItems: NewItemsStructure
): MacrosStructure {
  const merged: MacrosStructure = {
    meals: new Map(existing.meals),
    individualItems: new Map(existing.individualItems),
    weight: existing.weight,
  };

  for (const [mealName, newMealItems] of newItems.meals) {
    if (!merged.meals.has(mealName)) {
      merged.meals.set(mealName, new Map(newMealItems));
    } else {
      const existingMealItems = merged.meals.get(mealName);
      if (existingMealItems) {
        for (const [foodName, quantity] of newMealItems) {
          const existingQuantity = existingMealItems.get(foodName) || 0;
          existingMealItems.set(foodName, existingQuantity + quantity);
        }
      }
    }
  }

  for (const [foodName, quantity] of newItems.individualItems) {
    const existingQuantity = merged.individualItems.get(foodName) || 0;
    merged.individualItems.set(foodName, existingQuantity + quantity);
  }

  return merged;
}

/**
 * Serialize a structure back into block content lines. Emits exactly one
 * `weight:` line (the snapshot, or the seeded default when the block has none
 * and a valid default is supplied), then meals and individual items.
 */
export function generateMacrosContent(
  structure: MacrosStructure,
  defaultWeightKg: number | null | undefined
): string {
  const lines: string[] = [];

  if (structure.weight !== null) {
    lines.push(serializeWeightLine(structure.weight));
  } else if (isValidBodyWeight(defaultWeightKg)) {
    lines.push(serializeWeightLine(defaultWeightKg));
  }

  for (const [mealName, mealItems] of structure.meals) {
    lines.push(`meal:${mealName}`);
    for (const [foodName, quantity] of mealItems) {
      lines.push(`- ${foodName}:${quantity}g`);
    }
  }

  for (const [foodName, quantity] of structure.individualItems) {
    lines.push(`${foodName}:${quantity}g`);
  }

  return lines.join('\n');
}
