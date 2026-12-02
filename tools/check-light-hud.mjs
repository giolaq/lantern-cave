import assert from 'node:assert/strict';
import { readFile, rm, writeFile } from 'node:fs/promises';

// Drive the existing refill action with exact balances at both cue boundaries.
function probe() {
  const send = window.fetch.bind(window);
  let balance;
  window.fetch = (url, options) =>
    url === '/api/refill'
      ? Promise.resolve(Response.json({ light: balance, maxLight: 20 }))
      : send(url, options);

  const get = (id) => document.getElementById(id);
  const waitFor = async (read, expected) => {
    for (let i = 0; i < 40 && read() !== expected; i++)
      await new Promise((resolve) => setTimeout(resolve, 20));
    if (read() !== expected)
      throw Error('Expected ' + expected + ', saw ' + read());
  };
  window.addEventListener('load', async () => {
    try {
      await waitFor(() => get('light-num').textContent !== '–', true);
      for (const [amount, label] of [
        [6, 'Light'],
        [5, 'Low light'],
        [1, 'Low light'],
        [0, 'Out of light'],
        [7, 'Light'],
      ]) {
        balance = amount;
        for (const key of 'refill')
          window.dispatchEvent(new KeyboardEvent('keydown', { key }));
        await waitFor(() => get('light-num').textContent, String(balance));
        await waitFor(() => get('light-label').textContent, label);
        const counter = get('light').getBoundingClientRect();
        const controls = get('help-btn').getBoundingClientRect();
        if (
          innerWidth !== 320 ||
          counter.right > innerWidth ||
          controls.right > counter.left
        )
          throw Error('HUD overlaps controls or overflows the 320px viewport');
      }
      parent.document.body.dataset.hudCheck = 'passed';
    } catch (error) {
      parent.document.body.dataset.hudCheck = String(error);
    }
  });
}

export async function checkLightHud(readDOM) {
  const root = 'dist/client/';
  const game = await readFile(root + 'game.html', 'utf8');
  const frame = root + 'light-hud-frame.html';
  const wrapper = root + 'light-hud-check.html';
  try {
    await writeFile(
      frame,
      game.replace(
        '<head>',
        '<head><script>(' + probe.toString() + ')()</script>'
      )
    );
    await writeFile(
      wrapper,
      '<iframe width="320" height="568" src="light-hud-frame.html?user=hud-reader"></iframe>'
    );
    const dom = await readDOM('/light-hud-check.html', true);
    assert.equal(
      dom.match(/data-hud-check="([^"]*)"/)?.[1],
      'passed',
      'low-light boundaries, refill, and 320px layout'
    );
  } finally {
    await Promise.all([
      rm(frame, { force: true }),
      rm(wrapper, { force: true }),
    ]);
  }
}
