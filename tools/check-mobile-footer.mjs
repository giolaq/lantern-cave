import assert from 'node:assert/strict';
import { rm, writeFile } from 'node:fs/promises';

export async function checkMobileFooter(readDOM) {
  const file = 'dist/client/mobile-footer-check.html';
  try {
    for (const width of [320, 390, 900]) {
      await writeFile(
        file,
        `<!doctype html><iframe src="/game.html?user=footer" width="${width}" height="568"></iframe>
        <script>
          const frame = document.querySelector('iframe');
          function check() {
            const doc = frame.contentDocument;
            const tip = doc.getElementById('tip');
            if (!tip?.textContent || doc.getElementById('end-btn').hidden) return setTimeout(check, 20);
            const footer = tip.closest('footer');
            const controls = ['sound-btn', 'sign-btn', 'end-btn'].map(id => doc.getElementById(id));
            const rect = node => node.getBoundingClientRect();
            const narrow = frame.clientWidth <= 480;
            const fits = () => {
              const hint = rect(tip);
              return controls.every(button => {
                const box = rect(button);
                button.focus();
                return doc.activeElement === button && box.width >= 44 && box.height >= 44 &&
                  box.left >= 0 && box.right <= frame.clientWidth && box.bottom <= frame.clientHeight - 12 &&
                  (narrow ? hint.bottom <= box.top && hint.width >= frame.clientWidth - 30 : hint.right <= box.left);
              }) && rect(footer).top > frame.clientHeight / 2;
            };
            const first = fits();
            tip.textContent = 'Each dark tile cost 1 light. Everyone can follow for free.';
            const second = fits();
            const card = doc.getElementById('sign-card');
            card.hidden = false;
            const sign = rect(card);
            document.body.dataset.footer = first && second &&
              (!narrow || sign.bottom <= rect(tip).top && sign.top > frame.clientHeight / 2);
          }
          frame.addEventListener('load', check);
        </script>`
      );
      const html = await readDOM('/mobile-footer-check.html', true);
      assert.ok(
        html.includes('data-footer="true"'),
        `footer geometry and focus at ${width}px`
      );
    }
  } finally {
    await rm(file, { force: true });
  }
}
