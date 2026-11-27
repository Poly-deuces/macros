import { ChatMessage, VisionConfig } from './types';

/**
 * Pure HTTP helpers for the OpenAI-compatible vision client — no Obsidian
 * imports, so the security-critical logic (credential redaction, scheme
 * enforcement, reasoning-effort omission) can be unit-tested in isolation.
 */

const REDACT_RE = /(Bearer\s+)[A-Za-z0-9._~+/=-]+/gi;
const SK_RE = /\bsk-[A-Za-z0-9_-]+\b/g;
const KEY_RE = /([?&](?:api_?key|key|token|access_token)=)[^&\s]+/gi;

/** Remove credentials from an arbitrary string before logging/displaying it. */
export function redactCredentials(text: string): string {
  return text
    .replace(REDACT_RE, '$1[REDACTED]')
    .replace(SK_RE, '[REDACTED]')
    .replace(KEY_RE, '$1[REDACTED]');
}

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function isLoopbackHost(host: string): boolean {
  const h = host.toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';
}

/** Enforce HTTPS for cloud endpoints; only loopback hosts may use HTTP. */
export function assertAllowedScheme(baseUrl: string): void {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new Error('Invalid API base URL.');
  }
  if (url.protocol === 'https:') return;
  if (url.protocol === 'http:' && isLoopbackHost(url.hostname)) return;
  throw new Error(
    'Cloud model endpoints must use HTTPS. Only local (loopback) endpoints may use HTTP.'
  );
}

export function buildEndpoint(baseUrl: string): string {
  return `${normalizeBaseUrl(baseUrl)}/chat/completions`;
}

export interface ChatBody {
  model: string;
  messages: ChatMessage[];
  reasoning_effort?: string;
}

/** Build the request body; `reasoning_effort` is omitted when "default". */
export function buildRequestBody(config: VisionConfig, messages: ChatMessage[]): ChatBody {
  const body: ChatBody = { model: config.modelId, messages };
  if (config.reasoningEffort && config.reasoningEffort !== 'default') {
    body.reasoning_effort = config.reasoningEffort;
  }
  return body;
}
