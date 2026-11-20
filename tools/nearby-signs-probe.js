const checkJunction = () => {
  const get = (id) => document.getElementById(id);
  const next = get('next-sign');
  if (next.hidden) {
    setTimeout(checkJunction, 25);
    return;
  }
  const action = get('kindle-btn');
  const text = (id) => get(id).textContent;
  const matches = (who, phrase, count, available) =>
    text('sign-by') === who + ' · ' + count &&
    text('sign-phrase') === '“' + phrase + '”' &&
    (!action.disabled && !action.hidden) === available;
  if (!matches('Your sign', 'Dead end', '0 kindles', false)) return;
  const seen = new Set();
  for (let i = 0; i < 2; i++) {
    next.click();
    if (matches('u/signwriter', 'Relic this way', '0 kindles', true))
      seen.add('entrance');
    if (matches('u/cartographer', 'Oil flask nearby', '0 kindles', true))
      seen.add('far');
  }
  if (seen.size !== 2) return;
  for (let i = 0; i < 3 && !text('sign-by').includes('cartographer'); i++)
    next.click();
  action.click();
  next.click();
  const wait = () => {
    if (text('light-num') === initialLight) {
      setTimeout(wait, 25);
      return;
    }
    const sibling = text('sign-by').endsWith('0 kindles');
    for (let i = 0; i < 3 && !text('sign-by').includes('cartographer'); i++)
      next.click();
    if (
      sibling &&
      matches('u/cartographer', 'Oil flask nearby', '1 kindle', false) &&
      action.textContent === 'Kindled'
    )
      document.body.dataset.junction = 'passed';
  };
  const initialLight = text('light-num');
  wait();
};
window.addEventListener('load', checkJunction);
