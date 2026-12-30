// Beatbox Lab, public web copy: in-page yes/no box and file saving.
// ask(): an in-page yes/no box . saveFile(): a plain download.
export function ask(msg, yes = 'Delete') {
  return new Promise((ok) => {
    const d = document.createElement('div'); d.className = 'sheet'; d.style.zIndex = 50;
    d.innerHTML = '<div class="panel stack"><p></p><div class="row"><button class="btn grow" data-n>Cancel</button><button class="btn primary grow" data-y></button></div></div>';
    d.querySelector('p').textContent = msg; d.querySelector('[data-y]').textContent = yes;
    const end = (v) => { d.remove(); ok(v); };
    d.onclick = (e) => { if (e.target === d || e.target.closest('[data-n]')) end(false); else if (e.target.closest('[data-y]')) end(true); };
    document.body.appendChild(d); d.querySelector('[data-n]').focus();
  });
}
export async function saveFile(filename, blob) {
  const u = URL.createObjectURL(blob), l = document.createElement('a'); l.href = u; l.download = filename; l.click();
  setTimeout(() => URL.revokeObjectURL(u), 10000); return '';
}
export const MIC_HELP = 'The mic is blocked. On iPhone: open this in Safari, tap the page menu in the address bar, Website Settings, Microphone, Allow. Then tap record again.';
