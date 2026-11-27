import { requestUrl } from 'obsidian';
import { ChatMessage, VisionConfig } from './types';
import {
  assertAllowedScheme,
  buildEndpoint,
  buildRequestBody,
  redactCredentials,
} from './VisionClientHttp';

/**
 * Minimal OpenAI-compatible Chat Completions client built on Obsidian's
 * `requestUrl`. No extra frameworks.
 *
 * Security:
 * - The Authorization header is attached only for the request to the user's
 *   configured `baseUrl` and is never logged.
 * - Cloud endpoints must use HTTPS; only loopback hosts may use HTTP.
 * - 3xx redirects are never followed (avoiding cross-origin auth forwarding).
 * - Error text is redacted before it is surfaced or logged.
 */

/** Send a chat-completions request and return the assistant's text reply. */
export async function chatCompletions(
  config: VisionConfig,
  apiKey: string | null,
  messages: ChatMessage[]
): Promise<string> {
  if (!config.baseUrl || !config.modelId) {
    throw new Error('Vision model is not configured (base URL / model ID missing).');
  }

  assertAllowedScheme(config.baseUrl);
  const endpoint = buildEndpoint(config.baseUrl);
  const body = buildRequestBody(config, messages);

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) {
    headers.Authorization = `Bearer ${apiKey}`;
  }

  const response = await requestUrl({
    url: endpoint,
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    throw: false,
  });

  if (response.status >= 300 && response.status < 400) {
    throw new Error(
      'The model service redirected the request. Redirects are not followed for security.'
    );
  }

  if (response.status < 200 || response.status >= 300) {
    const detail = redactCredentials(String(response.text ?? ''));
    throw new Error(`Vision API error (HTTP ${response.status}): ${detail.slice(0, 300)}`);
  }

  const data = response.json as {
    choices?: { message?: { content?: unknown } }[];
  } | null;

  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content;
  // Some providers return content as an array of parts.
  if (Array.isArray(content)) {
    const text = content
      .map((part) =>
        typeof part === 'object' && part !== null && 'text' in part
          ? (part as { text: unknown }).text
          : null
      )
      .filter((p): p is string => typeof p === 'string')
      .join('');
    return text;
  }
  throw new Error('The model returned an empty or unexpected response.');
}

/** Verify the endpoint and credentials with a trivial text-only request. */
export async function testConnection(config: VisionConfig, apiKey: string | null): Promise<void> {
  await chatCompletions(config, apiKey, [
    { role: 'user', content: 'Reply with the single word: ok' },
  ]);
}
