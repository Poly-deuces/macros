import {
  assertAllowedScheme,
  buildEndpoint,
  buildRequestBody,
  isLoopbackHost,
  normalizeBaseUrl,
  redactCredentials,
} from './VisionClientHttp';

describe('redactCredentials', () => {
  it('redacts Bearer tokens', () => {
    expect(redactCredentials('Authorization: Bearer abc123')).toBe(
      'Authorization: Bearer [REDACTED]'
    );
  });

  it('redacts OpenAI-style keys', () => {
    expect(redactCredentials('key sk-abcdef12345 was used')).toBe('key [REDACTED] was used');
  });

  it('redacts URL query credentials', () => {
    expect(redactCredentials('https://x.com?api_key=SECRET&x=1')).toBe(
      'https://x.com?api_key=[REDACTED]&x=1'
    );
    expect(redactCredentials('https://x.com?key=SECRET')).toBe('https://x.com?key=[REDACTED]');
  });
});

describe('normalizeBaseUrl / buildEndpoint', () => {
  it('trims trailing slashes', () => {
    expect(normalizeBaseUrl('https://api.openai.com/v1/')).toBe('https://api.openai.com/v1');
  });

  it('builds the chat completions endpoint', () => {
    expect(buildEndpoint('https://api.openai.com/v1')).toBe(
      'https://api.openai.com/v1/chat/completions'
    );
  });
});

describe('isLoopbackHost', () => {
  it('recognises loopback hosts', () => {
    expect(isLoopbackHost('localhost')).toBe(true);
    expect(isLoopbackHost('127.0.0.1')).toBe(true);
    expect(isLoopbackHost('::1')).toBe(true);
    expect(isLoopbackHost('api.openai.com')).toBe(false);
  });
});

describe('assertAllowedScheme', () => {
  it('allows HTTPS', () => {
    expect(() => assertAllowedScheme('https://api.openai.com/v1')).not.toThrow();
  });

  it('allows HTTP only for loopback', () => {
    expect(() => assertAllowedScheme('http://localhost:11434/v1')).not.toThrow();
    expect(() => assertAllowedScheme('http://127.0.0.1:11434/v1')).not.toThrow();
  });

  it('rejects HTTP for cloud hosts and invalid URLs', () => {
    expect(() => assertAllowedScheme('http://api.openai.com/v1')).toThrow(/HTTPS/);
    expect(() => assertAllowedScheme('not a url')).toThrow(/Invalid API base URL/);
  });
});

describe('buildRequestBody', () => {
  const config = { baseUrl: 'https://x/v1', modelId: 'gpt-4o', reasoningEffort: 'default' };
  const messages = [{ role: 'user' as const, content: 'hi' }];

  it('omits reasoning_effort when "default"', () => {
    const body = buildRequestBody(config, messages);
    expect(body).toEqual({ model: 'gpt-4o', messages });
    expect('reasoning_effort' in body).toBe(false);
  });

  it('includes reasoning_effort when set', () => {
    const body = buildRequestBody({ ...config, reasoningEffort: 'high' }, messages);
    expect(body.reasoning_effort).toBe('high');
  });
});
