// A failed read can be retried. A pending or restored session needs no second read.
export const sessionLoader = (
  restore: () => Promise<void>,
  notify: (state: 'loading' | 'failed' | 'ready') => void
) => {
  let started = false;
  return async (): Promise<void> => {
    if (started) return;
    started = true;
    notify('loading');
    try {
      await restore();
    } catch {
      started = false;
      notify('failed');
      return;
    }
    notify('ready');
  };
};
