import assert from 'node:assert/strict';
import { test } from 'node:test';

// Test the preview server's JSON error handling.
// The server must be running on localhost:5173 before running this test.

const BASE_URL = 'http://localhost:5173';

const post = async (path: string, body: string): Promise<{ status: number; json: unknown }> => {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
};

test('malformed JSON returns 400 with helpful error message', async () => {
  const { status, json } = await post('/api/step', '{invalid json}');
  assert.equal(status, 400);
  assert.deepEqual(json, { type: 'error', message: 'Invalid JSON in request body' });
});

test('incomplete JSON returns 400', async () => {
  const { status, json } = await post('/api/step', '{"path": [1, 2, 3');
  assert.equal(status, 400);
  assert.deepEqual(json, { type: 'error', message: 'Invalid JSON in request body' });
});

test('JSON array instead of object returns 400', async () => {
  const { status, json } = await post('/api/step', '[1, 2, 3]');
  assert.equal(status, 400);
  assert.deepEqual(json, { type: 'error', message: 'Request body must be a JSON object' });
});

test('JSON number instead of object returns 400', async () => {
  const { status, json } = await post('/api/step', '123');
  assert.equal(status, 400);
  assert.deepEqual(json, { type: 'error', message: 'Request body must be a JSON object' });
});

test('JSON null instead of object returns 400', async () => {
  const { status, json } = await post('/api/step', 'null');
  assert.equal(status, 400);
  assert.deepEqual(json, { type: 'error', message: 'Request body must be a JSON object' });
});

test('empty body is accepted (defaults to empty object)', async () => {
  const { status, json } = await post('/api/step', '');
  assert.equal(status, 200);
  assert.equal((json as { type?: string })?.type, 'step');
});

test('valid JSON object is accepted', async () => {
  const { status, json } = await post('/api/step', '{"path": []}');
  assert.equal(status, 200);
  assert.equal((json as { type?: string })?.type, 'step');
});

test('deeply nested JSON is accepted', async () => {
  const { status, json } = await post('/api/step', '{"path": [], "nested": {"deep": {"very": {"deep": "value"}}}}');
  assert.equal(status, 200);
  assert.equal((json as { type?: string })?.type, 'step');
});

test('large JSON body is accepted', async () => {
  const large = JSON.stringify({ path: [], big: 'x'.repeat(10000) });
  const { status, json } = await post('/api/step', large);
  assert.equal(status, 200);
  assert.equal((json as { type?: string })?.type, 'step');
});

test('unknown API routes still return 404', async () => {
  const { status } = await post('/api/unknown-endpoint', '{"test": true}');
  assert.equal(status, 404);
});
