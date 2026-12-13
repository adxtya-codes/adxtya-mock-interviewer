import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evidenceMatches, feedback, generationInput, hasContactInfo, questions, summaryInput } from '../lib/contracts.ts';
import { ask, Issue, providerFailure, readJson, route } from '../lib/server.ts';
import { tryLimit } from '../lib/limits.ts';

const req = (body: unknown, origin?: string) => new Request('http://localhost:3000/api/questions', { method: 'POST', headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) }, body: JSON.stringify(body) });

test('checks contiguous quotes without failing on whitespace and casing', () => {
  assert.equal(evidenceMatches('Write tests for\nuser flows.', 'tests for user flows'), true);
  assert.equal(evidenceMatches('Write tests for user flows.', 'automated QA testing'), false);
});

test('flags obvious contact details but allows ordinary technical text', () => {
  for (const text of ['name@example.com', '+91 (987) 654-3210', 'https://example.com', 'github.com/example']) assert.equal(hasContactInfo(text), true);
  assert.equal(hasContactInfo('Built a React 19 and Next.js 16 app with 500 test fixtures.'), false);
});

test('input needs consent, with three questions and feedback records for review', () => {
  assert.equal(generationInput.safeParse({ job: 'x'.repeat(40), resume: 'x'.repeat(40), consent: false }).success, false);
  assert.equal(questions.safeParse({ role: 'Developer', questions: [] }).success, false);
  assert.equal(summaryInput.safeParse({ turns: [] }).success, false);
});

test('rejects cross-origin submission and a body exceeding the streamed byte cap', async () => {
  await assert.rejects(readJson(req({}, 'https://example.org')), (error: Issue) => error.code === 'ORIGIN');
  await assert.rejects(readJson(req({ giant: 'x'.repeat(64001) })), (error: Issue) => error.code === 'TOO_LARGE');
});

test('returns readable missing-key, quota and timeout states without exposing provider details', async () => {
  const prior = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    await assert.rejects(ask(feedback, 'test', {}), (error: Issue) => error.status === 503 && error.code === 'MISSING_KEY');
  } finally { if (prior !== undefined) process.env.GEMINI_API_KEY = prior; }
  assert.equal(providerFailure(429, '17').retryAfter, 17);
  assert.equal(providerFailure(504).code, 'TIMEOUT');
});

test('handles invalid provider JSON, simulated Gemini quota and aborted requests', async t => {
  const prior = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = 'local-mock-key';
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({ choices: [{ message: { content: 'not JSON' } }] })));
  try {
    await assert.rejects(ask(feedback, 'test', {}), (error: Issue) => error.code === 'BAD_OUTPUT');
    fetchMock.mock.mockImplementation(async () => new Response(null, {status: 429, headers: {'retry-after': '2'}}));
    await assert.rejects(ask(feedback, 'test', {}), (error: Issue) => error.code === 'QUOTA' && error.retryAfter === 2);
    fetchMock.mock.mockImplementation(async (_: RequestInfo | URL, init?: RequestInit) => { throw init?.signal?.reason; });
    await assert.rejects(ask(feedback, 'test', {}, AbortSignal.abort()), (error: Issue) => error.code === 'TIMEOUT');
  } finally { if (prior === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = prior; }
});

test('blocks concurrent requests, caps attempts, and releases after the limit window', () => {
  const start = 1000;
  for (let i = 0; i < 12; i++) {
    const hold = tryLimit('test-key', start);
    assert.equal(tryLimit('test-key', start).retryAfter, 3);
    hold.release?.();
  }
  assert.equal(tryLimit('test-key', start).retryAfter, 900);
  assert.equal(typeof tryLimit('test-key', start + 900_001).release, 'function');
});

test('returns safe JSON errors and never caches an API response', async () => {
  const handle = route(generationInput, async () => { throw new Error('private debug string'); });
  const result = await handle(req({ job: 'x'.repeat(40), resume: 'x'.repeat(40), consent: true }));
  assert.equal(result.status, 500);
  assert.equal(result.headers.get('cache-control'), 'no-store');
  assert.equal((await result.json()).code, 'UNEXPECTED');
});
