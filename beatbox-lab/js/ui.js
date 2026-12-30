// Beatbox Lab: small UI helpers shared by every screen.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const fmtDur = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const fmtDate = (t) => new Date(t).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

let toastT;
export function toast(msg, ms = 2600) {
  let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = msg; t.classList.remove('hidden'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.add('hidden'), ms);
}
export function busy(label, p) {
  const b = $('#busy'); if (label === false) { b.classList.add('hidden'); return; }
  b.classList.remove('hidden'); $('#busylbl').textContent = label; $('#busybar').style.width = `${Math.round((p || 0) * 100)}%`;
}
let onClose = null;
export function sheet(html, { onOpen, close } = {}) {
  const prev = onClose; onClose = null; prev?.();
  const s = $('#sheet'), old = $('#sheetbody'), fresh = document.createElement('div'); fresh.id = 'sheetbody'; old.replaceWith(fresh);  // fresh node = no stale listeners
  fresh.innerHTML = html; s.classList.remove('hidden'); onClose = close || null;
  onOpen?.($('#sheetbody'));
  return $('#sheetbody');
}
export function closeSheet() { $('#sheet').classList.add('hidden'); const f = onClose; onClose = null; f?.(); const fresh = document.createElement('div'); fresh.id = 'sheetbody'; $('#sheetbody').replaceWith(fresh); }
// a fresh copy of a screen's container, so old click handlers from the last render don't pile up
export function freshNode(sel) { const o = $(sel), n = o.cloneNode(false); o.replaceWith(n); return n; }
document.addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });

// a tiny delegated click router: <button data-act="name" data-x="..">
export function acts(root, handlers) {
  root.addEventListener('click', (e) => { const b = e.target.closest('[data-act]'); if (!b || !root.contains(b)) return; const h = handlers[b.dataset.act]; if (h) { e.preventDefault(); h(b.dataset, b, e); } });
}
