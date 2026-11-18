import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { spawn } from 'node:child_process';

// Self-contained test: starts the preview server on an ephemeral port, runs tests, shuts it down.

let serverProcess: ReturnType<typeof spawn> | null = null;
let serverPort: number;

before(async () => {
  // Start the preview server on a random free port
  await new Promise<void>((resolve, reject) => {
    serverProcess = spawn(
      'node',
      [
        '--experimental-strip-types',
        '--no-warnings=ExperimentalWarning',
        'tools/preview.ts',
      ],
      {
        env: { ...process.env, PORT: '0' },
        cwd: import.meta.dirname + '/..',
      }
    );

    let output = '';
    const timeout = setTimeout(
      () => reject(new Error('Server start timeout')),
      10000
    );

    serverProcess.stdout?.on('data', (data) => {
      output += data.toString();
      // Parse "Lantern preview: http://localhost:PORT/game.html"
      const match = output.match(/http:\/\/localhost:(\d+)\//);
      if (match) {
        serverPort = Number(match[1]);
        clearTimeout(timeout);
        // Give server a moment to be fully ready
        setTimeout(resolve, 100);
      }
    });

    serverProcess.stderr?.on('data', (data) => {
      console.error('Server stderr:', data.toString());
    });

    serverProcess.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
});

after(() => {
  if (serverProcess) {
    serverProcess.kill();
  }
});

const post = async (
  path: string,
  body: string
): Promise<{ status: number; json: unknown }> => {
  const res = await fetch(`http://localhost:${serverPort}${path}`, {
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
  assert.deepEqual(json, {
    type: 'error',
    message: 'Invalid JSON in request body',
  });
});

test('incomplete JSON returns 400', async () => {
  const { status, json } = await post('/api/step', '{"path": [1, 2, 3');
  assert.equal(status, 400);
  assert.deepEqual(json, {
    type: 'error',
    message: 'Invalid JSON in request body',
  });
});

test('JSON array instead of object returns 400', async () => {
  const { status, json } = await post('/api/step', '[1, 2, 3]');
  assert.equal(status, 400);
  assert.deepEqual(json, {
    type: 'error',
    message: 'Request body must be a JSON object',
  });
});

test('JSON number instead of object returns 400', async () => {
  const { status, json } = await post('/api/step', '123');
  assert.equal(status, 400);
  assert.deepEqual(json, {
    type: 'error',
    message: 'Request body must be a JSON object',
  });
});

test('JSON null instead of object returns 400', async () => {
  const { status, json } = await post('/api/step', 'null');
  assert.equal(status, 400);
  assert.deepEqual(json, {
    type: 'error',
    message: 'Request body must be a JSON object',
  });
});

test('path field as string returns 400', async () => {
  const { status, json } = await post('/api/step', '{"path": "not-an-array"}');
  assert.equal(status, 400);
  assert.deepEqual(json, {
    type: 'error',
    message: 'Field "path" must be an array',
  });
});

test('path field as number returns 400', async () => {
  const { status, json } = await post('/api/step', '{"path": 123}');
  assert.equal(status, 400);
  assert.deepEqual(json, {
    type: 'error',
    message: 'Field "path" must be an array',
  });
});

test('path field as object returns 400', async () => {
  const { status, json } = await post(
    '/api/step',
    '{"path": {"invalid": true}}'
  );
  assert.equal(status, 400);
  assert.deepEqual(json, {
    type: 'error',
    message: 'Field "path" must be an array',
  });
});

test('path with non-numeric elements is accepted (game logic handles it)', async () => {
  // The game logic accepts arrays but validates the contents itself
  const { status, json } = await post(
    '/api/step',
    '{"path": ["not", "numbers"]}'
  );
  assert.equal(status, 200);
  assert.equal((json as { type?: string })?.type, 'step');
});

test('phrase as string is handled by game logic', async () => {
  // Game logic returns 400 with its own error message for invalid phrase values
  const { status, json } = await post(
    '/api/sign',
    '{"phrase": "not-a-number"}'
  );
  assert.equal(status, 400);
  assert.equal((json as { type?: string })?.type, 'error');
  // Game logic handles validation, just verify it doesn't crash
});

test('idx as string is handled by game logic', async () => {
  // Game logic returns 400 with its own error message for invalid idx values
  const { status, json } = await post('/api/kindle', '{"idx": "not-a-number"}');
  assert.equal(status, 400);
  assert.equal((json as { type?: string })?.type, 'error');
  // Game logic handles validation, just verify it doesn't crash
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
  const { status, json } = await post(
    '/api/step',
    '{"path": [], "nested": {"deep": {"very": {"deep": "value"}}}}'
  );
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
