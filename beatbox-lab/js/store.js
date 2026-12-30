// Beatbox Lab: everything stays on this device (IndexedDB "beatbox-lab-v1"). Nothing here is shared with other apps.
//   sessions: { id, at, name, goal, dur, sr, summary, analysis (no spectrogram), critique }
//   audio:    { id, sr, pcm: Int16Array }           kept separate so the list loads fast
//   kit:      { id, name, family, soundId, vec, radius, fp, centroid, dur, peakDb, hz, sample: Int16Array, sr }
//   refs:     { id: soundId, sr, pcm, at }          "my version" recorded from the library
//   notes:    { id, ... }                           coach chats and drills
const DB = 'beatbox-lab-v1', STORES = ['sessions', 'audio', 'kit', 'refs', 'notes'];
let dbp = null;
function db() {
  return dbp ||= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { keyPath: 'id' }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
const tx = async (store, mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(store, mode), s = t.objectStore(store); const out = fn(s); t.oncomplete = () => res(out instanceof IDBRequest ? out.result : out); t.onerror = () => rej(t.error); }); };
export const put = (store, v) => tx(store, 'readwrite', s => { s.put(v); });
export const del = (store, id) => tx(store, 'readwrite', s => { s.delete(id); });
export const get = (store, id) => tx(store, 'readonly', s => s.get(id));
export const all = (store) => tx(store, 'readonly', s => s.getAll());
export async function wipeAll() { for (const s of STORES) await tx(s, 'readwrite', st => { st.clear(); }); }

export const toPcm = (x) => { const p = new Int16Array(x.length); for (let i = 0; i < x.length; i++) { const v = Math.max(-1, Math.min(1, x[i])); p[i] = v < 0 ? v * 0x8000 : v * 0x7fff; } return p; };
export const fromPcm = (p) => { const x = new Float32Array(p.length); for (let i = 0; i < p.length; i++) x[i] = p[i] / 32768; return x; };

// small settings live in localStorage under this app's own key
const LS = 'beatbox-lab-v1';
export const prefs = {
  get() { try { return JSON.parse(localStorage.getItem(LS) || '{}'); } catch { return {}; } },
  set(patch) { const p = { ...prefs.get(), ...patch }; try { localStorage.setItem(LS, JSON.stringify(p)); } catch {} return p; },
};

export async function storageEstimate() { try { const e = await navigator.storage?.estimate?.(); return e ? { usedMB: Math.round(e.usage / 1e6), quotaMB: Math.round(e.quota / 1e6) } : null; } catch { return null; } }
