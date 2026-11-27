import assert from 'node:assert/strict';
import { rm, writeFile } from 'node:fs/promises';

export async function checkSplashCard(readDOM) {
  // An iframe sets the exact viewport even on hosts with a minimum window width.
  const path = 'dist/client/splash-check.html';
  await writeFile(
    path,
    `<!doctype html><iframe width="320" height="320" src="/splash.html"></iframe>
    <script>
      const frame = document.querySelector('iframe');
      function check() {
        const page = frame.contentDocument;
        const width = frame.clientWidth;
        const height = frame.clientHeight;
        if (!page?.body?.dataset.theme) return setTimeout(check, 25);
        // Exercise long copy regardless of which expedition runs on the CI date.
        page.querySelector('#title').textContent = 'The Flooded Gallery';
        page.querySelector('#blurb').textContent = 'The mushrooms keep a little of your light.';
        const visible = (element) => {
          const { left, right, top, bottom } = element.getBoundingClientRect();
          return left >= 0 && right <= width && top >= 0 && bottom <= height;
        };
        const art = page.querySelector('.entrance');
        const style = node => frame.contentWindow.getComputedStyle(node);
        const enter = page.querySelector('#enter');
        const { x, y, width: w, height: h } = enter.getBoundingClientRect();
        document.body.dataset.splashCheck = [
          ['.entrance', '#title', '.mapped', '#enter'].every(s => visible(page.querySelector(s))),
          page.documentElement.scrollWidth === width,
          art.getAttribute('aria-hidden') === 'true' && style(art).pointerEvents === 'none',
          style(page.querySelector('.flame')).animationName === 'none',
          page.elementFromPoint(x + w / 2, y + h / 2) === enter,
        ].every(Boolean);
      }
      check();
    </script>`
  );
  try {
    const dom = await readDOM('/splash-check.html', true);
    assert.ok(
      dom.includes('data-splash-check="true"'),
      'compact cave feed card'
    );
  } finally {
    await rm(path, { force: true });
  }
}
