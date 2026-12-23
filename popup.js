const $ = id => document.getElementById(id);
let enabled = false, selected = [], busy = false, confirmingClear = false;
let drag = null;
function finishDrag(commit) {
  if (!drag) return;
  const session = drag;
  drag = null;
  cancelAnimationFrame(session.frame);
  session.ghost?.remove(); session.row.classList.remove('drag-source');
  document.body.classList.remove('is-dragging');
  if (session.row.hasPointerCapture(session.pointerId)) session.row.releasePointerCapture(session.pointerId);
  if (commit && session.ghost) {
    const order = [...$('list').children].map(row => row.dataset.id);
    if (order.some((id, i) => selected[i]?.id !== id)) {
      const byId = new Map(selected.map(item => [item.id, item]));
      selected = order.map(id => byId.get(id));
      saveSelection();
      $('status').textContent = 'Chat order saved.';
    } else render();
  }
}
function animateDrag() {
  if (!drag?.ghost) return;
  const {row, ghost, y, x, offsetX, offsetY} = drag;
  ghost.style.transform = `translate3d(${x-offsetX}px, ${y-offsetY}px, 0)`;
  const list = $('list'), bounds = list.getBoundingClientRect();
  if (y < bounds.top + 30) list.scrollTop -= Math.min(12, (bounds.top + 30-y)/3);
  else if (y > bounds.bottom - 30) list.scrollTop += Math.min(12, (y-bounds.bottom+30)/3);
  const before = [...list.children].find(other => {
    if (other === row) return false;
    const rect = other.getBoundingClientRect();
    return y < rect.top + rect.height/2;
  });
  if (before) { if (row.nextElementSibling !== before) list.insertBefore(row, before); }
  else if (list.lastElementChild !== row) list.append(row);
  drag.frame = requestAnimationFrame(animateDrag);
}
function startDrag(event, row) {
  if (busy || event.button !== 0 || event.target.closest('button')) return;
  finishDrag(false);
  const rect = row.getBoundingClientRect();
  drag = {row, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY,
    x: event.clientX, y: event.clientY, offsetX: event.clientX-rect.left,
    offsetY: event.clientY-rect.top, frame: 0, ghost: null};
  row.setPointerCapture(event.pointerId);
  event.preventDefault();
}
document.addEventListener('pointermove', event => {
  if (!drag || event.pointerId !== drag.pointerId) return;
  drag.x = event.clientX; drag.y = event.clientY;
  if (!drag.ghost && Math.hypot(drag.x-drag.startX, drag.y-drag.startY) >= 5) {
    const rect = drag.row.getBoundingClientRect();
    drag.ghost = drag.row.cloneNode(true);
    drag.ghost.removeAttribute('data-id'); drag.ghost.classList.add('drag-preview');
    drag.ghost.setAttribute('aria-hidden', 'true'); drag.ghost.inert = true;
    drag.ghost.style.width = rect.width + 'px';
    document.body.append(drag.ghost); drag.row.classList.add('drag-source');
    document.body.classList.add('is-dragging');
    animateDrag();
  }
});
document.addEventListener('pointerup', event => { if (event.pointerId === drag?.pointerId) finishDrag(true); });
document.addEventListener('pointercancel', event => { if (event.pointerId === drag?.pointerId) { finishDrag(false); render(); } });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && drag) { finishDrag(false); render(); } });
window.addEventListener('blur', () => { if (drag) { finishDrag(false); render(); } });
function render() {
  finishDrag(false);
  $('toggle').setAttribute('aria-checked', String(enabled));
  $('modeHelp').textContent = enabled ? 'Choose chats from the sidebar' : 'Turn on to choose your chats';
  $('count').textContent = `${selected.length} ${selected.length === 1 ? 'chat' : 'chats'}`;
  $('empty').hidden = selected.length > 0;
  $('resetOrder').disabled = busy || selected.length < 2 || selected.every((chat, index) => index === 0 || selected[index-1].selectionOrder <= chat.selectionOrder);
  $('clear').disabled = !selected.length || busy; $('download').disabled = !selected.length || busy;
  $('clear').textContent = confirmingClear ? 'Confirm clear' : 'Clear';
  $('downloadLabel').textContent = busy ? 'Preparing ZIP…' : 'Download ZIP';
  $('download').setAttribute('aria-busy', String(busy));
  const scrollTop = $('list').scrollTop;
  $('list').replaceChildren();
  selected.forEach((item, i) => {
    const li = document.createElement('li'); li.dataset.id = item.id; li.tabIndex = 0;
    li.setAttribute('aria-label', `${item.title}. Position ${i+1} of ${selected.length}. Use Alt and arrow keys to reorder.`);
    li.setAttribute('aria-keyshortcuts', 'Alt+ArrowUp Alt+ArrowDown');
    const handle = document.createElement('span'); handle.className = 'handle'; handle.setAttribute('aria-hidden', 'true');
    handle.innerHTML = '<svg viewBox="0 0 10 16"><circle cx="3" cy="3" r="1"/><circle cx="7" cy="3" r="1"/><circle cx="3" cy="8" r="1"/><circle cx="7" cy="8" r="1"/><circle cx="3" cy="13" r="1"/><circle cx="7" cy="13" r="1"/></svg>';
    const number = document.createElement('span'); number.className = 'number'; number.textContent = String(i+1).padStart(2,'0'); number.setAttribute('aria-hidden','true');
    const name = document.createElement('span'); name.className = 'name'; name.textContent = item.title; name.title = item.title;
    li.append(handle, number, name);
    const button = (label, title, action, disabled = false) => {
      const b = document.createElement('button'); b.textContent = label; b.title = title;
      b.setAttribute('aria-label', title); b.onclick = action; b.disabled = disabled; li.append(b);
    };
    button('×', 'Remove chat', () => { selected.splice(i,1); saveSelection(); }, busy);
    li.onpointerdown = event => startDrag(event, li);
    li.onkeydown = event => {
      if (event.target !== li || !event.altKey || !['ArrowUp','ArrowDown'].includes(event.key)) return;
      event.preventDefault(); move(i, i + (event.key === 'ArrowUp' ? -1 : 1));
      [...$('list').children].find(row => row.dataset.id === item.id)?.focus();
    };
    $('list').append(li);
  });
  $('list').scrollTop = scrollTop;
  requestAnimationFrame(updateScrollbar);
}
function saveSelection() {
  confirmingClear = false;
  chrome.storage.local.set({gceSelected: selected}).catch(() => {
    $('status').textContent = 'Could not save the selection. Reopen the extension and try again.';
  });
  render();
}
function rememberSelectionOrder() {
  let next = Math.max(0, ...selected.map(chat => Number.isFinite(chat.selectionOrder) ? chat.selectionOrder : 0));
  if (selected.every(chat => Number.isFinite(chat.selectionOrder))) return;
  selected = selected.map(chat => Number.isFinite(chat.selectionOrder) ? chat : {...chat, selectionOrder: ++next});
  chrome.storage.local.set({gceSelected: selected}).catch(() => {
    $('status').textContent = 'Could not save the original chat order.';
  });
}
function move(from, to) {
  if (busy || from < 0 || to < 0 || to >= selected.length) return;
  selected.splice(to, 0, selected.splice(from,1)[0]); saveSelection();
}
chrome.storage.local.get(['gceEnabled','gceSelected'], d => {
  if (chrome.runtime.lastError) { $('status').textContent = 'Could not load saved chats. Reopen ChatVault.'; return; }
  enabled = !!d.gceEnabled; selected = d.gceSelected || []; rememberSelectionOrder(); render(); $('toggle').disabled = false;
});
chrome.storage.onChanged.addListener((c, area) => {
  if (area !== 'local') return;
  if (c.gceEnabled) enabled = !!c.gceEnabled.newValue;
  if (c.gceSelected) { selected = c.gceSelected.newValue || []; confirmingClear = false; rememberSelectionOrder(); }
  render();
});
$('toggle').onclick = async () => {
  const previous = enabled;
  enabled = !enabled;
  $('toggle').disabled = true; render();
  if (enabled) $('status').textContent = 'Refreshing…';
  try {
    const result = await chrome.runtime.sendMessage({type: 'SET_MODE', enabled});
    if (!result?.ok) throw Error(result?.error || 'Could not change selection mode');
    $('status').textContent = enabled
      ? (result.refreshed ? 'Refresh complete. Choose chats from your AI chat sidebar.'
        : result.stillLoading ? 'The page is still loading. Selection mode is on.'
        : 'Selection mode on. Open ChatGPT to select chats.')
      : 'Selection mode off. Your saved chats are kept.';
  } catch (error) {
    enabled = previous; render(); $('toggle').disabled = false;
    $('status').textContent = error.message;
    return;
  }
  $('toggle').disabled = false;
};
$('clear').onclick = () => {
  if (!confirmingClear) { confirmingClear = true; render(); $('status').textContent = 'Click Confirm clear to remove the saved selection.'; return; }
  selected = []; saveSelection(); $('status').textContent = 'Saved selection cleared.';
};
$('resetOrder').onclick = () => {
  if (busy) return;
  selected = [...selected].sort((a, b) => a.selectionOrder - b.selectionOrder);
  saveSelection(); $('list').scrollTop = 0;
  $('status').textContent = 'Original selection order restored.';
};
$('download').onclick = async () => {
  busy = true; render(); $('status').textContent = 'Preparing your ZIP…';
  try {
    const result = await chrome.runtime.sendMessage({type:'EXPORT', chats:selected});
    if (!result?.ok) throw Error(result?.error || 'Export failed');
    $('status').textContent = 'Download started.';
  } catch (e) { $('status').textContent = e.message; }
  finally { busy = false; render(); }
};

