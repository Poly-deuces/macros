import { VisionImage } from './types';

/**
 * Fixed prompt templates for the two independent vision extractions. Both ask
 * for machine-parseable JSON and explicitly forbid fabrication (missing values
 * are `null`, never guessed). The nutrition prompt emphasises row-by-row reading
 * so each nutrient is matched to its value in the same column.
 */

export interface VisionPrompt {
  system: string;
  user: string | unknown[];
}

function imageContent(image: VisionImage): unknown[] {
  return [
    {
      type: 'image_url',
      image_url: { url: `data:${image.mimeType};base64,${image.base64}` },
    },
  ];
}

const NUTRITION_SYSTEM = `Read the nutrition table row by row, carefully matching each nutrient to its value in the same column.
Prefer values per 100g or 100ml. Keep all values on the same serving basis. Convert energy to kcal and macronutrients to grams.
Return JSON only:
{
  "name": null,
  "serving_amount": null,
  "serving_unit": null,
  "calories": null,
  "protein": null,
  "fat": null,
  "carbs": null
}
Use null for missing or unreadable values. Never guess.`;

const INGREDIENTS_SYSTEM = `Transcribe the complete ingredients list exactly as printed, including sub-ingredients, percentages, additive codes, and allergen statements.
Preserve the original wording, language, and order.
Return JSON only:
{
  "ingredients": null
}
Use null if the ingredients list is unreadable or absent.`;

export function buildNutritionPrompt(image: VisionImage): VisionPrompt {
  return { system: NUTRITION_SYSTEM, user: imageContent(image) };
}

export function buildIngredientsPrompt(image: VisionImage): VisionPrompt {
  return { system: INGREDIENTS_SYSTEM, user: imageContent(image) };
}
