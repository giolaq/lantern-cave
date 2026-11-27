// Only tools/preview.ts serves this script. Reddit provides the real host.
const game = new URL('/game.html', location.origin);
const user = new URL(location.href).searchParams.get('user');
if (user !== null) game.searchParams.set('user', user);
window.devvit = { entrypoints: { game: game.href } };

window.addEventListener('message', (event) => {
  if (event.source !== window || event.origin !== location.origin) return;
  const message = event.data;
  if (message?.type !== 'devvit-internal') return;
  const url = message.immersiveMode?.entryUrl ?? message.navigateToUrl?.url;
  if (typeof url !== 'string') return;
  const next = new URL(url, location.href);
  if (
    next.origin !== location.origin ||
    !['/splash.html', '/game.html'].includes(next.pathname)
  )
    return;
  if (user !== null) next.searchParams.set('user', user);
  location.assign(next);
});
