// Lettori di estratti conto. Tutto resta sul dispositivo: nessun file viene inviato altrove.
const Lettori = (() => {
  const num = s => parseFloat(String(s).replace(/\./g, '').replace(',', '.')), iso = d => d.split('/').reverse().join('-');
  const carica = src => new Promise((ok, ko) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => ko(new Error('Manca il file ' + src)); document.head.append(s); });
  async function testoPdf(buf) {
    if (!globalThis.pdfjsLib) { await carica('pdf.min.js'); await carica('pdf.worker.min.js'); }
    const doc = await pdfjsLib.getDocument({ data: buf, isEvalSupported: false }).promise, righe = [];
    for (let p = 1; p <= doc.numPages; p++) {
      const c = await (await doc.getPage(p)).getTextContent(); let r = '', y = null, fine = null;
      for (const i of c.items) {
        if (!i.str && !i.hasEOL) continue;
        const yy = i.transform[5], x = i.transform[4], h = Math.abs(i.transform[3]) || 8;
        if (y !== null && i.str && Math.abs(yy - y) > h * .5) { if (r.trim()) righe.push(r.trim()); r = ''; fine = null; }
        if (i.str) { if (r && fine !== null && x - fine > h * .15 && !/\s$/.test(r) && !/^\s/.test(i.str)) r += ' '; r += i.str; y = yy; fine = x + i.width; }
      }
      if (r.trim()) righe.push(r.trim());
    }
    return righe.map(x => x.replace(/\s+/g, ' '));
  }
  // --- banca: lista movimenti BCC / Inbank
  function bcc(t) {
    const sm = t.slice(0, 20).join(' ').match(/IT\d\d[A-Z]\d{10,}\s*([+-]) ([\d.]+,\d\d)/), al = (t.join(' ').match(/SALDO CONTABILE AL (\d\d\/\d\d\/\d{4})/) || [])[1];
    const per = (t.join(' ').match(/(\d\d\/\d\d\/\d{4}) - (\d\d\/\d\d\/\d{4})/) || []);
    const skip = /^(Pagina \d+|\d\d\/\d\d\/\d{4} - \d\d|Denominazione|BANCA DI CREDITO COOPERATIVO DI [A-Z]+ \([A-Z]+\) SCRI$|SALDO CONTABILE|CONTO:|IT\d\d[A-Z]\d{10}|BIC$|Conto$|.* - IT\d\d[A-Z]\d+$|CCRTIT|DESCRIZIONE OPERAZIONE|VALUTA$|DATA MOV\.|PERIODO:)/;
    const out = []; let c = null;
    for (const l of t) {
      if (/^Totale entrate/.test(l)) break; if (!l || skip.test(l)) continue;
      const m = l.match(/^(\d+) (\d\d\/\d\d\/\d{4}) (\d\d\/\d\d\/\d{4})(?: ([+-]) ([\d.]+,\d\d)(?: €)?)?\s*(.*)$/);
      if (m) { c = { d: iso(m[2]), imp: m[4] ? num(m[5]) * (m[4] === '-' ? -1 : 1) : null, desc: m[6] || '' }; out.push(c); continue; }
      const a = l.match(/^([+-]) ([\d.]+,\d\d)(?: €)?(?:\s+(.*))?$/); if (a && c && c.imp === null) { c.imp = num(a[2]) * (a[1] === '-' ? -1 : 1); if (a[3]) c.desc += ' ' + a[3]; continue; }
      if (c) c.desc += ' ' + l;
    }
    out.forEach(nomeBcc);
    if (out.some(r => r.imp === null)) throw new Error('Alcuni importi non si leggono in questo PDF.');
    return { src: 'bcc', righe: out, saldo: sm ? num(sm[2]) * (sm[1] === '-' ? -1 : 1) : null, al: al ? iso(al) : null, da: per[1] ? iso(per[1]) : null, a: per[2] ? iso(per[2]) : null };
  }
  // ricava esercente, carta e tipo di pagamento dalla descrizione della banca
  function nomeBcc(r) {
      const d = r.desc = r.desc.replace(/\s+/g, ' ').trim(); r.carta = (d.match(/CARTA N\. \d+\*+(\d{3})/) || [])[1] || ''; r.p = 'Conto'; let n = '';
      if (/PAGAMENTO P\.O\.S\.|PAGOBANCOMAT|PRE-ADDEBITO POS/.test(d)) { r.p = 'Bancomat'; const k = d.match(/DATA-ORA [\d-]+ (?:[\d.]+ )?(.+?) 500[0O]*(?:-|\s|\.|$)/) || d.match(/PAGOBANCOMAT .*? PRESSO (.+)$/) || d.match(/PRE-ADDEBITO POS (?:ITALIA )?(.+)$/); n = k ? k[1] : d; const q = d.match(/DATA-ORA (\d\d)-(\d\d)-(\d{4})/); if (q) r.dAcq = q[3] + '-' + q[2] + '-' + q[1]; }
      else if (/PRELEVAMENTO|PRELIEVO/.test(d)) n = 'PRELIEVO CONTANTI';
      else if (/Satispay/i.test(d)) n = 'SATISPAY (ricarica)';
      else if (/NEXI|CARTASI/i.test(d)) n = 'NEXI (saldo mensile carta)';
      else if (/RATA MUTUO/.test(d)) n = 'PAGAMENTO RATA MUTUO';
      else if (/S\.D\.D\.|R\.I\.D\.|UTENZA|FASTPAY/.test(d)) n = (d.match(/CRED\. (.+?) (?:ID\.MANDATO|RIF\.)/) || [])[1] || d.slice(0, 40);
      else if (/Fav:/.test(d) && r.imp < 0 && !/^COMMISSIONI/.test(d)) n = (d.match(/Fav: (.+?) IBAN/) || [])[1] || d.slice(0, 40);
      else if (r.imp > 0) n = (d.match(/Ordinante: (.+?) Causale/) || [])[1] || d.slice(0, 50);
      else if (/^COMMISSIONI/.test(d)) n = 'COMMISSIONI BONIFICO'; else n = d.slice(0, 40);
      r.nome = n.trim(); return r;
  }
  // --- Satispay: report PDF
  const MESI = 'gen feb mar apr mag giu lug ago set ott nov dic'.split(' ');
  function satispay(t) {
    const out = []; let c = null;
    for (const l of t) {
      let m = l.match(/^(\d{1,2}) ([a-z]{3}) (\d{4})(?:\s+(.*))?$/);
      if (m && MESI.includes(m[2])) { c = { d: `${m[3]}-${String(MESI.indexOf(m[2]) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`, r: m[4] ? [m[4]] : [] }; continue; }
      if (!c) continue;
      const id = l.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{4,})/);
      if (id) {
        const tx = c.r.join(' ') + ' ' + l, e = [...tx.matchAll(/(-?[\d.]+,\d\d) €/g)].map(x => num(x[1]));
        const righe = c.r.filter(x => !/^\d\d:\d\d$/.test(x)), nome = (righe[0] || 'Satispay').replace(/ -?[\d.]+,\d\d €.*$/, '').replace(/^\d\d:\d\d /, '');
        if (e.length) out.push({ d: c.d, nome: /Persona/.test(tx) ? 'Satispay: ' + nome : nome, imp: e[0], saldo: e[e.length - 1], desc: tx, p: 'Satispay', banca: /Dalla Banca|Ricarica Satispay/i.test(tx) });
        c = null; continue;
      }
      c.r.push(l);
    }
    const s = out.length ? out[0].saldo : null, ds = out.map(r => r.d).sort();
    return { src: 'satispay', righe: out.filter(r => !r.banca), saldo: s, al: ds[ds.length - 1], da: ds[0], a: ds[ds.length - 1], tutte: out.length };
  }
  // --- PayPal: pagina Attivita stampata in PDF (dal piu recente al piu vecchio, senza anno nelle righe)
  function paypal(t) {
    const per = t.join(' ').match(/Data: (\d\d)\/(\d\d)\/(\d\d)-(\d\d)\/(\d\d)\/(\d\d)/); if (!per) throw new Error('Non trovo il periodo nel PDF di PayPal. Scegli le date nel filtro prima di stampare.');
    const a = `20${per[6]}-${per[5]}-${per[4]}`, da = `20${per[3]}-${per[2]}-${per[1]}`, out = []; let y = +a.slice(0, 4), ult = a.slice(5), c = null, prec = '';
    for (const l of t) {
      const m = l.match(/^(.*?)\s*([−+-])\s?([\d.]+,\d\d) (€|\$|£|[A-Z]{3})/), g = l.match(/^(?:[A-Z]{2} )?(\d{1,2}) ([a-z]{3}) ?[.·•] ?(.*)$/);
      if (m) c = { nome: m[1].replace(/^[A-Z]{2} (?=[A-Z][a-z])/, '') || prec, imp: num(m[3]) * (m[2] === '+' ? 1 : -1), val: m[4] === '€' ? '' : m[4] };
      else if (g && MESI.includes(g[2]) && c) { const k = String(MESI.indexOf(g[2]) + 1).padStart(2, '0') + '-' + g[1].padStart(2, '0'); if (k > ult) y--; ult = k; out.push({ ...c, d: y + '-' + k, desc: g[3], p: 'PayPal' }); c = null; }
      else if (/^".*"$/.test(l) && out.length) out[out.length - 1].nota = l.slice(1, -1);
      prec = l;
    }
    if (!out.length) throw new Error('In questo PDF di PayPal non trovo movimenti.');
    return { src: 'paypal', righe: out, saldo: null, al: a, da, a };
  }
  // --- Amazon: pagina "I miei ordini" stampata in PDF
  function amazon(t) {
    const out = []; let o = null, dopo = false; const menu = /^(Il pacco|Consegn|Restitui|Acquistalo|Altre opzioni|Traccia|Condividi|Scrivi|Ricevi|Aggiungi|Visualizza|ORDINE|INVIA|TOTALE|Reso|Rimbors|Annull|Lascia|In arrivo|Arriv|Spedit|https?|\d+\/\d+|\d\d\/\d\d\/\d\d|I miei ordini|Archivia|Elimina|Gestisci|Verr|Pacco|La tua|Il tuo|Hai|Data|Stato|Richiedi|Contatta|Chiedi|Problema)/i;
    t.forEach((l, i) => {
      if (/^ORDINE EFFETTUATO IL/i.test(l)) { o = { d: null, imp: 0, art: [] }; out.push(o); dopo = false; return; } if (!o) return;
      const g = l.match(/^(\d{1,2}) ([a-z]{3})[a-z]* (20\d\d)$/); if (g && !o.d) { o.d = g[3] + '-' + String(MESI.indexOf(g[2]) + 1).padStart(2, '0') + '-' + g[1].padStart(2, '0'); return; }
      const m = l.match(/^([\d.]+,\d\d) €$/); if (m && !o.imp) { o.imp = num(m[1]); return; }
      if (/^ORDINE #/i.test(l)) { dopo = true; return; } if (!dopo || menu.test(l) || l.length < 12) return;
      if (!/[.…]$/.test(t[i - 1] || '') && o.art.length && o.ult === i - 1) o.art[o.art.length - 1] += ' ' + l; else o.art.push(l); o.ult = i;
    });
    return { src: 'amazon', righe: out.filter(o => o.d && o.imp && o.art.length).map(o => ({ d: o.d, imp: -o.imp, nota: o.art.slice(0, 4).map(x => x.length > 60 ? x.slice(0, 57) + '…' : x).join('; ') })) };
  }
  // --- Excel (Nexi): apre lo zip e legge il primo foglio
  async function zip(buf) {
    const v = new DataView(buf), u = new Uint8Array(buf); let e = buf.byteLength - 22; while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('Il file non è un Excel valido.');
    let p = v.getUint32(e + 16, true); const n = v.getUint16(e + 10, true), f = {};
    for (let i = 0; i < n; i++) { const met = v.getUint16(p + 10, true), cs = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), o = v.getUint32(p + 42, true); f[new TextDecoder().decode(u.subarray(p + 46, p + 46 + nl))] = { met, cs, o }; p += 46 + nl + xl + cl; }
    return async nome => { const x = f[nome]; if (!x) return null; const st = x.o + 30 + v.getUint16(x.o + 26, true) + v.getUint16(x.o + 28, true), d = u.subarray(st, st + x.cs); return x.met === 0 ? new TextDecoder().decode(d) : new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text(); };
  }
  async function excel(buf) {
    const z = await zip(buf), X = s => new DOMParser().parseFromString(s, 'application/xml'), tx = n => [...n.getElementsByTagNameNS('*', 't')].map(t => t.textContent).join('');
    const ss = await z('xl/sharedStrings.xml'), str = ss ? [...X(ss).getElementsByTagNameNS('*', 'si')].map(tx) : [], sh = await z('xl/worksheets/sheet1.xml'); if (!sh) throw new Error('Non trovo il foglio nel file Excel.');
    return [...X(sh).getElementsByTagNameNS('*', 'row')].map(r => [...r.getElementsByTagNameNS('*', 'c')].map(c => { const t = c.getAttribute('t'), v = c.getElementsByTagNameNS('*', 'v')[0]; return t === 'inlineStr' ? tx(c) : !v ? '' : t === 's' ? str[+v.textContent] : t === 'str' ? v.textContent : +v.textContent; }));
  }
  function nexi(rows) {
    const out = [];
    for (const r of rows) { const k = r.findIndex(x => typeof x === 'string' && /^\d\d\/\d\d\/\d{4}$/.test(x)); if (k < 0) continue; const v = r.slice(k), imp = v.slice(4).find(x => typeof x === 'number'); if (imp === undefined) continue; const desc = String(v[3]).replace(/\*/g, ' ').replace(/\s+/g, ' ').trim(); out.push({ d: iso(v[0]), imp: -imp, desc, nome: desc, p: 'Carta di credito' }); }
    if (!out.length) throw new Error('In questo Excel non trovo movimenti Nexi.');
    const ds = out.map(r => r.d).sort(); return { src: 'nexi', righe: out, saldo: null, da: ds[0], a: ds[ds.length - 1], al: ds[ds.length - 1] };
  }
  async function leggi(file) {
    const buf = await file.arrayBuffer(), h = new Uint8Array(buf, 0, 4);
    if (h[0] === 0x50 && h[1] === 0x4b) return nexi(await excel(buf));
    if (h[0] !== 0x25 || h[1] !== 0x50) throw new Error('Formato non riconosciuto. Servono il PDF della banca, il PDF di Satispay, il PDF di PayPal o l\'Excel di Nexi.');
    const t = await testoPdf(buf), tutto = t.slice(0, 60).join(' ');
    if (/SALDO CONTABILE AL/.test(tutto)) return bcc(t); if (/Lista Transazioni/i.test(tutto)) return satispay(t); if (/PayPal: Cronologia/i.test(tutto)) return paypal(t); if (/ORDINE EFFETTUATO IL/i.test(t.join(' '))) return amazon(t);
    if (t.length > 3) return { src: 'documento', testo: t };
    throw new Error('Questo PDF non contiene testo: fai uno screenshot e carica quello.');
  }
  return { leggi, bcc, satispay, nexi, paypal, nomeBcc };
})();
