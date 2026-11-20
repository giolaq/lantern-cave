import assert from 'node:assert/strict';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { isAdjacent } from '../src/shared/cave.ts';

// The guest check has already placed signwriter's sign at the entrance.
export async function checkNearbySigns(url, readDOM) {
  const api = async (name, action, payload) => {
    const response = await fetch(
      url + '/api/' + action + '?user=' + name,
      payload ? { method: 'POST', body: JSON.stringify(payload) } : {}
    );
    assert.equal(response.status, 200);
    return response.json();
  };
  const entry = await api('reader', 'session');
  const junction = entry.tiles.floor.find(
    (i) =>
      isAdjacent(i, entry.pos) &&
      entry.tiles.floor.some((j) => j !== entry.pos && isAdjacent(i, j))
  );
  assert.notEqual(junction, undefined);
  const far = entry.tiles.floor.find(
    (i) => i !== entry.pos && isAdjacent(junction, i)
  );
  await api('reader', 'step', { path: [junction] });
  await api('reader', 'sign', { phrase: 1 });
  await api('cartographer', 'step', { path: [junction, far] });
  await api('cartographer', 'sign', { phrase: 2 });
  const before = await api('reader', 'session');
  const fixture = 'dist/client/nearby-check.html';
  const page = await readFile('dist/client/game.html', 'utf8');
  const probe = await readFile('tools/nearby-signs-probe.js', 'utf8');
  try {
    await writeFile(
      fixture,
      page.replace('</head>', '<script>' + probe + '</script></head>')
    );
    const dom = await readDOM('/nearby-check.html?user=reader', false);
    assert.ok(
      dom.includes('data-junction="passed"'),
      'cycle between three distinct signs and thank only the selected author'
    );
  } finally {
    await rm(fixture, { force: true });
  }
  const after = await api('reader', 'session');
  assert.equal(after.pos, before.pos);
  assert.equal(after.light, before.light + 1);
  const selected = after.signs.find((sign) => sign.by === 'cartographer');
  assert.ok(selected?.kindled);
  assert.equal(selected.kindles, 1);
  assert.ok(
    after.signs
      .filter((sign) => sign !== selected)
      .every((sign) => sign.kindles === 0)
  );
}
