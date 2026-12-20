export function mountVerification(api, container, options, report, clock = window) {
  let generation = 0;
  let widget;
  let timer;
  let retried = false;

  function remove() {
    generation++;
    clock.clearTimeout(timer);
    if (widget != null) api.remove(widget);
    widget = undefined;
  }

  function render() {
    const attempt = ++generation;
    let interactive = false;
    function update(state, value = '') {
      if (attempt !== generation) return;
      interactive = state === 'interactive';
      clock.clearTimeout(timer);
      report(state, value);
      // A script load timeout cannot catch a rendered widget that never responds.
      if (['loading', 'retrying', 'expired'].includes(state)) {
        timer = clock.setTimeout(() => {
          if (attempt !== generation) return;
          if (retried) {
            update('error', 'stalled');
            return;
          }
          retried = true;
          remove();
          render();
        }, 15000);
      }
    }
    update(retried ? 'retrying' : 'loading');
    try {
      widget = api.render(container, {
        ...options,
        callback: token => update('ready', token),
        'before-interactive-callback': () => update('interactive'),
        'after-interactive-callback': () => {
          if (interactive) update('loading');
        },
        'timeout-callback': () => update('error', '110620'),
        'expired-callback': () => update('expired'),
        'error-callback': code => {
          update('error', String(code || ''));
          return true;
        },
      });
    } catch {
      update('error');
    }
  }
  render();
  return remove;
}
