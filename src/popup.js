const api = globalThis.browser ?? globalThis.chrome;

async function getSettings() {
  const { settings } = await api.storage.local.get('settings');
  const s = settings && typeof settings === 'object' ? settings : {};
  return { enabled: s.enabled !== false, sites: s.sites && typeof s.sites === 'object' ? s.sites : {} };
}
const save = (settings) => api.storage.local.set({ settings });

(async () => {
  const settings = await getSettings();
  const enabled = document.getElementById('enabled');
  enabled.checked = settings.enabled;
  enabled.addEventListener('change', async () => {
    settings.enabled = enabled.checked;
    await save(settings);
  });

  let host = '';
  try {
    const [tab] = await api.tabs.query({ active: true, currentWindow: true });
    const u = new URL(tab.url);
    if (/^https?:$/.test(u.protocol)) host = u.hostname;
  } catch {}

  if (!host) {
    document.getElementById('siteBlock').hidden = true;
    document.getElementById('noSite').hidden = false;
    return;
  }
  document.getElementById('host').textContent = host;
  const current = settings.sites[host] === 'off' || settings.sites[host] === 'force' ? settings.sites[host] : 'auto';
  for (const r of document.querySelectorAll('input[name="site"]')) {
    r.checked = r.value === current;
    r.addEventListener('change', async () => {
      if (r.value === 'auto') delete settings.sites[host];
      else settings.sites[host] = r.value;
      await save(settings);
    });
  }
})();
