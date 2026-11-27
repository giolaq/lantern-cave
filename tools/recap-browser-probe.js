// Runs inside the built recap. A deterministic frame queue lets the browser
// exercise playback without waiting for the whole week's reveal in CI.
const queued = new Map();
let token = 0;
window.requestAnimationFrame = (callback) => {
  queued.set(++token, callback);
  return token;
};
window.cancelAnimationFrame = (id) => queued.delete(id);
const advance = (time) => {
  const callbacks = [...queued.values()];
  queued.clear();
  callbacks.forEach((callback) => callback(time));
};

const checkRecap = async () => {
  if (document.querySelector('#st-pct').textContent === '–') {
    setTimeout(checkRecap, 25);
    return;
  }
  const expected = await (await fetch('/api/recap' + location.search)).json();
  const rows = [...document.querySelectorAll('#regions li')];
  const matches =
    rows.length === expected.open &&
    rows.every((row, index) => {
      const region = expected.regions[index];
      const finder = region.relicBy
        ? 'Relic found by u/' + region.relicBy
        : expected.final
        ? 'Relic never found'
        : 'Relic still hidden';
      return (
        row.querySelector('.region-name').textContent === region.name &&
        row.querySelector('.region-progress').textContent ===
          region.mapped + ' of ' + region.total + ' tiles mapped' &&
        row.querySelector('.region-relic').textContent === finder
      );
    });
  document.body.dataset.regionCheck = matches
    ? expected.final
      ? 'final'
      : expected.mapped === 0
      ? 'empty'
      : 'partial'
    : 'mismatch';

  const map = document.querySelector('#map');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const initial = map.toDataURL();
  const autoplay = queued.size;
  const replay = document.querySelector('#replay');
  replay.click();
  replay.click();
  const singleReplay = queued.size === 1;
  advance(performance.now());
  const opening = map.toDataURL();
  advance(performance.now() + 10000);
  const complete = map.toDataURL();
  window.dispatchEvent(new Event('resize'));
  document.body.dataset.recapCheck = [
    autoplay === (reduced ? 0 : 1),
    singleReplay,
    opening !== complete,
    !reduced || initial === complete,
    queued.size === 0,
    map.toDataURL() === complete,
  ].every(Boolean);
};
window.addEventListener('load', checkRecap);
