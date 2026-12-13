import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { APICallError } from '@ai-sdk/provider';
import { classifyError, friendlyError } from '../src/core/errors.js';

const api = (statusCode: number, message = 'x') =>
  new APICallError({
    message,
    url: 'https://openrouter.ai/api/v1/chat',
    requestBodyValues: {},
    statusCode,
  });

describe('friendly errors', () => {
  it('maps LLM HTTP errors, also when wrapped in a retry error', () => {
    assert.equal(classifyError(api(401)), 'llmAuth');
    assert.equal(classifyError(api(402)), 'llmCredit');
    assert.equal(classifyError(api(429)), 'llmRateLimit');
    assert.equal(
      classifyError(api(404, 'Model not found, inaccessible, and/or not deployed')),
      'llmModel',
    );
    assert.equal(classifyError(api(503)), 'llmDown');
    assert.equal(classifyError(api(400, 'fuenzer/x is not a valid model ID')), 'llmModel');
    const retry = Object.assign(new Error('Failed after 3 attempts'), {
      name: 'AI_RetryError',
      lastError: api(429),
    });
    assert.equal(classifyError(retry), 'llmRateLimit');
  });

  it('maps Archil, upload and network errors', () => {
    assert.equal(classifyError(new Error('exec timed out after 240s')), 'execTimeout');
    const archil = Object.assign(new Error('Unauthorized'), {
      name: 'ArchilApiError',
      status: 401,
    });
    assert.equal(classifyError(archil), 'archilAuth');
    const quota = Object.assign(new Error('disk limit exceeded'), {
      name: 'ArchilApiError',
      status: 403,
    });
    assert.equal(classifyError(quota), 'archilAuth'); // 403 wins: the key lacks permission
    const quota2 = Object.assign(new Error('disk quota exceeded'), {
      name: 'ArchilApiError',
      status: 400,
    });
    assert.equal(classifyError(quota2), 'archilQuota');
    assert.equal(classifyError(new Error('data.xlsx is larger than 20 MB.')), 'fileTooBig');
    assert.equal(
      classifyError(new Error('Call to getFile failed! (400: Bad Request: file is too big)')),
      'fileTooBig',
    );
    assert.equal(
      classifyError(new Error('File type .exe is not supported. Allowed: …')),
      'fileType',
    );
    assert.equal(classifyError(new TypeError('fetch failed')), 'network');
  });

  it('never leaks raw details, and tags unknown errors with a reference', () => {
    const text = friendlyError(new Error('secret-token-123 at /root/x.js:1'), 'id', 'abc123');
    assert.doesNotMatch(text, /secret|root/);
    assert.match(text, /ref abc123/);
    assert.match(friendlyError(api(429), 'en'), /rate-limiting/);
  });
});
