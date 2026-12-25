'use strict';
// Componentes reutilizables: avisos, modales, formularios validados y gráficos
const $ = (s, el = document) => el.querySelector(s);
function toast(msg) { const d = document.createElement('div'); d.textContent = msg; $('#toast').append(d); setTimeout(() => d.remove(), 3500); }
const btn = (label, a, data = {}, cls = '') => `<button type="button" class="${cls}" data-a="${a}" ${Object.entries(data).map(([k,v]) => `data-${k}="${esc(v)}"`).join(' ')}>${label}</button>`;
const stat = (v, label) => `<div class="stat"><b>${v}</b><span>${label}</span></div>`;
const empty = text => `<p class="empty">${text}</p>`;
const card = (title, body, extra = '') => `<section class="card ${extra}">${title ? `<h2>${title}</h2>` : ''}${body}</section>`;
const progressBar = pct => `<div class="bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>`;
const opts = (list, sel) => list.map(([v,l]) => `<option value="${esc(v)}" ${String(v) === String(sel ?? '') ? 'selected' : ''}>${esc(l)}</option>`).join('');

function closeModal() { $('#modal').innerHTML = ''; }
function modal(title, html) {
  $('#modal').innerHTML = `<div class="veil"><div class="box" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="row between"><h2>${esc(title)}</h2>${btn('Cerrar','close',{},'sm')}</div>${html}</div></div>`;
}
function confirmBox(title, text, yes, fn) {
  modal(title, `<p>${esc(text)}</p><button type="button" class="pri" id="yes">${esc(yes)}</button>`);
  $('#yes').onclick = () => { closeModal(); fn(); };
}
function field(f) {
  const a = `name="${f.name}" id="f-${f.name}" ${f.required ? 'required' : ''} ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.max !== undefined ? `max="${f.max}"` : ''}`;
  if (f.type === 'check') return `<label class="check"><input type="checkbox" ${a} ${f.value ? 'checked' : ''}>${esc(f.label)}</label>`;
  let input;
  if (f.type === 'select') input = `<select ${a}>${opts(f.options, f.value)}</select>`;
  else if (f.type === 'textarea') input = `<textarea ${a} maxlength="600">${esc(f.value)}</textarea>`;
  else input = `<input type="${f.type || 'text'}" ${a} value="${esc(f.value)}" ${f.type === 'number' ? `step="${f.step || 'any'}" inputmode="decimal"` : 'maxlength="80"'}>`;
  return `<label>${esc(f.label)}${input}</label>`;
}
function readForm(form, fields) {
  const out = {};
  for (const f of fields) {
    const el = form.elements[f.name];
    if (f.type === 'check') out[f.name] = el.checked;
    else if (f.type === 'number') out[f.name] = el.value === '' ? null : Number(el.value);
    else out[f.name] = el.value.trim();
    if (f.required && (out[f.name] === '' || out[f.name] === null)) { el.focus(); toast(`Falta: ${f.label}`); return null; }
  }
  return out;
}
function formModal(title, fields, submit, label = 'Guardar') {
  modal(title, `<form><div class="list" style="gap:10px">${fields.map(field).join('')}</div><button class="pri big" style="margin-top:14px">${label}</button></form>`);
  $('#modal form').onsubmit = ev => {
    ev.preventDefault();
    const v = readForm(ev.target, fields);
    if (v && submit(v) !== false) { closeModal(); render(); }
  };
}

const ICONS = {inicio:'M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z', calendario:'M4 6h16v15H4zM4 10h16M8 3v5M16 3v5', entrenar:'M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12', progreso:'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6',
  running:'M13 4a2 2 0 100 .1M4 17l5-1 2-4M11 12l3 3v6M9 9l4-2 3 4h3', community:'M12 3a9 9 0 100 18 9 9 0 000-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', informes:'M6 3h9l4 4v14H6zM9 12h7M9 16h7', rutinas:'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01', ejercicios:'M5 12h14M7 8v8M17 8v8', objetivos:'M12 3a9 9 0 109 9M12 8a4 4 0 104 4M12 12l8-8', cuerpo:'M12 4a2 2 0 100 4 2 2 0 000-4zM5 10h14M12 10v5l-4 6M12 15l4 6',
  ajustes:'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c1-5 15-5 16 0', mas:'M5 12h.01M12 12h.01M19 12h.01', cup:'M7 4h10v5a5 5 0 01-10 0zM7 6H4c0 3 1 4 3 4M17 6h3c0 3-1 4-3 4M12 14v4M8 21h8'};
const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[k]}"/></svg>`;

// Gráficos SVG a partir de [{label, value}]
function chart(data, {type = 'line', color = 'var(--acc)', unit = '', zero = type === 'bar'} = {}) {
  if (!data.length || data.every(d => !d.value) && type === 'bar') return empty('Aún no hay datos para este gráfico.');
  const W = 360, H = 180, L = 44, R = 12, T = 14, B = 26;
  let lo = zero ? 0 : Math.min(...data.map(d => d.value)), hi = Math.max(...data.map(d => d.value));
  if (hi === lo) { hi += 1; lo = Math.max(0, lo-1); }
  const y = v => T + (H-T-B) * (1 - (v-lo)/(hi-lo));
  const bw = (W-L-R)/data.length;
  const x = i => type === 'bar' ? L + bw*(i+.5) : data.length === 1 ? (L+W-R)/2 : L + 8 + (W-L-R-16)*i/(data.length-1);
  const grid = (hi - lo <= 7 && data.every(d => Number.isInteger(d.value)) ? [lo, hi] : [lo, (lo+hi)/2, hi]).map(v => `<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end">${num(Math.round(v*10)/10)}</text>`).join('');
  const every = Math.ceil(data.length/5);
  const labels = data.map((d,i) => i % every ? '' : `<text x="${Math.min(W-22, Math.max(L+10, x(i)))}" y="${H-8}" text-anchor="middle">${esc(d.label)}</text>`).join('');
  const tip = d => `<title>${esc(d.label)}: ${num(Math.round(d.value*100)/100)} ${unit}</title>`;
  const marks = type === 'bar'
    ? data.map((d,i) => `<rect x="${x(i)-Math.min(bw*.3,20)}" y="${T}" width="${Math.min(bw*.6,40)}" height="${H-T-B}" rx="7" fill="#c6f43218"/><rect x="${x(i)-Math.min(bw*.3,20)}" y="${y(d.value)}" width="${Math.min(bw*.6,40)}" height="${Math.max(0,H-B-y(d.value))}" rx="7" fill="${color}">${tip(d)}</rect>`).join('')
    : `<path d="M${data.map((d,i) => x(i)+','+y(d.value)).join('L')}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>` + data.map((d,i) => `<circle cx="${x(i)}" cy="${y(d.value)}" r="4" fill="${color}">${tip(d)}</circle>`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico${unit ? ' en '+unit : ''}">${grid}${marks}${labels}</svg>`;
}
