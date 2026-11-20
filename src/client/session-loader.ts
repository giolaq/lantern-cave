// Skip duplicate reads while an attempt is pending. A fresh read can reconcile an uncertain write.
export const sessionLoader = (
  restore: () => Promise<void>,
  notify: (state: 'loading' | 'failed' | 'ready') => void
) => {
  let state: 'idle' | 'loading' | 'ready' = 'idle';
  return async (refresh = false): Promise<void> => {
    if (state === 'loading' || (state === 'ready' && !refresh)) return;
    state = 'loading';
    notify('loading');
    try {
      await restore();
    } catch {
      state = 'idle';
      notify('failed');
      return;
    }
    state = 'ready';
    notify('ready');
  };
};
