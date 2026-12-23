(() => {
  if (globalThis.__gceLoaded) return;
  globalThis.__gceLoaded = true;
  let enabled = false, selected = [], frame = 0, pendingWrites = 0;
  let writes = Promise.resolve();
  const entries = new Map();
  const roots = 'nav, aside, [role="navigation"], #stage-slideover-sidebar, #sidebar';
  const eventTypes = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'keydown'];
  function chatId(a) {
    try {
      const url = new URL(a.href, location.href);
      return url.origin === location.origin && url.pathname.match(/^\/(?:g\/[^/]+\/)?c\/([a-zA-Z0-9-]+)\/?$/)?.[1];
    } catch { return null; }
  }
  function paint(entry) {
    const value = String(selected.some(chat => chat.id === entry.id));
    if (entry.button.getAttribute('aria-checked') !== value) entry.button.setAttribute('aria-checked', value);
    const label = 'Select ' + (entry.a.getAttribute('title') || entry.a.textContent.trim() || 'chat');
    if (entry.button.getAttribute('aria-label') !== label) entry.button.setAttribute('aria-label', label);
  }
  function showError() {
    let notice = document.getElementById('gce-save-error');
    if (!notice) {
      notice = document.createElement('div'); notice.id = 'gce-save-error';
      notice.setAttribute('role', 'alert'); document.body.append(notice);
    }
    notice.textContent = 'Could not save your selection. Refresh ChatGPT and try again.';
  }
  function toggle(entry) {
    if (!enabled) return;
    selected = selected.map((chat, i) => Number.isFinite(chat.selectionOrder) ? chat : {...chat, selectionOrder: i+1});
    if (selected.some(chat => chat.id === entry.id)) selected = selected.filter(chat => chat.id !== entry.id);
    else {
      const selectionOrder = Math.max(0, ...selected.map((chat, i) => Number.isFinite(chat.selectionOrder) ? chat.selectionOrder : i+1)) + 1;
      selected = [...selected, {id: entry.id, title: entry.a.getAttribute('title') || entry.a.textContent.trim() || entry.id, selectionOrder}];
    }
    entries.forEach(paint);
    const snapshot = selected.map(chat => ({...chat}));
    pendingWrites++;
    writes = writes.then(async () => {
      try {
        await chrome.storage.local.set({gceSelected: snapshot});
        document.getElementById('gce-save-error')?.remove();
      } catch { showError(); }
      finally { pendingWrites--; }
    });
  }
  function intercept(event) {
    if (!enabled) return;
    const host = event.composedPath().find(node => entries.has(node));
    const entry = entries.get(host);
    if (!entry) return;
    if (event.type === 'keydown' && ![' ', 'Enter'].includes(event.key)) return;
    // Capture before the page's row handlers. Keyboard-generated clicks use this same path.
    event.stopImmediatePropagation();
    if (['click', 'dblclick', 'contextmenu', 'keydown'].includes(event.type)) event.preventDefault();
    if (event.type === 'click' || (event.type === 'keydown' && !event.repeat)) toggle(entry);
  }
  function remove(host, entry) {
    entry.row.classList.remove('gce-row'); host.remove(); entries.delete(host);
  }
  function clear() {
    entries.forEach((entry, host) => remove(host, entry));
    document.getElementById('gce-save-error')?.remove();
  }
  function create(a, row, id) {
    const host = document.createElement('gce-chat-checkbox');
    host.className = 'gce-check';
    const shadow = host.attachShadow({mode: 'open'});
    shadow.innerHTML = `<style>
      :host { color-scheme: light dark; }
      button { all: initial; box-sizing: border-box; display: grid; place-items: center;
        width: 30px; height: 30px; border-radius: 7px; cursor: pointer; }
      span { box-sizing: border-box; display: grid; place-items: center; width: 18px; height: 18px;
        border: 1.5px solid #929292; border-radius: 5px; }
      button:hover { background: #8883; }
      button:hover span { border-color: #b54760; }
      button[aria-checked="true"] span { background: #b54760; border-color: #b54760; }
      svg { width: 13px; height: 13px; color: white; visibility: hidden; }
      button[aria-checked="true"] svg { visibility: visible; }
      button:focus-visible { outline: 2px solid #b54760; outline-offset: 1px; }
    </style><button type="button" role="checkbox" aria-checked="false"><span><svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m3 8 3.2 3.2L13 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span></button>`;
    const entry = {id, a, row, button: shadow.querySelector('button')};
    entries.set(host, entry); paint(entry);
    row.classList.add('gce-row'); row.append(host);
  }
  function scan() {
    if (!enabled) return;
    const links = new Set();
    document.querySelectorAll(roots).forEach(root => root.querySelectorAll('a[href*="/c/"]').forEach(a => {
      if (chatId(a)) links.add(a);
    }));
    const retained = new Set();
    entries.forEach((entry, host) => {
      if (!host.isConnected || !links.has(entry.a) || chatId(entry.a) !== entry.id || !entry.row.contains(entry.a)) {
        remove(host, entry); return;
      }
      retained.add(entry.a);
      if (!entry.row.classList.contains('gce-row')) entry.row.classList.add('gce-row');
      paint(entry);
    });
    links.forEach(a => {
      if (retained.has(a)) return;
      // Use the wrapper shared by the link, pin and menu. Keep the checkbox outside the link.
      const row = a.closest('li, [role="listitem"]') || a.parentElement;
      if (row && row !== document.body && row.querySelectorAll('a[href*="/c/"]').length === 1) create(a, row, chatId(a));
    });
  }
  function schedule() {
    if (!enabled || frame) return;
    frame = requestAnimationFrame(() => { frame = 0; scan(); });
  }
  const observer = new MutationObserver(records => {
    if (records.some(record => !record.target.closest?.('gce-chat-checkbox, #gce-save-error'))) schedule();
  });
  observer.observe(document.documentElement, {childList: true, subtree: true, attributes: true, attributeFilter: ['href', 'class']});
  eventTypes.forEach(type => window.addEventListener(type, intercept, true));
  window.addEventListener('focus', schedule);
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.gceEnabled) enabled = !!changes.gceEnabled.newValue;
    // Ignore older write notifications during a burst of clicks.
    if (changes.gceSelected && !pendingWrites) selected = changes.gceSelected.newValue || [];
    if (!enabled) clear(); else { entries.forEach(paint); schedule(); }
  });
  chrome.storage.local.get(['gceEnabled', 'gceSelected']).then(data => {
    enabled = !!data.gceEnabled; selected = Array.isArray(data.gceSelected) ? data.gceSelected : [];
    schedule();
  }).catch(showError);
})();
