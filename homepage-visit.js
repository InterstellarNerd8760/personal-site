(() => {
  const counter = document.querySelector('#homepage-visit');
  if (!counter || !['westonrosch.com', 'www.westonrosch.com', 'localhost', '127.0.0.1'].includes(location.hostname)) return;
  const key = 'weston.homepage-visit.v1';
  const show = (visits) => {
    counter.querySelector('strong').textContent = '#' + new Intl.NumberFormat('en-US').format(visits);
    counter.hidden = false;
  };
  const valid = (visits) => Number.isSafeInteger(visits) && visits > 0;

  async function entry() {
    if (document.visibilityState !== 'visible') {
      document.addEventListener('visibilitychange', entry, { once: true });
      return;
    }
    // One successful visit number per tab session, not per reload or unique person.
    try {
      const existing = sessionStorage.getItem(key);
      if (existing === 'pending') return;
      if (valid(Number(existing))) { show(Number(existing)); return; }
      // Avoid double-counting if the browser reloads after the server has committed.
      sessionStorage.setItem(key, 'pending');
    } catch { return; }

    try {
      const response = await fetch('/api/homepage-visit', {
        method: 'POST', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(5000)
      });
      if (!response.ok) return;
      const { visits } = await response.json();
      if (!valid(visits)) return;
      sessionStorage.setItem(key, String(visits));
      show(visits);
    } catch {
      // The welcome still reads naturally if the counter is unavailable.
    }
  }
  entry();
})();
