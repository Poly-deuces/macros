/**
 * Types for the AI vision (food label) import feature.
 */

/** User-configurable vision model settings (from plugin settings). */
export interface VisionConfig {
  baseUrl: string;
  modelId: string;
  /** 'default' | 'low' | 'medium' | 'high' — omitted from requests when 'default'. */
  reasoningEffort: string;
}

/** A decoded food-label image ready to send to the vision model. */
export interface VisionImage {
  /** Base64-encoded image data (no data: prefix). */
  base64: string;
  /** MIME type, e.g. "image/jpeg". */
  mimeType: string;
}

/** An OpenAI-compatible chat message. `content` is text or a multimodal array. */
export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | unknown[];
}

/**
 * Canonical micronutrient keys the vision model may return. Must be a subset of
 * the plugin's `MICRONUTRIENT_KEYS` so extracted values map onto existing data.
 */
export const AI_MICRONUTRIENT_KEYS = [
  'sodium',
  'fiber',
  'sugar',
  'added_sugar',
  'saturated_fat',
  'cholesterol',
  'calcium',
  'iron',
  'magnesium',
  'potassium',
  'zinc',
  'vitamin_a',
  'vitamin_c',
  'vitamin_d',
  'vitamin_e',
  'vitamin_b12',
  'folate',
] as const;

/** Raw nutrition values extracted from a label, before local validation. */
export interface RawNutrition {
  name?: unknown;
  serving_amount?: unknown;
  serving_unit?: unknown;
  calories?: unknown;
  /** 'kcal' or 'kJ'. Defaults to 'kcal' when absent. */
  energy_unit?: unknown;
  protein?: unknown;
  fat?: unknown;
  carbs?: unknown;
  /** Flat object keyed by canonical micronutrient key. */
  micronutrients?: unknown;
}

/**
 * Validated nutrition facts. Each field is `null` when missing or unrecognised
 * (a genuine zero is preserved as `0`), so the UI can distinguish the two.
 */
export interface ValidatedNutrition {
  name: string | null;
  servingAmount: number | null;
  servingUnit: string | null;
  /** Normalised to kcal. */
  calories: number | null;
  protein: number | null;
  fat: number | null;
  carbs: number | null;
  /** Canonical micronutrient key -> amount (non-negative, finite). */
  micronutrients: Record<string, number>;
  /** Human-readable warnings (e.g. Atwater consistency). */
  warnings: string[];
  /** Names of required core fields the user must complete manually. */
  missingCoreFields: string[];
}
