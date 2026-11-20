import assert from 'node:assert/strict';

/** Place an actual entrance sign, then inspect the rendered guest card. */
export async function checkGuestSign(previewUrl, readDOM) {
  const response = await fetch(previewUrl + '/api/sign?user=signwriter', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ phrase: 0 }),
  });
  assert.equal(response.status, 200);
  const dom = await readDOM('/game.html?user=anon', false);
  const sign = dom.match(/<div\b[^>]*\bid="sign-card"[^>]*>/)?.[0];
  const kindle = dom.match(/<button\b[^>]*\bid="kindle-btn"[^>]*>/)?.[0];
  assert.ok(sign && !/\bhidden\b/.test(sign), 'guests can read a nearby sign');
  assert.match(dom, /u\/signwriter · 0 kindles/);
  assert.match(dom, /“Relic this way”/);
  assert.match(
    dom,
    /<button[^>]*id="next-sign"[^>]*hidden[^>]*>/,
    'one sign needs no picker'
  );
  assert.ok(kindle && /\bhidden\b/.test(kindle), 'guest sees no kindle action');
  console.log('Guest entrance sign readable, with kindling unavailable.');
}