// A constant-size handle keeps the selected-chat scrollbar easy to grab.
let scrollDrag = null;
function updateScrollbar() {
  const list = $('list'), track = $('scrollTrack'), handle = $('scrollHandle');
  const maximum = Math.max(0, list.scrollHeight - list.clientHeight);
  track.hidden = false;
  track.dataset.scrollable = String(maximum > 1);
  handle.setAttribute('aria-disabled', String(maximum <= 1));
  handle.tabIndex = maximum > 1 ? 0 : -1;
  const size = Math.min(64, track.clientHeight);
  const travel = Math.max(0, track.clientHeight - size);
  handle.style.height = size + 'px';
  handle.style.transform = `translateY(${maximum ? travel * list.scrollTop / maximum : 0}px)`;
  handle.setAttribute('aria-valuenow', String(maximum ? Math.round(100 * list.scrollTop / maximum) : 0));
}
function scrollToPointer(y, offset) {
  const track = $('scrollTrack'), list = $('list');
  const travel = track.clientHeight - $('scrollHandle').offsetHeight;
  if (travel <= 0) return;
  const fraction = Math.max(0, Math.min(1, (y - track.getBoundingClientRect().top - offset) / travel));
  list.scrollTop = fraction * (list.scrollHeight - list.clientHeight);
  updateScrollbar();
}
$('list').addEventListener('scroll', updateScrollbar, {passive: true});
new ResizeObserver(updateScrollbar).observe($('list'));
$('scrollTrack').addEventListener('pointerdown', event => {
  if (event.button !== 0 || $('list').scrollHeight <= $('list').clientHeight + 1) return;
  event.preventDefault();
  const handle = $('scrollHandle');
  const offset = event.target === handle ? event.clientY - handle.getBoundingClientRect().top : handle.offsetHeight / 2;
  scrollDrag = {pointerId: event.pointerId, offset};
  $('scrollTrack').setPointerCapture(event.pointerId);
  scrollToPointer(event.clientY, offset);
});
$('scrollTrack').addEventListener('pointermove', event => {
  if (scrollDrag?.pointerId === event.pointerId) scrollToPointer(event.clientY, scrollDrag.offset);
});
function endScrollbarDrag(event) {
  if (scrollDrag?.pointerId !== event.pointerId) return;
  scrollDrag = null;
  if ($('scrollTrack').hasPointerCapture(event.pointerId)) $('scrollTrack').releasePointerCapture(event.pointerId);
}
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => $('scrollTrack').addEventListener(type, endScrollbarDrag));
$('scrollHandle').addEventListener('keydown', event => {
  const list = $('list');
  const deltas = {ArrowUp: -48, ArrowDown: 48, PageUp: -list.clientHeight, PageDown: list.clientHeight};
  if (event.key in deltas) { event.preventDefault(); list.scrollTop += deltas[event.key]; }
  if (event.key === 'Home') { event.preventDefault(); list.scrollTop = 0; }
  if (event.key === 'End') { event.preventDefault(); list.scrollTop = list.scrollHeight; }
  updateScrollbar();
});

