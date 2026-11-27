import MacrosPlugin from '../main';
import { ChatMessage, ValidatedNutrition, VisionConfig, VisionImage } from './types';
import { buildIngredientsPrompt, buildNutritionPrompt } from './prompts';
import { chatCompletions, testConnection } from './VisionClient';
import { validateNutrition } from './NutritionValidator';

/**
 * Orchestrates the two independent vision extractions (nutrition facts and
 * ingredients). Resolves settings and the SecretStorage-backed API key, then
 * parses and locally validates the model output.
 */

const VISION_API_KEY_SECRET = 'macros-vision-api-key';

/** Read and downscale an image file into a base64 payload for the vision model. */
export async function readImageFile(file: File): Promise<VisionImage> {
  const mimeType = file.type || 'image/jpeg';
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  const base64 = await downscaleDataUrl(dataUrl, 1024);
  return { base64, mimeType };
}

/** Downscale large images (client-side) to cap token cost and payload size. */
function downscaleDataUrl(dataUrl: string, maxDim: number): Promise<string> {
  return new Promise((resolve) => {
    const strip = () => dataUrl.slice(dataUrl.indexOf(',') + 1);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      if (scale >= 1) {
        resolve(strip());
        return;
      }
      const canvas = createEl('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(strip());
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const out = canvas.toDataURL('image/jpeg', 0.9);
      resolve(out.slice(out.indexOf(',') + 1));
    };
    img.onerror = () => resolve(strip());
    img.src = dataUrl;
  });
}

function parseJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new Error('The model did not return JSON.');
  }
  try {
    return JSON.parse(trimmed.slice(start, end + 1));
  } catch {
    throw new Error('The model returned malformed JSON.');
  }
}

export class VisionService {
  private plugin: MacrosPlugin;

  constructor(plugin: MacrosPlugin) {
    this.plugin = plugin;
  }

  private resolveConfig(): VisionConfig {
    return {
      baseUrl: this.plugin.settings.visionApiBaseUrl ?? '',
      modelId: this.plugin.settings.visionApiModelId ?? '',
      reasoningEffort: this.plugin.settings.visionReasoningEffort ?? 'default',
    };
  }

  async getApiKey(): Promise<string | null> {
    try {
      const storage = this.plugin.app.secretStorage;
      if (!storage) return null;
      const key = storage.getSecret(VISION_API_KEY_SECRET);
      return key && key.trim() !== '' ? key.trim() : null;
    } catch {
      return null;
    }
  }

  async saveApiKey(key: string): Promise<void> {
    this.plugin.app.secretStorage.setSecret(VISION_API_KEY_SECRET, key ?? '');
  }

  async clearApiKey(): Promise<void> {
    await this.saveApiKey('');
  }

  async testConnection(): Promise<void> {
    const config = this.resolveConfig();
    const apiKey = await this.getApiKey();
    await testConnection(config, apiKey);
  }

  async extractNutrition(image: VisionImage): Promise<ValidatedNutrition> {
    const config = this.resolveConfig();
    const apiKey = await this.getApiKey();
    const prompt = buildNutritionPrompt(image);
    const messages: ChatMessage[] = [
      { role: 'system', content: prompt.system },
      { role: 'user', content: prompt.user },
    ];
    const reply = await chatCompletions(config, apiKey, messages);
    return validateNutrition(parseJsonObject(reply));
  }

  async extractIngredients(image: VisionImage): Promise<string> {
    const config = this.resolveConfig();
    const apiKey = await this.getApiKey();
    const prompt = buildIngredientsPrompt(image);
    const messages: ChatMessage[] = [
      { role: 'system', content: prompt.system },
      { role: 'user', content: prompt.user },
    ];
    const reply = await chatCompletions(config, apiKey, messages);
    const json = parseJsonObject(reply) as { ingredients?: unknown };
    const ingredients = json?.ingredients;
    return typeof ingredients === 'string' && ingredients.trim() !== '' ? ingredients.trim() : '';
  }
}
