const api = globalThis.browser ?? globalThis.chrome;
const SITES = ['http://*/*', 'https://*/*'];

async function getSettings() {
  const { settings } = await api.storage.local.get('settings');
  const s = settings && typeof settings === 'object' ? settings : {};
  return { enabled: s.enabled !== false, sites: s.sites && typeof s.sites === 'object' ? s.sites : {} };
}
const save = (settings) => api.storage.local.set({ settings });
const $ = (id) => document.getElementById(id);

// The web page this popup is about. On Firefox for Android the popup can itself be the
// active tab, so skip extension pages.
async function currentTab() {
  const isWeb = (t) => t && /^https?:/.test(t.url || '');
  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  if (isWeb(tab)) return tab;
  const others = await api.tabs.query({ active: true });
  return others.find(isWeb) || null;
}

function ask(tabId) {
  const reply = api.tabs.sendMessage(tabId, { type: 'responsivify-status' });
  const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 1500));
  return Promise.race([reply, timeout]);
}

const MESSAGES = {
  'responsive-viewport': 'Left alone: this page says it is mobile-friendly. Choose Always on to fix it anyway.',
  'responsive-media': 'Left alone: this page has its own layouts for different window sizes. Choose Always on to fix it anyway.',
  'off-site': 'Off for this site.',
  'off-global': 'Turned off everywhere.',
  starting: 'Still loading this page…',
};

function describe(s) {
  if (s.decision === 'fixing' || s.decision === 'forced') {
    const how = s.decision === 'forced' ? ' (Always on)' : '';
    if (s.desktopLayout)
      return { text: `Active${how}, but this page is still laid out ${s.layoutWidth}px wide for a ${s.screenWidth}px screen, so it is shrunk to fit.`, tone: 'warn' };
    if (!s.fixes) return { text: `Active${how}: this page already fits, nothing to change.`, tone: 'ok' };
    const n = `${s.fixes} change${s.fixes === 1 ? '' : 's'}`;
    return { text: `Fixing this page${how}: ${n}.${s.overflows ? ' Some content is still wider than the screen.' : ''}`, tone: 'ok' };
  }
  return { text: MESSAGES[s.decision] || s.decision, tone: 'info' };
}

async function hasSiteAccess() {
  try {
    return await api.permissions.contains({ origins: SITES });
  } catch {
    return true; // can't tell: don't nag
  }
}

function showNoAccess() {
  $('status').textContent = 'Responsivify is not allowed to run on websites, so it cannot fix any pages.';
  $('status').className = 'status warn';
  $('grant').hidden = false;
}

async function showStatus(tab) {
  const status = $('status');
  $('grant').hidden = true;
  try {
    const s = await ask(tab.id);
    s.desktopLayout = s.active && s.screenWidth > 0 && s.layoutWidth > s.screenWidth * 1.5 && matchMedia('(pointer: coarse)').matches;
    const { text, tone } = describe(s);
    $('details').textContent = `Page layout ${s.layoutWidth}px wide · screen ${s.screenWidth}px`;
    status.textContent = text;
    status.className = `status ${tone}`;
  } catch {
    if (!(await hasSiteAccess())) return showNoAccess();
    status.textContent = 'Not running on this page yet. Reload the page, then open this again.';
    status.className = 'status warn';
  }
}

(async () => {
  const manifest = api.runtime.getManifest();
  $('version').textContent = `Version ${manifest.version}${/\(dev\)/.test(manifest.name) ? ' (dev build)' : ''}`;
  const settings = await getSettings();
  const enabled = $('enabled');
  enabled.checked = settings.enabled;

  let tab = null;
  try {
    tab = await currentTab();
  } catch {}
  const host = tab ? new URL(tab.url).hostname : '';
  const refresh = () => tab && setTimeout(() => showStatus(tab), 700);

  enabled.addEventListener('change', async () => {
    settings.enabled = enabled.checked;
    await save(settings);
    refresh();
  });

  $('grant').addEventListener('click', async () => {
    let ok = false;
    try {
      ok = await api.permissions.request({ origins: SITES });
    } catch {}
    if (!ok) return;
    $('grant').hidden = true;
    if (tab) {
      $('status').textContent = 'Allowed. Reloading the page…';
      await api.tabs.reload(tab.id);
      setTimeout(() => showStatus(tab), 2500);
    } else {
      $('status').textContent = 'Allowed. Reload the page you want fixed.';
      $('status').className = 'status ok';
    }
  });

  if (!host) {
    $('siteBlock').hidden = true;
    // Without site access Firefox also hides the tab's address, so check that first.
    if (await hasSiteAccess()) $('noSite').hidden = false;
    else showNoAccess();
    return;
  }
  $('host').textContent = host;
  const current = settings.sites[host] === 'off' || settings.sites[host] === 'force' ? settings.sites[host] : 'auto';
  for (const r of document.querySelectorAll('input[name="site"]')) {
    r.checked = r.value === current;
    r.addEventListener('change', async () => {
      if (r.value === 'auto') delete settings.sites[host];
      else settings.sites[host] = r.value;
      await save(settings);
      refresh();
    });
  }
  showStatus(tab);
})();
