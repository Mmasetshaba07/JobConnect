// Run only in your usual JobConnect browser console; the downloaded data is private.
(() => {
  const storage = {};
  for (const key of ['jobconnect.accounts', 'jobconnect.posts', 'jobconnect.messages', 'jobconnect.theme']) {
    const value = localStorage.getItem(key);
    if (value !== null) storage[key] = value;
  }
  if (!Object.keys(storage).length) { alert('Open your usual JobConnect browser first. No saved data was found here.'); return; }
  const payload = { format: 'jobconnect-browser-data-v1', exportedAt: new Date().toISOString(), storage };
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url; link.download = 'jobconnect-device-data.json';
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
})();
