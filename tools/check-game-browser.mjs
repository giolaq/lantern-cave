/** Check motion and keyboard overlays in the built game using headless Chrome. */
import assert from 'node:assert/strict';
import { checkSplashCard } from './check-splash-card.mjs';
import { checkNearbySigns } from './check-nearby-signs.mjs';
import { checkGuestSign } from './check-guest-sign.mjs';
import { checkLightHud } from './check-light-hud.mjs';
import { execFile, spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { isAdjacent } from '../src/shared/cave.ts';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';
import { checkMobileFooter } from './check-mobile-footer.mjs';
import { checkLostWalk } from './check-lost-walk.mjs';

const run = promisify(execFile);
const chrome = process.env.CHROME_BIN ?? 'google-chrome';
const fixture = 'dist/client/motion-check.html';
const recapFixture = 'dist/client/recap-check.html';
const profile = await mkdtemp(join(tmpdir(), 'lantern-motion-'));
const preview = spawn(process.execPath, ['tools/preview.ts'], {
  env: { ...process.env, PORT: '0', LANTERN_SHADES: 'off' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
try {
  let url;
  for await (const line of createInterface({ input: preview.stdout })) {
    const match = /http:\/\/localhost:\d+/.exec(line);
    if (match) {
      url = match[0];
      break;
    }
  }
  assert.ok(url, 'preview must start');
  const page = await readFile('dist/client/game.html', 'utf8');
  // Drive two exact frame timestamps after session initialization to make this
  // deterministic even when headless Chrome throttles requestAnimationFrame.
  const probe = `<script>
    window.addEventListener('error', event => {
      document.documentElement.dataset.probeError = event.message;
    });
    let draw;
    window.requestAnimationFrame = callback => { draw = callback; return 1 };
    function sample() {
      if (!draw || document.querySelector('#light-num')?.textContent === '–') {
        setTimeout(sample, 25);
        return;
      }
      const canvas = document.querySelector('#cave');
      draw(1000);
      const first = canvas.toDataURL();
      draw(1200);
      const still = first === canvas.toDataURL();
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      document.body.dataset.motionCheck = [reduced, still].join(',');

      const get = id => document.getElementById(id);
      const deeds = get('deeds');
      const list = get('deed-list');
      const disclosureMatches = open =>
        deeds.getAttribute('aria-controls') === list.id &&
        deeds.getAttribute('aria-expanded') === String(open) && (list.getClientRects().length > 0) === open;
      const collapsedInitially = disclosureMatches(false);
      deeds.click();
      const opened = disclosureMatches(true);
      deeds.click();
      const toggledClosed = disclosureMatches(false);
      deeds.click();
      const sign = get('sign-sheet');
      get('sign-btn').focus();
      get('sign-btn').click();
      const closedForSign = disclosureMatches(false);
      const phraseFocused = get('phrases').contains(document.activeElement);
      get('sound-btn').focus();
      const mapInert = sign.contains(document.activeElement);
      get('sign-cancel').click();
      const signRestored = document.activeElement === get('sign-btn');

      deeds.click();
      get('help-btn').focus();
      get('help-btn').click();
      document.body.dataset.deedsCheck = [
        collapsedInitially, opened, toggledClosed, closedForSign, disclosureMatches(false)
      ].every(Boolean);
      const arrowsAvailable = get('help-close').dispatchEvent(
        new KeyboardEvent('keydown', {key:'ArrowDown', bubbles:true, cancelable:true})
      );
      get('help-close').click();
      document.body.dataset.overlayCheck = [
        phraseFocused, mapInert, signRestored, arrowsAvailable, document.activeElement === get('help-btn')
      ].every(Boolean);
    }
    window.addEventListener('load', sample);
  </script>`;
  await writeFile(fixture, page.replace('<head>', '<head>' + probe));
  const recapPage = await readFile('dist/client/recap.html', 'utf8');
  const recapProbe = await readFile('tools/recap-browser-probe.js', 'utf8');
  await writeFile(
    recapFixture,
    recapPage.replace('<head>', '<head><script>' + recapProbe + '</script>')
  );
  const readDOM = async (path, reduced) => {
    const { stdout } = await run(
      chrome,
      [
        '--headless',
        '--disable-gpu',
        '--no-sandbox',
        '--user-data-dir=' + join(profile, String(reduced)),
        ...(reduced ? ['--force-prefers-reduced-motion'] : []),
        '--virtual-time-budget=3000',
        '--no-proxy-server',
        '--disable-background-networking',
        '--dump-dom',
        url.replace('localhost', '127.0.0.1') + path,
      ],
      { timeout: 60000 }
    );
    return stdout;
  };
  await checkSplashCard(readDOM);
  const emptyRecap = await readDOM('/recap-check.html', true);
  assert.ok(
    emptyRecap.includes('data-region-check="empty"'),
    'open regions with zero mapped tiles'
  );
  const explorer = await (await fetch(url + '/api/session?user=mapper')).json();
  const tile = explorer.tiles.floor.find((i) => isAdjacent(explorer.pos, i));
  assert.notEqual(tile, undefined);
  const step = await fetch(url + '/api/step?user=mapper', {
    method: 'POST',
    body: JSON.stringify({ path: [tile] }),
  });
  assert.equal(step.status, 200);
  await checkMobileFooter(readDOM);
  const partialRecap = await readDOM('/recap-check.html', true);
  assert.ok(
    partialRecap.includes('data-region-check="partial"'),
    'open regions after a real step'
  );
  for (const reduced of [false, true]) {
    const stdout = await readDOM('/motion-check.html', reduced);
    assert.ok(
      stdout.includes(`data-motion-check="${reduced},${reduced}"`),
      `idle map must ${reduced ? 'remain still' : 'animate'}: ${
        stdout.match(/<html[^>]*>/)?.[0]
      } ${stdout.match(/<body[^>]*>/)?.[0]} ${
        stdout.match(/id="tip"[^>]*>[^<]*/)?.[0]
      } ${stdout.match(/id="light-num"[^>]*>[^<]*/)?.[0]}`
    );
    assert.ok(
      stdout.includes('data-overlay-check="true"'),
      'dialog focus and arrow keys'
    );
    assert.ok(
      stdout.includes('data-deeds-check="true"'),
      'deeds visibility and expanded state'
    );
    const recapDOM = await readDOM('/recap-check.html?week=0', reduced);
    assert.ok(
      recapDOM.includes('data-recap-check="true"') &&
        recapDOM.includes('data-region-check="final"'),
      'weekly recap replay, finished expedition rows and rest state'
    );
  }
  await checkLostWalk(url, readDOM);
  await checkLightHud(readDOM);
  await checkGuestSign(url, readDOM);
  await checkNearbySigns(url, readDOM);
  console.log(
    'Idle canvas, keyboard overlays and recap playback verified with both motion preferences.'
  );
} finally {
  preview.kill();
  await rm(fixture, { force: true });
  await rm(recapFixture, { force: true });
  await rm(profile, { recursive: true, force: true });
}
