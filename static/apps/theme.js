// Read the site's preference before the first paint.
try {
  if (localStorage.getItem('fieldnotes-theme') === 'day') {
    document.documentElement.dataset.theme = 'day';
  }
} catch {}
