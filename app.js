'use strict';
// Finanze di casa, versione di test 1. Nessun dato personale in questo file: tutto arriva dal file dati e resta sul dispositivo.
{
const K = 'finanze-casa-1', $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const eu = (n, d = 0) => { const z = Math.abs(n) < (d ? .005 : .5) ? 0 : n; return (z < 0 ? '−' : '') + Math.abs(z).toLocaleString('it-IT', { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' }) + ' €'; };
const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100, it = n => String(r2(n)).replace('.', ',');
const num = s => { s = String(s ?? '').trim().replace(/\s|€/g, ''); return s === '' ? NaN : +(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s); };
const MESI = 'gennaio,febbraio,marzo,aprile,maggio,giugno,luglio,agosto,settembre,ottobre,novembre,dicembre'.split(','), maiu = s => s[0].toUpperCase() + s.slice(1);
const isoD = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const prova = (new URLSearchParams(location.search).get('oggi') || '').match(/^\d{4}-\d\d-\d\d$/), oggi = () => prova ? prova[0] : isoD(new Date());
const yy = d => +d.slice(0, 4), mm = d => +d.slice(5, 7) - 1, gg = d => +d.slice(8, 10), dt = d => new Date(yy(d), mm(d), gg(d));
const piu = (d, n) => { const x = dt(d); x.setDate(x.getDate() + n); return isoD(x); }, tra = (a, b) => Math.round((dt(b) - dt(a)) / 864e5);
const piuM = (d, n) => { const g = gg(d), x = new Date(yy(d), mm(d) + n, 1); x.setDate(Math.min(g, new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate())); return isoD(x); };
const data = d => !d ? 'Senza data' : d === oggi() ? 'oggi' : d === piu(oggi(), -1) ? 'ieri' : gg(d) + ' ' + MESI[mm(d)].slice(0, 3) + (yy(d) === yy(oggi()) ? '' : ' ' + yy(d));

const giorno = d => gg(d) + ' ' + MESI[mm(d)].slice(0, 3) + (yy(d) === yy(oggi()) ? '' : ' ' + yy(d));
// ---------- stato ----------
let S = null, tab = 'mese', undo = null, A = null, D = null, re = null, P = { v: '', vid: '' }, Y = null, IMP = null, cerca = '', quanti = 40;
const GR = { E: 'Entrate', L: 'Budget liberi', C: 'Certe ma variabili', R: 'Ricorrenti', F: 'Fisse', S: 'Scadenze', A: 'Accantonamenti' };
const vuoto = () => ({
  v: 1, n: 1, dal: oggi(),
  cat: { 'Stipendio': { m: 'Entrate', v: 'v1' }, 'Altre entrate': { m: 'Entrate', v: 'extra' }, 'Casa e bollette': { m: 'Casa', v: 'v2' }, 'Spesa alimentare': { m: 'Alimentari', v: 'v3' }, 'Ristoranti e bar': { m: 'Alimentari', v: 'v4' }, 'Varie': { m: 'Varie', v: 'v5' } },
  voci: [{ id: 'v1', g: 'E', n: 'Stipendio' }, { id: 'v2', g: 'C', n: 'Casa e bollette' }, { id: 'v3', g: 'C', n: 'Spesa alimentare' }, { id: 'v4', g: 'L', n: 'Ristoranti e bar' }, { id: 'v5', g: 'L', n: 'Varie' }],
  piani: { [yy(oggi())]: { da: mm(oggi()) + 1, m: {} } }, scad: [], mov: [], q: [], rimb: [], extra: [], desideri: [],
  conti: [{ id: 'banca', n: 'Conto corrente', s: null }, { id: 'contanti', n: 'Contanti', s: null }, { id: 'carta', n: 'Carta di credito', credito: 15 }],
  pag: [{ n: 'Bancomat', c: 'banca' }, { n: 'Carta di credito', c: 'carta' }, { n: 'Contanti', c: 'contanti' }],
  reg: { descr: [], alias: [], regole: [], neg: {}, chiedi: [], occhio: [], carte: {}, citta: [], imp: [], doppio: {} }, ctrl: {}
});
const salva = () => { try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) { toast('Non riesco a salvare sul dispositivo. Scarica subito una copia da Altro.'); } };
const foto = () => { const o = JSON.stringify(S); return () => { S = JSON.parse(o); salva(); go(tab, 1); }; };
const id = p => p + (S.n++);
const vo = i => S.voci.find(v => v.id === i), vd = c => (S.cat[c] || {}).v, co = i => S.conti.find(c => c.id === i), contoDi = p => (S.pag.find(x => x.n === p) || {}).c;

// ---------- piano ----------
const anni = () => Object.keys(S.piani).map(Number).sort((a, b) => a - b), y0 = () => { const a = anni(), y = yy(oggi()); return a.includes(y) ? y : y < a[0] ? a[0] : a[a.length - 1]; };
const da = y => S.piani[y].da - 1, nomeP = y => da(y) === 11 ? `Dicembre ${y}` : da(y) ? `${maiu(MESI[da(y)])}–dicembre ${y}` : `Anno ${y}`;
const som = a => a.reduce((x, n) => x + n, 0);
const arr = (v, y) => {
  if (v.scad) { const a = Array(12).fill(0); S.scad.forEach(s => { if (s.v === v.id && s.d && yy(s.d) === y) a[mm(s.d)] += s.imp || 0; }); return a; }
  return (S.piani[y] && S.piani[y].m[v.id]) || Array(12).fill(0);
};
const bud = (v, y) => r2(som(arr(v, y).slice(da(y))));
const usato = (v, y, i) => r2(S.mov.reduce((t, m) => m.q && yy(m.d) === y && mm(m.d) >= da(y) && (i == null || mm(m.d) === i) && vd(m.c) === v.id ? t + m.q : t, 0) * (v.g === 'E' ? 1 : -1));
const quota = () => { const d = oggi(); return gg(d) / new Date(yy(d), mm(d) + 1, 0).getDate(); };
const atteso = (v, y) => { const o = yy(oggi()); if (y !== o) return y < o ? bud(v, y) : 0; const a = arr(v, y), m = mm(oggi()); return som(a.slice(da(y), m)) + (m >= da(y) ? a[m] * quota() : 0); };
const gruppo = g => S.voci.filter(v => v.g === g), libero = y => r2(gruppo('L').reduce((t, v) => t + bud(v, y) - usato(v, y), 0));
const exUsati = y => S.extra.filter(x => x.y === y).reduce((t, x) => t - x.v, 0), chiude = y => r2(S.voci.reduce((t, v) => t + bud(v, y) * (v.g === 'E' ? 1 : -1), 0) + exUsati(y));
function metti(v, y, a, tot) { a = a.map(r2); let k = 11; while (k > da(y) && !a[k]) k--; a[k] = r2(a[k] + tot - som(a.slice(da(y)))); S.piani[y].m[v.id] = a; }
function setBud(v, y, tot) { const a = arr(v, y).slice(), s = som(a.slice(da(y))), n = 12 - da(y); for (let i = da(y); i < 12; i++) a[i] = s > .005 ? a[i] * tot / s : tot / n; metti(v, y, a, tot); }
const comeChiude = y => { const k = chiude(y); return Math.abs(k) < 10 ? `in pareggio (${k > 0 ? '+' : ''}${eu(k)})` : `a ${k > 0 ? '+' : ''}${eu(k)}`; };

// ---------- conti, rimborsi, extra ----------
const saldo = c => c.s == null ? null : r2(c.s + S.mov.reduce((t, m) => m.gia ? t : t + (m.conto === c.id ? m.imp : 0) + (m.verso === c.id ? Math.abs(m.imp) : 0), 0) + S.q.reduce((t, q) => q.conto === c.id ? t + q.imp : t, 0));
const inArrivo = c => {
  const d = oggi(), me = m => S.mov.concat(S.q.filter(q => q.conto)).filter(x => x.conto === c.id && x.d.slice(0, 7) === m).reduce((t, x) => t - x.imp, 0), p = piuM(d.slice(0, 8) + '01', -1).slice(0, 7), u = gg(d) < c.credito && me(p) > 0 ? p : d.slice(0, 7), v = r2(me(u));
  return { v: v > 0 ? r2(v + (c.bollo || 0)) : 0, d: piuM(u + '-' + String(c.credito).padStart(2, '0'), 1), chiuso: u === p };
};
const wait = r => r2(r.t - r.q - r.g), aperti = () => S.rimb.filter(r => wait(r) > 0), wt = () => r2(aperti().reduce((t, r) => t + wait(r), 0)), xt = () => r2(S.extra.reduce((t, x) => t + x.v, 0));
function legaExtra(m) { S.extra = S.extra.filter(x => x.mid !== m.id); if (vd(m.c) === 'extra' && m.q) S.extra.push({ d: m.d, n: m.n, v: m.q, mid: m.id }); }
function rec(o) {
  const { quota: qt, ...z } = o, m = Object.assign({ id: id('m'), d: oggi(), n: '', imp: 0, c: '', p: '', nota: '' }, z);
  if (m.conto === undefined) m.conto = contoDi(m.p) || null;
  const dop = S.reg.doppio[m.c]; if (dop && m.imp > 0 && mm(m.d) === 11 && S.mov.some(x => x.c === m.c && x.d.slice(0, 7) === m.d.slice(0, 7))) m.c = dop;
  const tr = S.cat[m.c] || {}; if (tr.verso) m.verso = tr.verso;
  if (m.q === undefined) m.q = m.rimb || (tr.m === 'Trasferimenti' && !tr.v) ? 0 : m.imp;
  S.mov.push(m);
  if (qt !== undefined && qt < -m.imp - .004) { m.q = -r2(qt); m.rid = id('r'); S.rimb.unshift({ id: m.rid, n: m.n, c: m.c, d: m.d, t: -m.imp, q: r2(qt), g: 0 }); }
  legaExtra(m); varia(m); return m;
}
// entrata o spesa fissa diversa dal previsto: si chiede a chi usa l'app
function varia(m) {
  const v = vo(vd(m.c)); if (!v || !v.fix || !S.piani[yy(m.d)] || !m.q) return;
  const y = yy(m.d), i = mm(m.d), p = r2(arr(v, y)[i]), x = Math.abs(m.q);
  if (i < da(y) || !p || S.mov.filter(z => vd(z.c) === v.id && z.d.slice(0, 7) === m.d.slice(0, 7)).length > 1) return;
  if (Math.abs(x - p) > (v.fix === 10 ? p * .1 : .5)) S.q.push({ id: id('q'), t: 'var', mid: m.id, vid: v.id, p, x });
}
function refund(r, v, n) { const w = Math.min(v, wait(r)); r.g = r2(r.g + w); if (v - w > .004) S.extra.push({ d: oggi(), n: 'Rimborso in più: ' + (n || r.n), v: r2(v - w) }); return wait(r); }
function via(m) {
  const r = S.rimb.find(r => r.id === m.rid); if (r && r.g) return 'Hai già ricevuto rimborsi per questa spesa.';
  S.rimb = S.rimb.filter(r => r.id !== m.rid); if (m.rimb) { const k = S.rimb.find(r => r.id === m.rimb); if (k) k.g = r2(Math.max(0, k.g - m.imp)); }
  S.mov = S.mov.filter(x => x !== m); S.extra = S.extra.filter(x => x.mid !== m.id); S.q = S.q.filter(x => x.mid !== m.id);
}

// ---------- riconoscimento esercenti ----------
const RX = {}, rx = s => RX[s] || (RX[s] = new RegExp(s, 'i'));
function nome(n, desc, imp) {
  for (const [r, x] of S.reg.descr) if (rx(r).test(desc || '')) return x;
  for (const [r, v, x] of S.reg.imp) if (rx(r).test(n) && Math.abs(Math.abs(imp) - v) < .005) return x;
  let s = n.toUpperCase().replace(/\s+/g, ' ').replace(/\.{2,}/g, '').trim(); if (S.reg.citta.length) s = s.replace(new RegExp(' (' + S.reg.citta.join('|') + ')( .*)?$'), '');
  for (const [r, x] of S.reg.alias) if (rx(r).test(s)) return x;
  return s.replace(/ [A-Z0-9]*\d[A-Z0-9]*( .*)?$/, '').replace(/ (DI|S\.N\.C\.|SNC|SRL|S\.R\.L\.|SAS|S\.A\.S\.|SPA|S\.P\.A\.|E C\.?)$/, '').trim() || n.trim();
}
function indovina(n) {
  const k = n.toUpperCase(), ch = S.reg.chiedi.includes(k) || S.reg.occhio.includes(k), s = S.reg.neg[k];
  if (s !== undefined) return { c: S.cat[s] ? s : '', sicura: !ch && !!S.cat[s] };
  if (!ch) for (const [r, c] of S.reg.regole) if (rx(r).test(k) && S.cat[c]) return { c, sicura: true };
  return { c: '', sicura: false };
}
const impara = (n, c) => { const k = n.toUpperCase(); if (n && !S.reg.chiedi.includes(k) && !S.reg.occhio.includes(k)) S.reg.neg[k] = c; };

// ---------- pezzi comuni ----------
const I = { mese: 'M3 11 12 4l9 7v9H3z', mov: 'M4 6h16M4 12h16M4 18h10', piu: 'M12 5v14M5 12h14', piano: 'M5 20V10M12 20V4M19 20v-7', altro: 'M5 12h.01M12 12h.01M19 12h.01' };
const b = (a, x, t, c = 'btn2') => `<button class="${c}" data-a="${a}" data-x="${esc(x)}">${t}</button>`;
const optC = (sel, tipo) => {
  const g = {};
  Object.entries(S.cat).forEach(([n, c]) => { const t = c.m === 'Entrate' ? 'E' : c.m === 'Trasferimenti' && !c.v ? 'T' : 'U'; if (n !== sel && (c.chiusa || tipo && t !== tipo)) return; (g[c.m] = g[c.m] || []).push(n); });
  return '<option value="">Scegli categoria</option>' + Object.entries(g).map(([m, l]) => `<optgroup label="${esc(m)}">${l.sort((a, z) => a.localeCompare(z)).map(n => `<option ${n === sel ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>`).join('');
};
const riga = (t, s, n, a, x) => { const i = `<div><b>${t}</b>${s ? `<small>${s}</small>` : ''}</div>${n ? `<span class="n">${n}</span>` : ''}`; return a ? `<button class="row" data-a="${a}" data-x="${esc(x)}">${i}</button>` : `<div class="row">${i}</div>`; };
const testa = (t, s, g, ind) => `<div class="top">${ind ? b('go', ind, '← Indietro', 'back') : ''}<h1>${t}</h1>${g ? `<div class="big m">${g}</div>` : ''}${s ? `<p>${s}</p>` : ''}</div>`;
const barra = (v, y) => {
  const B = bud(v, y), u = usato(v, y), a = atteso(v, y), p = B > 0 ? u / B : u > 0 ? 2 : 0;
  return `<div class="bar"><i class="${v.g === 'E' ? '' : p > 1.0001 ? 'x' : B && u > a + B * .1 ? 'w' : ''}" style="width:${Math.max(0, Math.min(100, p * 100))}%"></i>${B ? `<u style="left:${Math.min(99.5, a / B * 100)}%"></u>` : ''}</div>`;
};
// quota e nota
const nuovaD = () => ({ t: 0, s: false, q: '', n: '', c: '', g: 0 });
const mia = () => D.s ? num(D.q) : D.t, okD = () => D.t > 0 && (!D.s || mia() >= 0 && mia() <= D.t - (D.g || 0) + .001);
const sumD = () => !D.s ? '' : !D.t ? 'Scrivi prima l\'importo.' : D.q === '' ? 'Scrivi la tua quota: la decidi tu.' : !okD() ? `La quota va da 0 a ${eu(D.t - (D.g || 0), 2)}.` : `${eu(mia(), 2)} in ${D.c || 'spesa'}, ${eu(D.t - mia() - (D.g || 0), 2)} in attesa di rimborso.`;
const split = () => `<label for="dn">Nota</label><input id="dn" autocomplete="off" placeholder="Es. biglietti per 5, devono darmi i soldi" value="${esc(D.n)}"><label class="chk"><input type="checkbox" id="ds" ${D.s ? 'checked' : ''} ${D.g ? 'disabled' : ''}>Devo recuperare dei soldi</label>${D.s ? `<label for="dq" style="margin-top:0">La mia quota (€)</label><input id="dq" inputmode="decimal" autocomplete="off" value="${esc(D.q)}"><div class="chips gap">${[2, 3, 4, 5].map(n => b('div', n, 'Diviso ' + n, 'chip')).join('')}${b('div', 0, 'Recupero tutto', 'chip')}</div>` : ''}<p id="dr" style="margin:8px 0 12px" role="status">${esc(sumD())}</p>`;

// ---------- schermate ----------
const serveCtrl = () => S.ctrl.mese !== oggi().slice(0, 7);
const prossime = () => S.scad.filter(s => !s.fatta && s.d).sort((a, z) => a.d < z.d ? -1 : 1);
const ogniT = n => !n ? 'una volta' : n === 1 ? 'ogni mese' : n === 12 ? 'ogni anno' : n === 24 ? 'ogni 2 anni' : `ogni ${n} mesi`;
const rigaS = s => riga(esc(s.n) + (s.per ? `, ${esc(s.per)}` : ''), `${s.d ? data(s.d) + (s.d < oggi() ? ', scaduta' : '') + ', ' : ''}${ogniT(s.ogni)}${s.stima ? ', stima' : ''}${s.v ? '' : ', promemoria'}`, s.imp ? eu(s.imp) : '', 'scad', s.id);
const link = (x, t, s, azione, rosso) => `<section class="sec"><button class="row" data-a="go" data-x="${x}" style="padding:0">${rosso ? '<i class="dot"></i>' : ''}<div><b>${t}</b><small>${s}</small></div><span class="lnk" style="line-height:44px">${azione}</span></button></section>`;
const promem = () => `<section class="sec"><h2>Promemoria mensile</h2><p>Ti ricorda di caricare l'estratto conto. Lo gestisce il calendario del telefono, così la notifica arriva anche ad app chiusa.</p><div class="two"><div><label for="pg">Giorno del mese</label><input id="pg" inputmode="numeric" value="${S.ctrl.g || 2}"></div><div><label for="po">Ora</label><input id="po" type="time" value="${S.ctrl.o || '18:00'}"></div></div>${b('cal', 'g', 'Apri in Google Calendar', 'btn gap2')}${b('cal', 'f', 'File per un altro calendario', 'btn2 gap')}</section>`;
const ml = () => {
  const f = cerca.toLowerCase(), l = S.mov.map((m, i) => [m, i]).filter(([m]) => (m.n + ' ' + m.c + ' ' + m.nota).toLowerCase().includes(f)).sort(([a, i], [z, k]) => a.d === z.d ? k - i : a.d < z.d ? 1 : -1).map(x => x[0]);
  return l.slice(0, quanti).map(m => riga(esc(m.n || m.c), `${data(m.d)}, ${esc(m.rimb ? 'Rimborso' : m.c || 'Spostamento')}, ${esc(m.p)}${m.nota ? '<br>' + esc(m.nota) : ''}${m.rid ? `<br>Mia quota su ${eu(-m.imp, 2)}` : ''}`, (m.imp > 0 ? '+' : '') + eu(m.rid ? -m.q : Math.abs(m.imp), 2), 'mov', m.id)).join('') + (l.length > quanti ? b('piuM', '', 'Mostra altri', 'btn2 gap') : '') || '<p>Nessun movimento trovato.</p>';
};
const V = {
  ciao: () => `${testa('Finanze di casa', 'Versione di test. I dati restano solo su questo dispositivo.')}<section class="sec"><h2>Per cominciare</h2><p class="gap">Carica il file con i tuoi dati: saldi, budget, scadenze e movimenti già pronti.</p>${b('carica', '', 'Carica i miei dati', 'btn gap2')}${b('zero', '', 'Parti da zero', 'btn2 gap')}</section>`,
  mese: () => {
    const y = y0(), m = mm(oggi()), L = libero(y), dentro = yy(oggi()) === y && m >= da(y), U = ['F', 'S', 'C', 'R', 'A', 'L'];
    const pv = (gs, i) => som(gs.flatMap(g => gruppo(g).map(v => arr(v, y)[i]))), us = (gs, i) => som(gs.flatMap(g => gruppo(g).map(v => usato(v, y, i))));
    const occhi = S.voci.filter(v => 'LCR'.includes(v.g)).map(v => { const B = bud(v, y), u = usato(v, y), a = atteso(v, y); return { v, B, u, a, over: u > B + .5 ? 1e4 + u - B : u - a - Math.max(15, B * .1) }; }).filter(o => o.over > 0).sort((a, z) => z.over - a.over).slice(0, 4);
    const c = S.conti.find(c => c.credito), ia = c && inArrivo(c), f = S.q.length;
    return `<div class="top"><p>${maiu(MESI[m])} ${yy(oggi())}${da(y) === 11 ? ', mese di prova' : ''}</p><div class="big">${eu(L)}</div><p>${L < 0 ? 'oltre il budget libero' : 'da spendere liberamente'} fino a fine ${da(y) === 11 ? 'mese' : 'anno'}</p>${m < 11 && L > 0 ? `<p>Circa ${eu(L / (12 - m))} al mese</p>` : ''}<button class="cta" data-a="go" data-x="posso"><span>Posso permettermelo?</span><span aria-hidden="true">→</span></button></div>
${f ? link('conferma', `${f} ${f === 1 ? 'cosa' : 'cose'} da sistemare`, 'Movimenti da confermare', 'Apri', 1) : ''}
${serveCtrl() ? link('imp', 'È ora dell\'estratto conto', `Controllo di ${MESI[m]}: caricalo e vediamo se tutto torna`, 'Carica', 1) : ''}
${dentro ? `<section class="sec"><div class="hd"><h2>Il mese</h2><small>finora su previsto</small></div>${[['Entrate', ['E']], ['Uscite', U]].map(([t, g]) => { const a = us(g, m), p = pv(g, m); return `<div class="hd z"><span>${t}</span><b class="n">${eu(a)} <span style="font-weight:400">su ${eu(p)}</span></b></div><div class="bar" style="margin-bottom:14px"><i class="${t === 'Uscite' && a > p ? 'x' : ''}" style="width:${p ? Math.max(0, Math.min(100, a / p * 100)) : 0}%"></i></div>`; }).join('')}${ia && ia.v ? riga(esc(c.n) + ' in arrivo', `Addebito del ${data(ia.d)}${ia.chiuso ? '' : ', finora'}`, eu(ia.v, 2)) : ''}</section>` : ''}
${occhi.length ? `<section class="sec"><h2>Da tenere d'occhio</h2>${occhi.map(o => riga(esc(o.v.n), o.over >= 1e4 ? (o.B ? `Oltre il budget di ${eu(o.u - o.B)}` : `Spesi ${eu(o.u)}, nessun budget`) : `Spesi ${eu(o.u)} su ${eu(o.B)}, a oggi previsti ${eu(o.a)}`, '', 'voce', o.v.id)).join('')}</section>` : ''}
<section class="sec"><div class="hd z"><h2>Prossime scadenze</h2>${b('go', 'scad', 'Tutte', 'lnk')}</div>${prossime().slice(0, 3).map(rigaS).join('') || '<p>Nessuna scadenza.</p>'}</section>
${link('extra', 'Extra budget: ' + eu(xt()), 'Bonus ed entrate non previste, fuori dal piano', 'Apri')}${wt() ? link('rimb', 'Rimborsi in attesa: ' + eu(wt(), 2), aperti().length === 1 ? '1 spesa anticipata' : aperti().length + ' spese anticipate', 'Vedi') : ''}`;
  },
  mov: () => `${testa('Movimenti', 'Tocca un movimento per modificarlo')}<section class="sec"><label for="cerca" style="margin-top:0">Cerca</label><input id="cerca" autocomplete="off" placeholder="Negozio, categoria o nota" value="${esc(cerca)}"><div id="ml" class="gap">${ml()}</div></section>`,
  piano: () => {
    const y = Y || y0(), an = anni(), ult = an[an.length - 1];
    return `${testa('Piano ' + (da(y) === 11 ? 'dicembre ' : '') + y, `Il piano chiude ${comeChiude(y)}`)}<section class="sec"><div class="chips">${an.map(a => `<button class="chip" data-a="anno" data-x="${a}" aria-pressed="${a === y}">${esc(nomeP(a))}</button>`).join('')}</div><p class="gap2">Tocca un budget per cambiarlo. La tacca segna dove dovresti essere oggi.</p>${b('nuovo', y, '+ Aggiungi un budget', 'btn gap2')}${ult < yy(oggi()) || ult === yy(oggi()) && mm(oggi()) >= 10 ? b('prep', '', `Prepara il piano ${ult + 1}`, 'btn2 gap') : ''}</section>
${Object.entries(GR).map(([g, t]) => {
      const l0 = gruppo(g), l = l0.filter(v => bud(v, y) || usato(v, y)), z0 = l0.filter(v => !l.includes(v)); if (!l0.length) return ''; const B = som(l.map(v => bud(v, y))), u = som(l.map(v => usato(v, y)));
      return `<section class="sec"><div class="hd"><h2>${t}</h2><small class="n">${eu(u)} su ${eu(B)}</small></div>${l.map(v => { const b1 = bud(v, y), u1 = usato(v, y), r = r2(b1 - u1); return `<button class="voce" data-a="voce" data-x="${v.id}"><div class="hd z"><b>${esc(v.n)}</b><span class="n">${v.g === 'E' ? (r > .5 ? 'mancano ' + eu(r) : u1 ? 'arrivate' : '') : r < -.5 ? 'oltre di ' + eu(-r) : 'restano ' + eu(r)}</span></div>${barra(v, y)}<small>${eu(u1)} su ${eu(b1)}</small></button>`; }).join('')}${z0.length ? `<small>Senza budget in questo periodo</small><div class="chips gap">${z0.map(v => b('voce', v.id, esc(v.n), 'chip')).join('')}</div>` : ''}</section>`;
    }).join('')}`;
  },
  posso: () => {
    const y = y0(), vs = gruppo('L').filter(v => bud(v, y) > 0 || usato(v, y)); if (!vs.some(v => v.id === P.vid)) P.vid = (vs[0] || {}).id; const x = vo(P.vid); if (!x) return testa('Posso permettermelo?', 'Prima aggiungi un budget libero', '', 'mese');
    const v = num(P.v) || 0, r = r2(bud(x, y) - usato(x, y)), f = libero(y), c0 = S.conti.find(c => c.s != null && !c.credito), car = S.conti.find(c => c.credito), lim = piu(oggi(), 30);
    const sc = som(prossime().filter(s => s.d <= lim).map(s => s.imp || 0)), k = c0 ? r2(saldo(c0) - sc - (car ? inArrivo(car).v : 0)) : 0;
    const a = v <= r * .5 ? 'g' : v <= r ? 'y' : 'r', b1 = v <= f * .15 ? 'g' : v <= f ? 'y' : 'r', c = !c0 ? 'y' : v <= k * .6 ? 'g' : v <= k ? 'y' : 'r', w = [a, b1, c].includes('r') ? 'r' : [a, b1, c].includes('y') ? 'y' : 'g';
    const miss = Math.max(0, Math.ceil(v - r)), don = vs.filter(z => z !== x && bud(z, y) - usato(z, y) >= miss).sort((p, q) => (bud(q, y) - usato(q, y)) - (bud(p, y) - usato(p, y)))[0], can = miss && don && f >= v;
    const li = (l, t, s) => `<div class="row"><i class="lamp s ${l}"></i><div><b>${t}</b><small>${s}</small></div></div>`;
    return `${testa('Posso permettermelo?', 'Controllo il budget, il piano e i soldi sul conto', '', 'mese')}<section class="sec"><div class="two"><div><label for="pv" style="margin-top:0">Quanto costa (€)</label><input id="pv" inputmode="decimal" autocomplete="off" value="${esc(P.v)}"></div><div><label for="pc" style="margin-top:0">Budget</label><select id="pc">${vs.map(z => `<option value="${z.id}" ${z === x ? 'selected' : ''}>${esc(z.n)}</option>`).join('')}</select></div></div><div id="pres">${v > 0 ? `<div class="sem"><i class="lamp ${w}"></i><div><h2>${{ g: 'Sì, ci stai', y: 'Sì, ma con attenzione', r: can ? 'Non da questo budget' : 'Meglio di no, per ora' }[w]}</h2><p>${miss ? `In ${esc(x.n)} mancano ${eu(miss)}.` : `Dopo, in ${esc(x.n)} restano ${eu(r - v)}.`}</p></div></div>` : '<p class="gap2">Scrivi quanto costa.</p>'}${li(a, 'Budget ' + esc(x.n), r < 0 ? 'Già oltre di ' + eu(-r) : 'Restano ' + eu(r))}${li(b1, 'Budget libero', f < 0 ? 'Già oltre di ' + eu(-f) : 'Restano ' + eu(f) + ' in tutto')}${li(c, 'Soldi sul conto', c0 ? eu(k) + ', tolte la carta e le scadenze dei prossimi 30 giorni' : 'Saldo non inserito')}${can ? b('sposta', [don.id, x.id, miss].join(), `Sposta ${eu(miss)} da ${esc(don.n)}`, 'btn gap') : ''}${v > 0 ? `<div class="two gap">${b('compra', '', 'Compro ora')}${b('penso', '', 'Ci penso')}</div>` : ''}</div></section>${S.desideri.length ? `<section class="sec"><h2>Ci sto pensando</h2><small>Tocca per togliere dalla lista</small>${S.desideri.map((z, i) => riga(esc((vo(z.vid) || {}).n || 'Budget'), data(z.d), eu(z.v), 'desid', i)).join('')}</section>` : ''}`;
  },
  conferma: () => `${testa('Da sistemare', 'Conferma o scegli la categoria', '', 'mese')}${S.q.map(x => {
    const cifra = t => `<b class="n" style="font-size:22px">${t}</b>`;
    if (x.t === 'var') {
      const v = vo(x.vid), m = S.mov.find(m => m.id === x.mid); if (!v || !m) return '';
      return `<section class="sec"><div class="hd"><div><b>${esc(v.n)}</b><small>${data(m.d)}, previsti ${eu(x.p, 2)}</small></div>${cifra(eu(x.x, 2))}</div><p>L'importo è diverso dal piano. Come lo considero?</p>${b('var1', x.id, 'Solo questa volta', 'btn gap2')}${b('varx', x.id, 'Da ora in poi', 'btn2 gap')}${v.g === 'E' && x.x > x.p ? b('vare', x.id, `Metti ${eu(x.x - x.p)} in extra budget`, 'btn2 gap') : ''}</section>`;
    }
    if (x.imp > 0) return `<section class="sec"><div class="hd"><div><b>${esc(x.n)}</b><small>${data(x.d)}, entrata su ${esc((co(x.conto) || {}).n || x.p)}${x.nota ? '<br>' + esc(x.nota) : ''}</small></div>${cifra('+' + eu(x.imp, 2))}</div><label for="e${x.id}">Che cos'è?</label><select id="e${x.id}">${aperti().length ? `<optgroup label="Rimborso in attesa">${aperti().map(r => `<option value="r:${r.id}">${esc(r.n)}, mancano ${eu(wait(r), 2)}</option>`).join('')}</optgroup>` : ''}<optgroup label="Entrata"><option value="x:">Extra budget</option>${Object.entries(S.cat).filter(([, c]) => c.m === 'Entrate').map(([n]) => `<option value="c:${esc(n)}" ${n === x.c ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup><optgroup label="Abbassa una spesa recente">${S.mov.filter(m => m.imp < 0 && m.q < 0 && !m.rid && tra(m.d, x.d) >= 0 && tra(m.d, x.d) < 60).sort((p, q) => p.d < q.d ? 1 : -1).slice(0, 30).map(m => `<option value="m:${m.id}">${esc(m.n)}, ${eu(-m.imp, 2)}, ${data(m.d)}</option>`).join('')}</optgroup></select>${b('entra', x.id, 'Conferma', 'btn gap')}${b('butta', x.id, 'Non registrare', 'btn3')}</section>`;
    const k = x.n.toUpperCase();
    return `<section class="sec"><div class="hd"><div><b>${esc(x.n)}</b><small>${data(x.d)}, ${esc(x.p)}</small></div>${cifra(eu(-x.imp, 2))}</div><label for="c${x.id}">${S.reg.occhio.includes(k) ? 'Mi avevi chiesto di segnalartelo: che cos\'è?' : S.reg.chiedi.includes(k) && x.c ? 'Di solito è questa, ma qui te lo chiedo sempre' : x.c ? 'Categoria proposta' : S.reg.chiedi.includes(k) ? 'Che cosa hai comprato?' : 'Non lo conosco: che cos\'è?'}</label><select id="c${x.id}" data-qc="${x.id}">${optC(x.c, 'U')}</select><button class="btn gap" data-a="ok" data-x="${x.id}" ${x.c ? '' : 'disabled'}>Conferma</button>${b('det', x.id, 'Aggiungi nota o quota', 'btn2 gap')}${b('butta', x.id, 'Non registrare', 'btn3')}</section>`;
  }).join('') || '<section class="sec"><h2>Tutto a posto</h2><p>Nessun movimento da sistemare.</p></section>'}`,
  rimb: () => {
    const ch = S.rimb.filter(r => wait(r) <= 0);
    return `${testa('Rimborsi in attesa', 'Nel budget conta solo la tua quota', eu(wt(), 2), 'mese')}${aperti().map(r => { const m = S.mov.find(m => m.rid === r.id); return `<section class="sec"><div class="hd z"><div><b>${esc(r.n)}</b><small>${data(r.d)}, ${esc(r.c)}</small></div><b class="n" style="font-size:22px">${eu(wait(r), 2)}</b></div>${m && m.nota ? `<p class="gap">${esc(m.nota)}</p>` : ''}<div class="bar"><i style="width:${r.g / (r.t - r.q) * 100}%"></i></div><small>Pagati ${eu(r.t, 2)}, mia quota ${eu(r.q, 2)}, già ricevuti ${eu(r.g, 2)}</small>${b('ric', r.id, 'Segna un rimborso', 'btn2 gap')}</section>`; }).join('') || '<section class="sec"><h2>Niente da recuperare</h2></section>'}${ch.length ? `<section class="sec"><h2>Chiusi</h2>${ch.slice(0, 20).map(r => riga(esc(r.n), `${data(r.d)}, pagati ${eu(r.t, 2)}, costo finale per te`, eu(r.q, 2))).join('')}</section>` : ''}`;
  },
  extra: () => {
    const t = xt(), y = y0();
    return `${testa('Extra budget', 'Non alza i budget da solo: decidi tu dove usarlo', eu(t, 2), 'mese')}<section class="sec"><h2>Da dove arriva</h2>${S.extra.slice().reverse().map(x => riga(esc(x.n), data(x.d), (x.v > 0 ? '+' : '') + eu(x.v, 2))).join('') || '<p>Ancora niente. Qui finiscono bonus, rimborsi ed entrate non previste.</p>'}</section>${t > 0 ? `<section class="sec"><h2>Usalo per un budget</h2><div class="two"><div><label for="xv">Quanto (€)</label><input id="xv" inputmode="decimal" value="${it(Math.min(100, t))}"></div><div><label for="xc">Dove</label><select id="xc">${S.voci.filter(v => 'LCR'.includes(v.g)).map(v => `<option value="${v.id}">${esc(v.n)}</option>`).join('')}</select></div></div>${b('usax', y, 'Aggiungi al budget', 'btn gap2')}</section>` : ''}`;
  },
  scad: () => {
    const p = prossime(), s = S.scad.filter(s => !s.fatta && !s.d), f = S.scad.filter(s => s.fatta);
    return `${testa('Scadenze', 'Dopo il pagamento si ripropongono da sole', '', 'altro')}<section class="sec">${b('scad', '', '+ Aggiungi una scadenza', 'btn')}<div class="gap">${p.map(rigaS).join('')}</div></section>${s.length ? `<section class="sec"><h2>Da programmare</h2>${s.map(rigaS).join('')}</section>` : ''}${f.length ? `<section class="sec"><h2>Pagate</h2>${f.slice(-10).map(s => riga(esc(s.n), data(s.d), eu(s.imp || 0))).join('')}</section>` : ''}`;
  },
  imp: () => {
    const Z = IMP;
    if (!Z) return `${testa('Controllo con la banca', S.ctrl.d ? `Ultimo controllo: ${data(S.ctrl.d)}` : 'Mai fatto finora', '', 'altro')}<section class="sec"><p>Carica un file alla volta:</p>${riga('Banca', 'Lista movimenti in PDF, dal sito Inbank')}${riga('Nexi', 'Movimenti in Excel, dal sito Nexi')}${riga('Satispay', 'Report in PDF, dall\'app')}${riga('PayPal', 'Pagina Attività stampata in PDF. Caricalo per ultimo')}${b('estratto', '', 'Scegli il file', 'btn gap2')}<p class="gap2"><small>Il file viene letto qui sul dispositivo, non viene inviato a nessuno. Gli screenshot arriveranno in una prossima versione.</small></p></section>${promem()}`;
    const n = Z.nuovi.length;
    return `${testa('Controllo: ' + esc(Z.titolo), `Dal ${giorno(Z.da)} al ${giorno(Z.a)}${Z.diff != null && Math.abs(Z.diff) >= .005 ? ', differenza di saldo' : ''}`, Z.diff == null ? '' : Math.abs(Z.diff) < .005 ? 'Allineato' : eu(Math.abs(Z.diff), 2), 'altro')}<section class="sec">${Z.diff != null ? riga('Saldo nel file', data(Z.al), eu(Z.saldo, 2)) + riga('Saldo nell\'app', n ? 'Contando i movimenti nuovi qui sotto' : '', eu(Z.saldo + Z.diff, 2)) : ''}${riga(Z.uguali + (Z.uguali === 1 ? ' movimento uguale' : ' movimenti uguali'), Z.trov ? `Già contati: ${Z.trov.carta} sulla carta, ${Z.trov.conto} sul conto, ${Z.trov.saldo} sul saldo PayPal` : 'Confermati, senza creare doppioni')}${Z.trov ? riga('Saldo PayPal', 'Contando i movimenti nuovi qui sotto', eu(Z.dopo, 2)) : ''}${Z.annullati ? riga(Z.annullati + ' annullati tra loro', 'Pagamenti rimborsati per intero') : ''}${Z.prima ? riga(Z.prima + ' movimenti precedenti', `L'app parte dal ${data(S.dal)}: non servono`) : ''}</section>${n ? `<section class="sec"><h2 style="margin-bottom:12px">${n} ${n === 1 ? 'nuovo' : 'nuovi'}</h2>${Z.nuovi.map((x, i) => `<div style="margin-bottom:18px"><div class="hd z"><div><b>${esc(x.n)}</b><small>${data(x.d)}, ${esc(x.p)}${x.nota ? '<br>' + esc(x.nota) : ''}</small></div><b class="n">${x.imp > 0 ? '+' : ''}${eu(Math.abs(x.imp), 2)}</b></div>${x.tr ? `<small>${esc(x.c)}: spostamento, non è una spesa</small>` : `<select class="gap" data-ic="${i}" aria-label="Categoria di ${esc(x.n)}">${optC(x.c, x.imp > 0 ? '' : 'U')}</select>`}</div>`).join('')}<p><small>Quelli senza categoria, o da chiedere sempre, finiscono in Da sistemare.</small></p>${b('impok', '', n === 1 ? 'Registra il movimento' : `Registra i ${n} movimenti`, 'btn gap')}</section>` : `<section class="sec"><h2>Niente di nuovo</h2>${b('impok', '', 'Chiudi il controllo', 'btn gap2')}</section>`}${Z.attesa && Z.attesa.length ? `<section class="sec"><h2>Non ancora trovati</h2><p>Non li registro, per non contarli due volte: arriveranno con il prossimo file della banca o di Nexi. Poi ricarica PayPal.</p>${Z.attesa.map(x => riga(esc(x.nome), data(x.d) + (x.val ? ', valuta estera' : ''), x.val ? it(Math.abs(x.imp)) + ' ' + esc(x.val) : eu(Math.abs(x.imp), 2))).join('')}</section>` : ''}${Z.soli.length ? `<section class="sec"><h2>Solo nell'app</h2>${Z.soli.map(m => riga(esc(m.n), data(m.d) + ', non c\'è nel file: controlla se è doppio', eu(Math.abs(m.imp), 2), 'mov', m.id)).join('')}</section>` : ''}<section class="sec">${b('impno', '', 'Annulla il controllo', 'btn3')}</section>`;
  },
  altro: () => `${testa('Altro')}<section class="sec"><h2>Conti</h2>${S.conti.map(c => { if (c.credito) { const a = inArrivo(c); return riga(esc(c.n), `Addebito del ${data(a.d)}${a.chiuso ? '' : ', finora'}`, eu(a.v, 2)); } return riga(esc(c.n), esc(c.nota || (c.s == null ? 'Tocca per inserire il saldo' : 'Tocca per correggere il saldo')), c.s == null ? 'da inserire' : eu(saldo(c), 2), 'conto', c.id); }).join('')}</section><section class="sec"><h2 style="margin-bottom:12px">Vai a</h2>${b('go', 'scad', 'Scadenze')}${b('go', 'rimb', 'Rimborsi in attesa', 'btn2 gap')}${b('go', 'extra', 'Extra budget', 'btn2 gap')}${b('go', 'imp', 'Controllo con la banca', 'btn2 gap')}</section>${promem()}<section class="sec"><h2>Copia dei dati</h2><p>${S.copia ? `Ultima copia: ${data(S.copia)}.` : 'Non hai ancora salvato una copia.'} Mettila su Google Drive: se cambi telefono riparti da lì.</p>${b('copia', '', 'Salva una copia', 'btn gap2')}${b('carica', '', 'Riprendi da una copia', 'btn2 gap')}</section><section class="sec"><small>Versione di test 1. In arrivo: notifiche, foto, screenshot e copia automatica.</small></section>`
};
function nav() { $('#nav').innerHTML = !S ? '' : [['mese', 'Mese'], ['mov', 'Movimenti'], ['piu', 'Aggiungi'], ['piano', 'Piano'], ['altro', 'Altro']].map(([k, t]) => `<button ${k === 'piu' ? 'class="plus" data-a="add"' : `data-a="go" data-x="${k}"`} ${tab === k ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${I[k]}"/></svg>${t}</button>`).join(''); }
function go(t, fermo) { if (!S) t = 'ciao'; tab = t; $('#view').innerHTML = V[t](); if (!fermo) $('#view').scrollTop = 0; nav(); }
let tm; function toast(t, u) { $('#toast span').textContent = t; $('#undo').hidden = !u; undo = u || null; $('#toast').classList.add('on'); clearTimeout(tm); tm = setTimeout(() => $('#toast').classList.remove('on'), 7000); }
function sheet(t, h) { $('#toast').classList.remove('on'); const d = $('#sheet>div'), s = $('#sheet').classList.contains('on') ? d.scrollTop : 0; d.innerHTML = `<div class="hd"><h2>${t}</h2>${b('chiudi', '', 'Chiudi', 'lnk')}</div>` + h; $('#sheet').classList.add('on'); d.scrollTop = s; }
const chiudi = () => { $('#sheet').classList.remove('on'); $('#sheet>div').innerHTML = ''; };
const fatto = (t, u, v) => { salva(); chiudi(); go(v || tab, 1); toast(t, u); };

// ---------- fogli ----------
function frequenti() { const n = {}; S.mov.forEach(m => { const v = vo(vd(m.c)); if (m.imp < 0 && v && 'LCR'.includes(v.g)) n[m.c] = (n[m.c] || 0) + 1; }); const l = Object.entries(n).sort((a, z) => z[1] - a[1]).slice(0, 5).map(x => x[0]); if (A.c && !l.includes(A.c)) l.push(A.c); return l; }
function add() {
  re = add; const v = num(A.v) || 0, sp = A.t === 'U', x = vo(vd(A.c)), y = yy(A.d), tc = (k, t) => `<button class="chip" data-a="tipo" data-x="${k}" aria-pressed="${A.t === k}">${t}</button>`, cc = S.conti.filter(c => !c.credito); D.t = v; D.c = A.c;
  const ok = sp ? okD() && A.c : A.t === 'E' ? v > 0 && A.c : v > 0 && A.p !== A.verso;
  const chipP = (sp ? S.pag : S.pag.filter((p, i, l) => !(co(p.c) || {}).credito && l.map(z => z.c).lastIndexOf(p.c) === i)).map(p => `<button class="chip" data-a="pag" data-x="${esc(p.n)}" aria-pressed="${A.p === p.n}">${esc(sp ? p.n : (co(p.c) || {}).n || p.n)}</button>`).join('');
  sheet('Nuovo movimento', `<div class="chips">${tc('U', 'Spesa')}${tc('E', 'Entrata')}${tc('T', 'Spostamento')}</div><div class="amt">${A.v || '0'} €</div><div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, ',', 0, '⌫'].map(k => `<button data-a="k" data-x="${k}" ${k === '⌫' ? 'aria-label="Cancella"' : ''}>${k}</button>`).join('')}</div>
${A.t === 'T' ? `<div class="two"><div><label for="ada">Da</label><select id="ada">${cc.map(c => `<option value="${c.id}" ${c.id === A.p ? 'selected' : ''}>${esc(c.n)}</option>`).join('')}</select></div><div><label for="aver">A</label><select id="aver">${cc.map(c => `<option value="${c.id}" ${c.id === A.verso ? 'selected' : ''}>${esc(c.n)}</option>`).join('')}</select></div></div><p class="gap"><small>Prelievi e ricariche: non sono spese.</small></p>`
    : `<label for="an">${sp ? 'Dove o cosa' : 'Da chi'}</label><input id="an" autocomplete="off" value="${esc(A.n)}">${sp ? `<label for="ac">Categoria</label><div class="chips">${frequenti().map(c => `<button class="chip" data-a="cat" data-x="${esc(c)}" aria-pressed="${A.c === c}">${esc(c)}</button>`).join('')}</div><select id="ac" class="gap">${optC(A.c, 'U')}</select>` : `<label for="ac">Che cos'è</label><select id="ac"><option value="">Scegli</option>${aperti().length ? `<optgroup label="Rimborso in attesa">${aperti().map(r => `<option value="r:${r.id}" ${A.c === 'r:' + r.id ? 'selected' : ''}>${esc(r.n)}, mancano ${eu(wait(r), 2)}</option>`).join('')}</optgroup>` : ''}<optgroup label="Entrata">${Object.entries(S.cat).filter(([, c]) => c.m === 'Entrate').map(([n, c]) => `<option value="${esc(n)}" ${A.c === n ? 'selected' : ''}>${esc(n)}${c.v === 'extra' ? ' (extra budget)' : ''}</option>`).join('')}</optgroup></select>`}<label>${sp ? 'Pagato con' : 'Arrivata su'}</label><div class="chips">${chipP}</div>`}
<label for="ad">Data</label><input id="ad" type="date" value="${A.d}" max="${oggi()}">${sp ? split() : ''}${sp && x && v && !D.s && S.piani[y] ? `<p style="margin-bottom:10px">Dopo, in ${esc(x.n)} restano <b>${eu(bud(x, y) - usato(x, y) - v)}</b>.</p>` : ''}<button class="btn gap" data-a="salva" data-main ${ok ? '' : 'disabled'}>Salva</button>`);
}
const apriAdd = (o = {}) => { const u = S.mov.filter(m => m.imp < 0 && S.pag.some(p => p.n === m.p)).slice(-1)[0]; A = Object.assign({ t: 'U', v: '', c: '', n: '', d: oggi(), p: u ? u.p : S.pag[0].n }, o); D = nuovaD(); add(); };
function movS(i) {
  const m = S.mov.find(m => m.id === i), tr = m.rimb || !m.c || (S.cat[m.c] || {}).m === 'Trasferimenti' && !vd(m.c); re = () => movS(i);
  sheet(esc(m.n || 'Spostamento'), `<p>${m.imp > 0 ? '+' : ''}${eu(Math.abs(m.imp), 2)}, ${data(m.d)}, ${esc(m.p)}</p>${tr ? `<p class="gap">${m.rimb ? 'Rimborso collegato a una spesa: non conta come entrata.' : 'Spostamento tra conti: non conta nel budget.'}</p>` : `<label for="mc">Categoria</label><select id="mc">${optC(D.c, m.imp > 0 ? '' : 'U')}</select><small class="gap">Vale solo per questo movimento.</small>${m.imp < 0 ? split() : `<label for="dn">Nota</label><input id="dn" autocomplete="off" value="${esc(D.n)}">`}<label class="chk"><input type="checkbox" id="sempre">Usa sempre questa categoria per ${esc(m.n)}</label><button class="btn" data-a="smov" data-x="${i}" data-main ${(m.imp > 0 || okD()) && D.c ? '' : 'disabled'}>Salva</button>`}${b('delmov', i, 'Elimina il movimento', 'btn3 gap')}`);
}
function detS(i) { const x = S.q.find(q => q.id === i); re = () => detS(i); sheet(esc(x.n), `<p>${eu(-x.imp, 2)}, ${data(x.d)}, ${esc(x.p)}</p><label for="mc">Categoria</label><select id="mc">${optC(D.c, 'U')}</select>${split()}<button class="btn" data-a="detok" data-x="${i}" data-main ${okD() && D.c ? '' : 'disabled'}>Conferma</button>`); }

// budget: modifica e aggiunta
const selMesi = (prima) => `<select id="vm">${prima}${MESI.map((m, k) => `<option value="${k}">Tutto a ${m}</option>`).join('')}</select>`;
const selDa = (y, x) => `<select id="vd"><option value="">Nessun altro budget</option>${gruppo('L').filter(z => z.id !== x).map(z => `<option value="${z.id}">${esc(z.n)}, ${eu(bud(z, y))}</option>`).join('')}</select>`;
function voceS(i) {
  const v = vo(i), y = (tab === 'piano' && Y) || y0(), B = bud(v, y), u = usato(v, y), cats = Object.entries(S.cat).filter(([, c]) => c.v === i).map(([n]) => n), an = da(y) === 0, l = S.mov.filter(m => vd(m.c) === i && yy(m.d) === y && m.q).sort((a, z) => a.d < z.d ? 1 : -1);
  A = { vid: i, y }; re = null;
  sheet(esc(v.n), `<p>${esc(nomeP(y))}: ${v.g === 'E' ? 'arrivati' : 'spesi'} ${eu(u, 2)} su ${eu(B, 2)}</p>${barra(v, y)}${v.st ? `<small>Negli ultimi 12 mesi: ${eu(v.st)}</small>` : ''}
${v.scad ? `<p class="gap2">Questo budget è la somma delle scadenze: cambia importi e date da lì.</p>${b('go', 'scad', 'Apri le scadenze', 'btn gap2')}` : `<label for="vn">Nome</label><input id="vn" autocomplete="off" value="${esc(v.n)}"><label for="vb">${an ? 'Budget dell\'anno (€)' : 'Budget del periodo (€)'}</label><input id="vb" inputmode="decimal" autocomplete="off" value="${it(B)}">${an ? `<label for="vm">Quando si ${v.g === 'E' ? 'incassa' : 'spende'}</label>${selMesi('<option value="">Come adesso</option><option value="u">Uguale ogni mese</option>')}` : ''}<label for="vd">Prendi o rimetti la differenza in</label>${selDa(y, i)}<div class="box" id="veff">${effetto()}</div>${b('svoce', '', 'Salva', 'btn')}`}
${cats.length ? `<p class="gap2"><small>Categorie comprese: ${cats.map(esc).join(', ')}</small></p>` : ''}${l.length ? `<h3 class="gap2">Movimenti</h3>${l.slice(0, 8).map(m => riga(esc(m.n), data(m.d), eu(Math.abs(m.q), 2), 'mov', m.id)).join('')}` : ''}${v.scad || S.mov.some(m => vd(m.c) === i) ? '' : b('dvoce', i, 'Elimina il budget', 'btn3 gap')}`);
}
function nuovoS(y) {
  y = +y; A = { y, vid: null }; re = null; const an = da(y) === 0;
  sheet('Nuovo budget', `<p>${esc(nomeP(y))}</p><label for="vn">Nome</label><input id="vn" autocomplete="off" placeholder="Es. Corso di ceramica"><label for="ng">Tipo</label><select id="ng"><option value="L">Budget libero</option><option value="F">Spesa fissa</option><option value="C">Certa ma variabile</option><option value="R">Ricorrente senza data</option><option value="E">Entrata</option></select><label for="vb">${an ? 'Quanto per l\'anno (€)' : 'Quanto per il periodo (€)'}</label><input id="vb" inputmode="decimal" autocomplete="off">${an ? `<label for="vm">Quando</label>${selMesi('<option value="u">Uguale ogni mese</option>')}` : ''}<label for="vd">Prendi i soldi da</label>${selDa(y)}<div class="box" id="veff">Scrivi una cifra.</div>${b('cvoce', '', 'Crea il budget', 'btn')}`);
}
// quanto cambia il budget compensato se questo varia di df
const dopoComp = (al, y, g, df) => r2(bud(al, y) + df * (g === 'E' ? 1 : -1));
function effetto() {
  const y = A.y, v = vo(A.vid), n = A.ok ? num($('#vb').value) : v ? bud(v, y) : NaN, g = v ? v.g : $('#ng').value, df = r2((n || 0) - (v ? bud(v, y) : 0)), al = A.ok && vo($('#vd').value), k = r2(chiude(y) + (al ? 0 : df * (g === 'E' ? 1 : -1)));
  if (!(n >= 0)) return 'Scrivi una cifra.';
  if (al && dopoComp(al, y, g, df) < 0) return `In ${esc(al.n)} non c'è abbastanza: ha ${eu(bud(al, y))}.`;
  return `${da(y) === 0 && n ? `Sono ${eu(n / 12)} al mese in media. ` : ''}${df && v ? `${df > 0 ? '+' : ''}${eu(df)} rispetto a ora. ` : ''}${al ? `${esc(al.n)} passa a ${eu(dopoComp(al, y, g, df))}. ` : ''}Il piano chiude ${Math.abs(k) < 10 ? 'in pareggio' : 'a ' + (k > 0 ? '+' : '') + eu(k)}${k <= -10 && !al && df ? '. Per restare in pareggio prendi la differenza da un altro budget' : ''}.`;
}
function distrib(v, y, n, quando) { if (quando === 'u') metti(v, y, Array.from({ length: 12 }, (_, i) => i < da(y) ? 0 : n / (12 - da(y))), n); else if (quando) metti(v, y, Array.from({ length: 12 }, (_, i) => i === +quando ? n : 0), n); else setBud(v, y, n); }
function compensa(g, y, df) { const al = vo($('#vd').value); if (!al) return true; const n = dopoComp(al, y, g, df); if (n < 0) return false; setBud(al, y, n); return true; }

// scadenze
function scadS(i) {
  const s = S.scad.find(s => s.id === i) || { n: '', d: piuM(oggi(), 1), imp: 0, ogni: 12, v: (S.voci.find(v => v.scad) || {}).id || '' }, ogni = [0, 1, 2, 3, 6, 12, 24]; A = { sid: i };
  sheet(i ? esc(s.n) : 'Nuova scadenza', `${s.nota ? `<p>${esc(s.nota)}</p>` : ''}${i && s.d ? `<div class="box"><b>L'hai pagata?</b><div class="two gap"><div><label for="sp" style="margin-top:0">Importo (€)</label><input id="sp" inputmode="decimal" value="${s.imp ? it(s.imp) : ''}"></div><div><label for="sm" style="margin-top:0">Con</label><select id="sm">${S.pag.map(p => `<option>${esc(p.n)}</option>`).join('')}</select></div></div>${b('paga', i, 'Registra il pagamento', 'btn gap')}${b('gia', i, 'È già tra i movimenti', 'btn2 gap')}</div>` : ''}<label for="sn">Nome</label><input id="sn" autocomplete="off" value="${esc(s.n)}"><div class="two"><div><label for="sd">Data</label><input id="sd" type="date" value="${s.d || ''}"></div><div><label for="si">Importo (€)</label><input id="si" inputmode="decimal" value="${s.imp ? it(s.imp) : ''}"></div></div><label for="so">Si ripete</label><select id="so">${ogni.map(k => `<option value="${k}" ${k === (s.ogni || 0) ? 'selected' : ''}>${k ? maiu(ogniT(k)) : 'Una volta sola'}</option>`).join('')}</select><label for="sv">Budget</label><select id="sv">${S.voci.filter(v => v.scad).map(v => `<option value="${v.id}" ${v.id === s.v ? 'selected' : ''}>${esc(v.n)}</option>`).join('')}<option value="" ${s.v ? '' : 'selected'}>Solo promemoria: è già in un altro budget</option></select>${b('sscad', i, 'Salva', 'btn gap2')}${i && s.d ? b('calS', i, 'Promemoria nel calendario', 'btn2 gap') : ''}${i ? b('dscad', i, 'Elimina la scadenza', 'btn3 gap') : ''}`);
}
const avanti = s => { s.fatta = true; if (s.ogni && s.d) { const { fatta, ...z } = s; S.scad.push({ ...z, id: id('s'), d: piuM(s.d, s.ogni) }); } if (s.d && yy(s.d) !== yy(oggi()) && S.piani[yy(oggi())]) s.d = oggi(); };

// ---------- calendario ----------
const giu = s => String(s).replace(/([,;\\])/g, '\\$1');
function scarica(nomeF, testo, tipo) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([testo], { type: tipo })); a.download = nomeF; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const ics = (t, inizio, fine, regola, avviso) => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Finanze di casa//IT', 'BEGIN:VEVENT', 'UID:' + Date.now() + '@finanze-casa', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]|\.\d+/g, ''), inizio, fine, ...(regola ? ['RRULE:' + regola] : []), 'SUMMARY:' + giu(t), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + giu(t), 'TRIGGER:' + avviso, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');

// ---------- PayPal: fa scopa con carta, conto e saldo PayPal ----------
// PayPal e quasi sempre solo il tramite: la spesa esce dalla carta o dal conto. Dal saldo PayPal esce solo quello che non si trova altrove ed e coperto da soldi ricevuti li.
function migra() {
  const k = S.reg.conti || {}, i = S.pag.findIndex(p => p.n === 'PayPal' && p.c === 'paypal'); if (i < 0) return;
  S.pag.splice(i, 1, { n: 'PayPal con carta', c: k.nexi || 'carta' }, { n: 'PayPal con conto', c: k.bcc || 'banca' }, { n: 'PayPal con saldo', c: 'paypal' }); S.mov.forEach(m => { if (m.p === 'PayPal') m.p = 'PayPal con saldo'; });
  const c = co('paypal'); if (c && c.s == null) c.s = 0; salva();
}
function leggiPaypal(r) {
  const c = co('paypal'); if (!c) return toast('Manca il conto PayPal.');
  const presi = new Set(), rt = { [S.reg.conti.nexi]: 'carta', [S.reg.conti.bcc]: 'conto', paypal: 'saldo' }, trov = { carta: 0, conto: 0, saldo: 0 }, nomi = [], nuovi = [], attesa = []; let prima = 0, annullati = 0, disp = saldo(c) || 0;
  const parole = s => s.toUpperCase().split(/[^A-Z0-9À-Ù]+/).filter(w => w.length > 3 && !/^(PAYPAL|ITALIA|IRELAND|EUROPE|LIMITED|PAGAMENTO|PAYMENT|SRL|GMBH)$/.test(w)), stesso = (m, x) => { const p = parole(x.nome); return parole(m.n).some(w => p.includes(w)); };
  const tutti = () => S.mov.concat(S.q).filter(m => m.imp !== undefined && rt[m.conto] && m.pp !== false && !presi.has(m.id)), vicino = (m, x) => { const g = tra(x.d, m.d); return g >= -2 && g <= 9; }, pp = m => /paypal/i.test(m.n + m.p);
  const cerca1 = (x, prova) => tutti().filter(m => m.imp * x.imp > 0 && vicino(m, x) && prova(m)).sort((a, z) => Math.abs(tra(x.d, a.d)) - Math.abs(tra(x.d, z.d)))[0];
  const prendi = (m, x) => { presi.add(m.id); trov[rt[m.conto]]++; if (/non visibile/i.test(m.n)) nomi.push({ id: m.id, n: nome(x.nome, '', x.imp) }); };
  const pari = (m, x) => Math.abs(m.imp - x.imp) < .005; let l = r.righe.filter(x => x.d >= S.dal || (prima++, false)).reverse();
  const giro = f => { l = l.filter(x => { const m = cerca1(x, m => f(m, x)); if (m) prendi(m, x); return !m; }); };
  giro((m, x) => pari(m, x) && stesso(m, x)); giro((m, x) => pari(m, x) && (pp(m) || m.conto === 'paypal')); giro((m, x) => pari(m, x) && !/bancomat/i.test(m.p));
  // gia divisi in un controllo precedente: parte dal saldo, parte da carta o conto
  l = l.filter(x => { if (x.imp > 0 || x.val) return true; const v = tutti().filter(m => m.imp < 0 && vicino(m, x)), s = v.find(m => m.conto === 'paypal' && v.some(z => z.conto !== 'paypal' && z.n === m.n && Math.abs(z.imp + m.imp - x.imp) < .005)); if (!s) return true; prendi(s, x); prendi(v.find(z => z.conto !== 'paypal' && z.n === s.n && Math.abs(z.imp + s.imp - x.imp) < .005), x); return false; });
  giro((m, x) => x.val && (stesso(m, x) || pp(m)) && m.imp / x.imp > .7 && m.imp / x.imp < 1.3);
  // pagamento rimborsato senza passare da carta o conto: si annulla da solo
  l.filter(x => x.imp > 0 && /rimborso/i.test(x.desc)).forEach(x => { const z = l.find(z => z.nome === x.nome && Math.abs(z.imp + x.imp) < .005 && z.d <= x.d); if (z) { l = l.filter(w => w !== x && w !== z); annullati += 2; } });
  for (const x of l) {
    const n = nome(x.nome, '', x.imp), g = indovina(n), o = { n, d: x.d, imp: x.imp, p: 'PayPal con saldo', conto: 'paypal', c: g.c, sicura: g.sicura, nota: x.nota || '' };
    if (x.val) { attesa.push(x); continue; }
    if (x.imp > 0) { disp = r2(disp + x.imp); nuovi.push({ ...o, c: '', sicura: false }); continue; }
    const m = cerca1(x, m => m.conto !== 'paypal' && m.imp > x.imp && stesso(m, x) && r2(m.imp - x.imp) <= disp + .004);
    if (m) { prendi(m, x); const imp = r2(x.imp - m.imp); disp = r2(disp + imp); nuovi.push({ ...o, imp, n: m.n, c: m.c, sicura: !!m.c, nota: `Parte di ${eu(-x.imp, 2)}: il resto da ${co(m.conto).n}` }); }
    else if (-x.imp <= disp + .004) { disp = r2(disp + x.imp); nuovi.push(o); } else attesa.push(x);
  }
  const soli = S.mov.filter(m => m.conto === 'paypal' && !m.gia && !presi.has(m.id) && m.d >= r.da && m.d <= r.a);
  IMP = { titolo: 'PayPal', conto: 'paypal', src: 'paypal', da: r.da, a: r.a, al: r.al, saldo: null, diff: null, uguali: presi.size, annullati, trov, attesa, nomi, prima, nuovi, soli, dopo: disp }; $('#toast').classList.remove('on'); go('imp');
}

// ---------- controllo con la banca ----------
async function leggiEstratto(f) {
  toast('Leggo il file…'); let r; try { r = await Lettori.leggi(f); } catch (e) { return toast(e.message || 'Non riesco a leggere il file.'); }
  if (r.src === 'paypal') return leggiPaypal(r);
  const conto = (S.reg.conti || {})[r.src] || { bcc: 'banca', nexi: 'carta', satispay: 'satispay' }[r.src], c = co(conto); if (!c) return toast('Manca il conto per questo file.');
  const presi = new Set(), nuovi = []; let uguali = 0, prima = 0;
  const cerco = (l, x, N) => l.filter(m => (!N || m.n.toUpperCase() === N) && m.imp !== undefined && m.conto === conto && !presi.has(m.id) && Math.abs(m.imp - x.imp) < .005).map(m => ({ m, g: Math.min(Math.abs(tra(m.d, x.d)), x.dAcq ? Math.abs(tra(m.d, x.dAcq)) : 99) })).filter(z => z.g <= 6).sort((a, z) => a.g - z.g)[0];
  const ok = m => { if (m) { presi.add(m.m.id); uguali++; } return !!m; };
  const resto = r.righe.filter(x => { if (x.d < S.dal) { prima++; return false; } x.N = nome(x.nome, x.desc, x.imp); return true; }).filter(x => !ok(cerco(S.mov, x, x.N.toUpperCase()) || cerco(S.q, x, x.N.toUpperCase())));
  for (const x of resto) {
    if (ok(cerco(S.mov, x) || cerco(S.q, x))) continue;
    const n = x.N, g = indovina(n), k = S.cat[g.c] || {};
    nuovi.push({ n, d: x.dAcq && x.dAcq >= S.dal ? x.dAcq : x.d, imp: x.imp, p: x.p === 'Bancomat' ? S.reg.carte[x.carta] || 'Bancomat' : r.src === 'bcc' ? 'Conto' : (S.pag.find(p => p.c === conto) || {}).n || x.p, conto, c: g.c, sicura: g.sicura, pp: /paypal/i.test(x.nome + ' ' + (x.desc || '')), tr: k.m === 'Trasferimenti' && !k.v });
  }
  const soli = S.mov.filter(m => m.conto === conto && !m.gia && !presi.has(m.id) && m.d >= r.da && m.d <= piu(r.a, -6)); let diff = null;
  if (r.saldo != null && c.s != null) { const dopo = l => som(l.filter(m => m.conto === conto && m.imp !== undefined && !m.gia && !presi.has(m.id) && m.d > r.a).map(m => m.imp)); diff = r2(saldo(c) + som(nuovi.map(x => x.imp)) - dopo(S.mov) - dopo(S.q) - r.saldo); }
  IMP = { titolo: c.n, conto, src: r.src, da: r.da, a: r.a, al: r.al, saldo: r.saldo, diff, uguali, prima, nuovi, soli }; $('#toast').classList.remove('on'); go('imp');
}

// ---------- azioni ----------
const qq = x => S.q.find(q => q.id === x), mv = x => S.mov.find(m => m.id === x), togli = q => { S.q = S.q.filter(z => z !== q); };
const X = {
  go: x => { chiudi(); if (x !== 'imp') IMP = null; go(x); }, chiudi, add: () => apriAdd(), carica: () => $('#fdati').click(), estratto: () => $('#festr').click(),
  zero: () => { S = vuoto(); salva(); go('piano'); }, piuM: () => { quanti += 60; $('#ml').innerHTML = ml(); }, anno: x => { Y = +x; go('piano', 1); },
  tipo: x => { A.t = x; A.c = ''; if (x === 'T') { const l = S.conti.filter(c => !c.credito); A.p = l[0].id; A.verso = (l[1] || l[0]).id; } else A.p = x === 'E' ? S.pag.filter(p => p.c === S.pag[0].c).pop().n : S.pag[0].n; add(); },
  k: x => { if (x === '⌫') A.v = A.v.slice(0, -1); else if (x === ',') { if (!A.v.includes(',')) A.v = (A.v || '0') + ','; } else if (!/,\d\d$/.test(A.v) && A.v.length < 8) A.v = (A.v === '0' ? '' : A.v) + x; add(); },
  cat: x => { A.c = x; add(); }, pag: x => { A.p = x; add(); }, div: x => { D.q = +x ? it(D.t / x) : '0'; re(); },
  salva: () => {
    const u = foto(), v = num(A.v), y = { d: A.d, n: A.n.trim() };
    if (A.t === 'T') { rec({ ...y, n: `${co(A.p).n} → ${co(A.verso).n}`, imp: -v, p: co(A.p).n, conto: A.p, verso: A.verso, q: 0 }); return fatto(`Spostati ${eu(v, 2)}`, u); }
    if (A.t === 'E') {
      if (A.c.startsWith('r:')) { const r = S.rimb.find(r => r.id === A.c.slice(2)), w = refund(r, v); rec({ ...y, n: 'Rimborso: ' + r.n, imp: v, c: r.c, p: A.p, rimb: r.id, q: 0, nota: y.n }); return fatto(w ? `${r.n}: mancano ancora ${eu(w, 2)}` : `${r.n}: recuperato tutto`, u); }
      rec({ ...y, n: y.n || A.c, imp: v, c: A.c, p: A.p }); return fatto(`Registrati ${eu(v, 2)} in ${A.c}`, u);
    }
    const m = rec({ ...y, n: y.n || D.n || A.c, imp: -v, c: A.c, p: A.p, nota: y.n ? D.n : '', quota: D.s ? mia() : undefined }); if (y.n && S.reg.neg[y.n.toUpperCase()] === undefined) impara(y.n, A.c);
    fatto(m.rid ? `${eu(-m.q, 2)} in ${A.c}, ${eu(v + m.q, 2)} da recuperare` : `Salvato: ${eu(v, 2)} in ${A.c}`, u);
  },
  mov: x => { const m = mv(x), r = S.rimb.find(r => r.id === m.rid); D = { t: -m.imp, s: !!r, q: r ? it(r.q) : '', n: m.nota || '', c: m.c, g: r ? r.g : 0 }; movS(x); },
  smov: x => {
    const u = foto(), m = mv(x), sempre = $('#sempre').checked, cambiata = m.c !== D.c; m.c = D.c; m.nota = D.n; let r = S.rimb.find(r => r.id === m.rid);
    if (m.imp < 0) {
      const q = r2(mia()); m.q = -q;
      if (D.s && q < D.t - .004) { if (!r) { m.rid = id('r'); r = { id: m.rid, d: m.d, t: D.t, g: 0 }; S.rimb.unshift(r); } Object.assign(r, { n: m.n, c: m.c, q }); }
      else if (r && !r.g) { S.rimb = S.rimb.filter(z => z !== r); delete m.rid; } else if (r) Object.assign(r, { c: m.c, q });
    } else if (cambiata) m.q = m.imp;
    if (cambiata) legaExtra(m);
    if (sempre) { const k = m.n.toUpperCase(); S.reg.neg[k] = D.c; S.reg.chiedi = S.reg.chiedi.filter(z => z !== k); S.reg.occhio = S.reg.occhio.filter(z => z !== k); }
    fatto(sempre ? `Da ora ${m.n} va in ${D.c}` : 'Movimento aggiornato', u);
  },
  delmov: x => { const u = foto(), e = via(mv(x)); if (e) return toast(e); fatto('Movimento eliminato', u); },
  ok: x => { const u = foto(), q = qq(x), k = q.n.toUpperCase(), nota = S.reg.neg[k] !== undefined; togli(q); rec({ d: q.d, n: q.n, imp: q.imp, c: q.c, p: q.p, conto: q.conto, nota: q.nota || '' }); if (!nota) impara(q.n, q.c); fatto(S.reg.chiedi.includes(k) ? `${q.n} in ${q.c}. La prossima volta te lo richiedo.` : !nota && S.reg.neg[k] ? `${q.n} in ${q.c}. Lo ricorderò.` : `${q.n} in ${q.c}`, u); },
  det: x => { const q = qq(x); D = { ...nuovaD(), t: -q.imp, c: q.c, n: q.nota || '' }; detS(x); },
  detok: x => { const u = foto(), q = qq(x); togli(q); const m = rec({ d: q.d, n: q.n, imp: q.imp, c: D.c, p: q.p, conto: q.conto, nota: D.n, quota: D.s ? mia() : undefined }); fatto(m.rid ? `${eu(-m.q, 2)} in ${D.c}, ${eu(m.q - m.imp, 2)} da recuperare` : `${q.n} in ${D.c}`, u); },
  butta: x => { const u = foto(); togli(qq(x)); fatto('Non registrato', u); },
  entra: x => {
    const u = foto(), q = qq(x), s = $('#e' + x).value, k = s[0], z = s.slice(2), bs = { d: q.d, n: q.n, imp: q.imp, p: q.p, conto: q.conto }; togli(q);
    if (k === 'r') { const r = S.rimb.find(r => r.id === z), w = refund(r, q.imp); rec({ ...bs, n: 'Rimborso: ' + r.n, c: r.c, rimb: r.id, q: 0, nota: q.n }); return fatto(w ? `${r.n}: mancano ancora ${eu(w, 2)}` : `${r.n}: recuperato tutto`, u); }
    if (k === 'm') { const m = mv(z); rec({ ...bs, n: 'Rimborso: ' + m.n, c: m.c, nota: q.n }); return fatto(`${m.n}: ti è costato ${eu(Math.max(0, -m.imp - q.imp), 2)}`, u); }
    if (k === 'x') { rec({ ...bs, c: Object.keys(S.cat).find(c => S.cat[c].m === 'Entrate' && S.cat[c].v === 'extra' && !S.cat[c].chiusa) || '' }); return fatto(`${eu(q.imp, 2)} in Extra budget`, u); }
    rec({ ...bs, c: z }); fatto(`${eu(q.imp, 2)} in ${z}`, u);
  },
  var1: x => { const u = foto(); togli(qq(x)); fatto('Vale solo per questa volta', u); },
  varx: x => { const u = foto(), q = qq(x), m = mv(q.mid), v = vo(q.vid); anni().forEach(y => { if (y < yy(m.d)) return; const a = arr(v, y).slice(); for (let i = y === yy(m.d) ? mm(m.d) + 1 : 0; i < 12; i++) if (a[i]) a[i] = q.x; S.piani[y].m[v.id] = a; }); togli(q); const y = anni().pop(); fatto(`${v.n}: ${eu(q.x, 2)} da ora in poi. Il piano ${y} chiude ${comeChiude(y)}`, u); },
  vare: x => { const u = foto(), q = qq(x), m = mv(q.mid), e = r2(q.x - q.p); m.q = q.p; S.extra.push({ d: m.d, n: 'In più: ' + vo(q.vid).n, v: e, mid: m.id }); togli(q); fatto(`${eu(e, 2)} in Extra budget`, u); },
  ric: x => { const r = S.rimb.find(r => r.id === x); sheet(esc(r.n), `<p>Mancano ${eu(wait(r), 2)}</p><label for="rv">Quanto ti hanno dato (€)</label><input id="rv" inputmode="decimal" value="${it(wait(r))}"><label for="rp">Dove sono arrivati</label><select id="rp">${S.conti.filter(c => !c.credito).map(c => `<option value="${c.id}">${esc(c.n)}</option>`).join('')}</select><small class="gap">Se arrivano anche con l'estratto conto, l'app li riconosce e non li conta due volte.</small>${b('ricok', x, 'Segna ricevuto', 'btn gap2')}${b('perso', x, 'Non arriva più: è spesa mia', 'btn2 gap')}`); },
  ricok: x => { const v = num($('#rv').value); if (!(v > 0)) return toast('Scrivi quanto hai ricevuto'); const u = foto(), c = $('#rp').value, r = S.rimb.find(r => r.id === x), w = refund(r, v); rec({ n: 'Rimborso: ' + r.n, imp: r2(v), c: r.c, p: co(c).n, conto: c, rimb: r.id, q: 0 }); fatto(w ? `Ricevuti ${eu(v, 2)}, mancano ${eu(w, 2)}` : `${r.n}: recuperato tutto`, u); },
  perso: x => { const u = foto(), r = S.rimb.find(r => r.id === x), w = wait(r), m = S.mov.find(m => m.rid === x); r.q = r2(r.q + w); if (m) m.q = r2(m.q - w); fatto(`${eu(w, 2)} passati in ${r.c}`, u); },
  usax: y => { const v = num($('#xv').value), z = vo($('#xc').value); y = +y; if (!(v > 0 && v <= xt() + .004)) return toast(`Scegli una cifra fino a ${eu(xt(), 2)}`); const u = foto(); setBud(z, y, r2(bud(z, y) + v)); S.extra.push({ d: oggi(), n: 'Usato per ' + z.n, v: -v, y }); fatto(`${eu(v, 2)} in più per ${z.n}`, u); },
  voce: x => voceS(x), nuovo: y => nuovoS(y),
  svoce: () => {
    const v = vo(A.vid), y = A.y, n = num($('#vb').value), nn = $('#vn').value.trim(); if (!(n >= 0)) return toast('Scrivi una cifra.'); if (!nn) return toast('Scrivi un nome.');
    const u = foto(); if (!compensa(v.g, y, r2(n - bud(v, y)))) return toast('In quel budget non c\'è abbastanza.'); v.n = nn; distrib(v, y, n, $('#vm') ? $('#vm').value : ''); fatto(`${nn}: ${eu(n)}. Il piano chiude ${comeChiude(y)}`, u);
  },
  cvoce: () => {
    const y = A.y, n = num($('#vb').value), nn = $('#vn').value.trim(), g = $('#ng').value; if (!nn) return toast('Scrivi un nome.'); if (!(n > 0)) return toast('Scrivi una cifra.'); if (S.cat[nn]) return toast('Esiste già una categoria con questo nome.');
    const u = foto(); if (!compensa(g, y, n)) return toast('In quel budget non c\'è abbastanza.'); const v = { id: id('v'), g, n: nn }; S.voci.push(v); S.cat[nn] = { m: g === 'E' ? 'Entrate' : 'I miei budget', v: v.id }; distrib(v, y, n, $('#vm') ? $('#vm').value : 'u'); Y = y; fatto(`${nn} creato. Il piano chiude ${comeChiude(y)}`, u, 'piano');
  },
  dvoce: x => { const u = foto(), v = vo(x), alt = S.voci.find(z => /varie/i.test(z.n) && z.id !== x) || S.voci.find(z => z.g === 'L' && z.id !== x); S.voci = S.voci.filter(z => z !== v); Object.values(S.piani).forEach(p => delete p.m[x]); Object.entries(S.cat).forEach(([n, c]) => { if (c.v !== x) return; if (c.m === 'I miei budget' || !alt || v.g === 'E') delete S.cat[n]; else c.v = alt.id; }); const y = Y || y0(); fatto(`${v.n} eliminato. Il piano ${y} chiude ${comeChiude(y)}`, u); },
  prep: () => { const u = foto(), y = Math.max(...anni()); S.piani[y + 1] = { da: 1, m: JSON.parse(JSON.stringify(S.piani[y].m)) }; Y = y + 1; fatto(`Piano ${y + 1} creato con le cifre del ${y}: controllalo`, u, 'piano'); },
  sposta: x => { const [a, z, v] = x.split(','), u = foto(), y = y0(), p = vo(a), q = vo(z); setBud(p, y, r2(bud(p, y) - v)); setBud(q, y, r2(bud(q, y) + +v)); fatto(`Spostati ${eu(+v)} da ${p.n}`, u); },
  compra: () => { const l = Object.entries(S.cat).filter(([, c]) => c.v === P.vid).map(([n]) => n); apriAdd({ v: it(num(P.v)), c: l.length === 1 ? l[0] : '' }); },
  penso: () => { const u = foto(); S.desideri.push({ vid: P.vid, v: num(P.v), d: oggi() }); fatto('Aggiunto a Ci sto pensando', u); }, desid: i => { const u = foto(); S.desideri.splice(+i, 1); fatto('Tolto dalla lista', u); },
  scad: x => scadS(x),
  sscad: x => { const n = $('#sn').value.trim(), d = $('#sd').value || null, imp = num($('#si').value) || 0; if (!n) return toast('Scrivi un nome.'); const u = foto(); let s = S.scad.find(s => s.id === x); if (!s) { s = { id: id('s') }; S.scad.push(s); } else if (s.imp !== imp || s.d !== d) { delete s.stima; delete s.nota; } Object.assign(s, { n, d, imp, ogni: +$('#so').value, v: $('#sv').value }); fatto('Scadenza salvata', u); },
  dscad: x => { const u = foto(); S.scad = S.scad.filter(s => s.id !== x); fatto('Scadenza eliminata', u); },
  paga: x => { const s = S.scad.find(s => s.id === x), v = num($('#sp').value), c = S.cat[s.c] ? s.c : Object.keys(S.cat).find(n => s.v && S.cat[n].v === s.v); if (!(v > 0)) return toast('Scrivi l\'importo pagato'); if (!c) return toast('Per un promemoria senza budget registra la spesa con Aggiungi, poi tocca "È già tra i movimenti".'); const u = foto(); rec({ n: s.n + (s.per ? ' ' + s.per : ''), imp: -v, c, p: $('#sm').value }); avanti(s); fatto(`${s.n}: pagata${s.ogni ? ', la prossima è già in lista' : ''}`, u); },
  gia: x => { const u = foto(), s = S.scad.find(s => s.id === x); avanti(s); fatto(`${s.n}: segnata come pagata`, u); },
  calS: x => { const s = S.scad.find(s => s.id === x), g = d => d.replace(/-/g, ''); scarica('promemoria.ics', ics(`${s.n}${s.per ? ' ' + s.per : ''}${s.imp ? ' ' + eu(s.imp) : ''}`, 'DTSTART;VALUE=DATE:' + g(s.d), 'DTEND;VALUE=DATE:' + g(piu(s.d, 1)), s.ogni ? 'FREQ=MONTHLY;INTERVAL=' + s.ogni : '', '-P7D'), 'text/calendar'); toast('Apri il file scaricato per aggiungerlo al calendario. Avvisa 7 giorni prima.'); },
  cal: x => {
    const g = Math.min(28, Math.max(1, parseInt($('#pg').value) || 2)), o = $('#po').value || '18:00'; S.ctrl.g = g; S.ctrl.o = o; salva(); let d = oggi().slice(0, 8) + String(g).padStart(2, '0'); if (d <= oggi()) d = piuM(d, 1);
    const [h, mi] = o.split(':').map(Number), fm = Math.min(h * 60 + mi + 15, 1439), gs = d.replace(/-/g, ''), z = gs + 'T' + o.replace(':', '') + '00', f = gs + 'T' + String(Math.floor(fm / 60)).padStart(2, '0') + String(fm % 60).padStart(2, '0') + '00', t = 'Carica l\'estratto conto nell\'app';
    if (x === 'g') window.open('https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(t) + '&dates=' + z + '/' + f + '&recur=' + encodeURIComponent('RRULE:FREQ=MONTHLY'), '_blank', 'noopener');
    else { scarica('promemoria-estratto-conto.ics', ics(t, 'DTSTART:' + z, 'DTEND:' + f, 'FREQ=MONTHLY', 'PT0M'), 'text/calendar'); toast('Apri il file scaricato per aggiungerlo al calendario.'); }
  },
  conto: x => { const c = co(x); sheet(esc(c.n), `${c.s == null ? '' : `<p>Nell'app ci sono ${eu(saldo(c), 2)}.</p>`}<label for="cs">Quanto c'è davvero oggi (€)</label><input id="cs" inputmode="decimal" value="${c.s == null ? '' : it(saldo(c))}">${b('sconto', x, 'Salva il saldo', 'btn gap2')}`); },
  sconto: x => { const c = co(x), v = num($('#cs').value); if (isNaN(v)) return toast('Scrivi il saldo'); const u = foto(), pr = saldo(c); if (pr == null) { c.s = 0; c.s = r2(v - saldo(c)); } else c.s = r2(c.s + v - pr); fatto(pr == null || Math.abs(v - pr) < .005 ? 'Saldo salvato' : `Saldo corretto di ${eu(v - pr, 2)}`, u); },
  impok: () => {
    const u = foto(), Z = IMP; let a = 0, z = 0;
    for (const x of Z.nuovi) { const o = { d: x.d, n: x.n, imp: x.imp, p: x.p, conto: x.conto, c: x.c, nota: x.nota || '', pp: x.pp }; if (x.c && x.sicura) { if (x.scelta && !x.tr && S.reg.neg[x.n.toUpperCase()] === undefined) impara(x.n, x.c); rec(o); a++; } else { S.q.push({ id: id('q'), t: 'mov', ...o }); z++; } }
    (Z.nomi || []).forEach(k => { const q = qq(k.id), m = mv(k.id); if (m) m.n = k.n; if (q) { q.n = k.n; q.c = indovina(k.n).c; } });
    if (Z.src === 'bcc') S.ctrl.mese = oggi().slice(0, 7); S.ctrl.d = oggi(); IMP = null; fatto(a + z ? `${a} ${a === 1 ? 'registrato' : 'registrati'}${z ? `, ${z} da sistemare` : ''}` : 'Controllo fatto', u, z ? 'conferma' : 'mese');
  },
  impno: () => { IMP = null; go('altro'); },
  copia: async () => {
    S.copia = oggi(); salva(); const t = JSON.stringify({ app: 'finanze-casa', v: 1, quando: new Date().toISOString(), dati: S }), n = `finanze-casa-${oggi()}.json`;
    try { const f = new File([t], n, { type: 'application/json' }); if (/Android|iPhone/i.test(navigator.userAgent) && navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: n }); return go('altro', 1); } } catch (e) { if (e.name === 'AbortError') return; }
    scarica(n, t, 'application/json'); go('altro', 1); toast('Copia scaricata: ' + n);
  }
};
async function caricaDati(f) {
  let j; try { j = JSON.parse(await f.text()); } catch (e) { return toast('Questo file non è una copia dei dati.'); } if (j.app !== 'finanze-casa' || !j.dati || !j.dati.voci) return toast('Questo file non è una copia dei dati.');
  const u = S ? foto() : null; S = j.dati; Y = null; migra(); salva(); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { }); go('mese'); toast('Dati caricati', u);
}

// ---------- eventi ----------
document.addEventListener('click', e => { if (e.target.id === 'sheet') return chiudi(); const t = e.target.closest('button'); if (!t) return; if (t.id === 'undo') { const u = undo; $('#toast').classList.remove('on'); if (u) u(); return; } const f = X[t.dataset.a]; if (f) f(t.dataset.x); });
document.addEventListener('input', e => {
  const t = e.target, v = t.value; if (t.id === 'cerca') { cerca = v; quanti = 40; $('#ml').innerHTML = ml(); } if (t.id === 'an') A.n = v; if (t.id === 'dn') D.n = v;
  if (t.id === 'dq') { D.q = v; $('#dr').textContent = sumD(); $('[data-main]').disabled = !(okD() && D.c); } if (t.id === 'vb') { A.ok = true; $('#veff').innerHTML = effetto(); }
  if (t.id === 'pv') { P.v = v; const h = document.createElement('div'); h.innerHTML = V.posso(); $('#pres').innerHTML = h.querySelector('#pres').innerHTML; }
});
document.addEventListener('change', e => {
  const t = e.target, d = t.dataset, v = t.value;
  if (t.id === 'fdati' || t.id === 'festr') { const f = t.files[0]; if (f) (t.id === 'fdati' ? caricaDati : leggiEstratto)(f).finally(() => { t.value = ''; }); return; }
  if (t.id === 'pc') { P.vid = v; go('posso', 1); } if (t.id === 'ds') { D.s = t.checked; D.q = ''; re(); } if (t.id === 'mc') { D.c = v; re(); } if (t.id === 'ac') { A.c = v; add(); } if (t.id === 'ad') { A.d = v || oggi(); add(); } if (t.id === 'ada') { A.p = v; add(); } if (t.id === 'aver') { A.verso = v; add(); }
  if (t.id === 'an' && A.t === 'U' && !A.c && v.trim()) { const c = indovina(nome(v, '', 0)).c, k = S.cat[c]; if (k && !k.chiusa && k.m !== 'Trasferimenti' && k.m !== 'Entrate') { A.c = c; setTimeout(add, 0); } }
  if (t.id === 'vd' || t.id === 'ng') { A.ok = true; $('#veff').innerHTML = effetto(); }
  if (d.qc) { qq(d.qc).c = v; salva(); go('conferma', 1); }
  if (d.ic !== undefined) { const x = IMP.nuovi[+d.ic], c = S.cat[v] || {}; x.c = v; x.sicura = !!v; x.scelta = true; x.tr = c.m === 'Trasferimenti' && !c.v; }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') chiudi(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && S && !$('#sheet').classList.contains('on') && !IMP && ['mese', 'piano'].includes(tab)) go(tab, 1); });
try { S = JSON.parse(localStorage.getItem(K)); } catch (e) { S = null; }
if (S) migra();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
go('mese');
}