// One catalog powers both the icon dropdown and website search.
function setPickerOpen(open) {
  $('platformMenu').hidden = !open;
  $('platformToggle').setAttribute('aria-expanded', String(open));
}
function filterPlatforms() {
  const query = $('platformSearch').value.trim().toLowerCase();
  const matches = 'chatgpt openai chatgpt.com'.includes(query);
  $('chatgptOption').hidden = !matches;
  $('noPlatforms').hidden = matches;
  setPickerOpen(true);
}
$('platformToggle').onclick = () => setPickerOpen($('platformMenu').hidden);
$('platformSearch').addEventListener('focus', filterPlatforms);
$('platformSearch').addEventListener('input', filterPlatforms);
$('platformSearch').addEventListener('keydown', event => {
  if (event.key === 'ArrowDown' && !$('chatgptOption').hidden) {
    event.preventDefault(); setPickerOpen(true); $('chatgptOption').focus();
  }
  if (event.key === 'Enter' && !$('chatgptOption').hidden) $('chatgptOption').click();
});
$('chatgptOption').onclick = () => {
  $('platformSearch').value = ''; $('chatgptOption').hidden = false; $('noPlatforms').hidden = true;
  setPickerOpen(false); $('platformToggle').focus();
  $('status').textContent = 'ChatGPT selected.';
};
document.addEventListener('pointerdown', event => {
  if (!$('platformPicker').contains(event.target)) setPickerOpen(false);
});
$('platformPicker').addEventListener('focusout', event => {
  if (!$('platformPicker').contains(event.relatedTarget)) setPickerOpen(false);
});
$('platformPicker').addEventListener('keydown', event => {
  if (event.key === 'Escape') { event.preventDefault(); setPickerOpen(false); $('platformToggle').focus(); }
  if (event.key === 'ArrowDown' && event.target === $('platformToggle')) {
    event.preventDefault(); setPickerOpen(true); if (!$('chatgptOption').hidden) $('chatgptOption').focus();
  }
});
