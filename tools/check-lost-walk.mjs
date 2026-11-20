import assert from 'node:assert/strict';
import { readFile, writeFile, rm } from 'node:fs/promises';

// Inject only transport failures. Successful GETs and POSTs hit the real preview store.
function probe() {
  const get = (id) => document.getElementById(id);
  const send = window.fetch.bind(window);
  const committed = new URLSearchParams(location.search).has('committed');
  const gate = Promise.withResolvers();
  const paths = [];
  let reads = 0;
  let first, restored;
  window.fetch = async (url, options) => {
    if (url === '/api/step') {
      paths.push(JSON.parse(options.body).path);
      if (paths.length === 1) {
        if (committed) await (await send(url, options)).json();
        throw new Error('Lost movement response');
      }
    }
    if (url !== '/api/session') return send(url, options);
    reads++;
    if (reads === 2) throw new Error('Offline during recovery');
    if (reads === 3) await gate.promise;
    const response = await send(url, options);
    const snapshot = await response.clone().json();
    if (reads === 1) first = snapshot;
    else restored = snapshot;
    return response;
  };
  const wait = async (condition) => {
    for (let i = 0; i < 65; i++) {
      if (condition()) return;
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
    throw new Error('timed out');
  };
  const check = (condition, label) => {
    if (!condition) throw new Error(label);
  };
  const move = (from, to) => {
    const key = {
      1: 'ArrowRight',
      '-1': 'ArrowLeft',
      24: 'ArrowDown',
      '-24': 'ArrowUp',
    }[to - from];
    check(key, 'fixture target adjacent');
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  };
  window.addEventListener('load', async () => {
    try {
      await wait(() => first && get('light-num').textContent !== '–');
      const target = first.relics.find((r) => r.region === first.dayIdx).idx;
      move(first.pos, target);
      const retry = get('retry-btn');
      await wait(() => !retry.hidden && !retry.disabled);
      move(first.pos, target);
      retry.click();
      retry.click();
      await wait(() => reads === 3);
      move(first.pos, target);
      check(paths.length === 1 && retry.disabled, 'input during recovery');
      gate.resolve();
      await wait(() => restored && retry.hidden);
      check(
        restored.pos === (committed ? target : first.pos),
        'server position'
      );
      check(restored.light === first.light - Number(committed), 'server light');
      check(
        Number(get('light-num').textContent) === restored.light,
        'visible light'
      );
      check(
        restored.trod.includes(target) ===
          (committed || first.trod.includes(target)),
        'revealed trail'
      );
      check(
        restored.deeds.find((d) => d.id === 'relic').done === committed,
        'relic deed'
      );
      check(
        get('deed-list').querySelectorAll('.done').length ===
          restored.deeds.filter((d) => d.done).length,
        'visible deeds'
      );
      check(!get('deeds').querySelector('.pop'), 'no replay of earned deed');
      const next = committed ? first.pos : target;
      move(restored.pos, next);
      await wait(() => paths.length === 2);
      check(
        paths[1].length === 1 && paths[1][0] === next && reads === 3,
        'walk from restored position'
      );
      document.body.dataset.lostWalk = 'pass';
    } catch (error) {
      document.body.dataset.lostWalk = String(error);
    }
  });
}

export async function checkLostWalk(url, readDOM) {
  const fixture = 'dist/client/lost-walk-check.html';
  const page = await readFile('dist/client/game.html', 'utf8');
  await writeFile(
    fixture,
    page.replace(
      '<head>',
      '<head><script>(' + probe.toString() + ')()</script>'
    )
  );
  try {
    // The committed case must reach the relic while it is still dark.
    for (const committed of [true, false]) {
      const user = committed ? 'lostafter' : 'lostbefore';
      const response = await fetch(url + '/preview/near-relic?user=' + user);
      assert.ok(response.ok);
      const dom = await readDOM(
        '/lost-walk-check.html?user=' +
          user +
          (committed ? '&committed=1' : ''),
        false
      );
      assert.equal(
        dom.match(/data-lost-walk="([^"]+)"/)?.[1],
        'pass',
        'lost movement, committed=' + committed
      );
    }
  } finally {
    await rm(fixture, { force: true });
  }
}
