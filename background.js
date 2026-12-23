chrome.sidePanel.setPanelBehavior({openPanelOnActionClick: true}).catch(console.error);
// ZIP uses stored entries, so no external libraries or network are needed for packaging.
const encoder = new TextEncoder();
const table = Uint32Array.from({length:256}, (_, n) => {
  for (let k=0;k<8;k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const b of bytes) crc = table[(crc ^ b) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
function makeZip(files) {
  const chunks = [], directory = [];
  let offset = 0, directorySize = 0;
  const now = new Date();
  const time = (now.getHours()<<11) | (now.getMinutes()<<5) | (now.getSeconds()>>1);
  const date = ((Math.max(1980,now.getFullYear())-1980)<<9) | ((now.getMonth()+1)<<5) | now.getDate();
  function header(size) { const bytes = new Uint8Array(size); return [bytes, new DataView(bytes.buffer)]; }
  for (const file of files) {
    const name = encoder.encode(file.name), data = encoder.encode(file.text), crc = crc32(data);
    if (name.length > 65535 || data.length > 0xffffffff || offset > 0xffffffff) throw Error('Export exceeds ZIP size limits.');
    const [local, l] = header(30);
    l.setUint32(0,0x04034b50,true); l.setUint16(4,20,true); l.setUint16(6,0x800,true);
    l.setUint16(10,time,true); l.setUint16(12,date,true); l.setUint32(14,crc,true);
    l.setUint32(18,data.length,true); l.setUint32(22,data.length,true); l.setUint16(26,name.length,true);
    const [central, c] = header(46);
    c.setUint32(0,0x02014b50,true); c.setUint16(4,20,true); c.setUint16(6,20,true); c.setUint16(8,0x800,true);
    c.setUint16(12,time,true); c.setUint16(14,date,true); c.setUint32(16,crc,true);
    c.setUint32(20,data.length,true); c.setUint32(24,data.length,true); c.setUint16(28,name.length,true); c.setUint32(42,offset,true);
    chunks.push(local,name,data); directory.push(central,name);
    offset += local.length + name.length + data.length; directorySize += central.length + name.length;
  }
  if (files.length > 65535 || offset + directorySize > 0xffffffff) throw Error('Export exceeds ZIP size limits.');
  const [end,e] = header(22); e.setUint32(0,0x06054b50,true);
  e.setUint16(8,files.length,true); e.setUint16(10,files.length,true); e.setUint32(12,directorySize,true); e.setUint32(16,offset,true);
  const all = [...chunks,...directory,end], result = new Uint8Array(offset+directorySize+22);
  let pos=0; for (const part of all) { result.set(part,pos); pos += part.length; }
  return result;
}
function toBase64(bytes) {
  let binary = '';
  for (let i=0;i<bytes.length;i+=8192) binary += String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(binary);
}
function safeName(title) {
  return String(title || 'Untitled').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/g,'').slice(0,100) || 'Untitled';
}
function markdown(conversation, fallback) {
  const mapping = conversation.mapping;
  if (!mapping || !conversation.current_node) throw Error('Conversation format was not recognized.');
  const path = [], seen = new Set();
  let id = conversation.current_node;
  while (id && mapping[id] && !seen.has(id)) { seen.add(id); path.push(mapping[id]); id = mapping[id].parent; }
  path.reverse();
  const sections = ['# ' + (conversation.title || fallback)];
  for (const node of path) {
    const m = node.message;
    if (!m || !['user','assistant'].includes(m.author?.role) || m.metadata?.is_visually_hidden_from_conversation) continue;
    const parts = Array.isArray(m.content?.parts) ? m.content.parts : [];
    const body = parts.map(p => typeof p === 'string' ? p : p?.text || '[Non-text attachment]').join('\n\n');
    const text = body || (typeof m.content?.text === 'string' ? m.content.text : '');
    if (text.trim()) sections.push('## ' + (m.author.role === 'user' ? 'User' : 'ChatGPT') + '\n\n' + text);
  }
  return sections.join('\n\n---\n\n') + '\n';
}
async function exportChats(chats) {
  if (!Array.isArray(chats) || !chats.length || chats.some(c => !/^[a-zA-Z0-9-]+$/.test(c.id))) throw Error('Invalid chat selection.');
  const session = await fetch('https://chatgpt.com/api/auth/session', {credentials:'include'});
  if (!session.ok) throw Error('Could not check your ChatGPT session. Sign in and try again.');
  const token = (await session.json()).accessToken;
  if (!token) throw Error('Sign in to ChatGPT before exporting.');
  const files = [], index = ['# Chat export', ''];
  for (let i=0;i<chats.length;i++) {
    const chat = chats[i];
    const response = await fetch('https://chatgpt.com/backend-api/conversation/' + encodeURIComponent(chat.id), {
      credentials:'include', headers:{Authorization:'Bearer ' + token}
    });
    if (!response.ok) throw Error('Could not read “' + chat.title + '” (HTTP ' + response.status + ').');
    const data = await response.json();
    const name = String(i+1).padStart(3,'0') + ' - ' + safeName(data.title || chat.title) + '.md';
    files.push({name, text:markdown(data, chat.title)});
    index.push(`${i+1}. ${data.title || chat.title} — ${name}`);
  }
  files.unshift({name:'index.md', text:index.join('\n') + '\n'});
  const url = 'data:application/zip;base64,' + toBase64(makeZip(files));
  await chrome.downloads.download({url, filename:'ChatVault-Export.zip', saveAs:true});
}
function refreshTab(tabId) {
  return new Promise((resolve, reject) => {
    function finish(completed, error) {
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
      if (error) reject(error); else resolve(completed);
    }
    function onUpdated(id, change) {
      if (id === tabId && change.status === 'complete') finish(true);
    }
    const timer = setTimeout(() => finish(false), 30000);
    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.reload(tabId).catch(error => finish(false, error));
  });
}
let modeChanges = Promise.resolve();
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return;
  if (message?.type === 'SET_MODE' && typeof message.enabled === 'boolean') {
    // The worker finishes this operation even if the popup closes during the refresh.
    modeChanges = modeChanges.catch(() => {}).then(async () => {
      await chrome.storage.local.set({gceEnabled: message.enabled});
      if (!message.enabled) return {ok: true};
      const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
      if (tab?.url && new URL(tab.url).origin === 'https://chatgpt.com') {
        const refreshed = await refreshTab(tab.id);
        return {ok: true, refreshed, stillLoading: !refreshed};
      }
      return {ok: true};
    });
    modeChanges.then(respond, error => respond({ok: false, error: error.message}));
    return true;
  }
  if (message?.type !== 'EXPORT') return;
  exportChats(message.chats).then(() => respond({ok:true}), e => respond({ok:false,error:e.message}));
  return true;
});
