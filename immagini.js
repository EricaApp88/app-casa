// Lettura di screenshot, foto di scontrini e testi di notifica. Tutto sul dispositivo: nessuna immagine viene inviata altrove.
const Immagini = (() => {
  const MESI = 'gen feb mar apr mag giu lug ago set ott nov dic'.split(' '), p2 = n => String(n).padStart(2, '0');
  const num = s => { s = String(s).replace(/\s/g, ''); return parseFloat(/,\d{1,2}$/.test(s) ? s.replace(/\./g, '').replace(',', '.') : /\.\d{1,2}$/.test(s) ? s.replace(/,/g, '') : s.replace(/[.,]/g, '')); };
  const meno = (d, n) => { const x = new Date(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) - n); return x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate()); };
  // trova una data in una riga: 28/10/2026, 28-10-26, 9 dic, 9 dicembre 2026, oggi, ieri
  function data(s, oggi) {
    let m = s.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d|\d\d)\b/); if (m && +m[2] >= 1 && +m[2] <= 12 && +m[1] >= 1 && +m[1] <= 31) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + p2(m[2]) + '-' + p2(m[1]);
    m = s.match(/\b(\d{1,2}) (gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)[a-z]*\.?(?: (20\d\d))?\b/i);
    if (m && +m[1] <= 31) { const k = p2(MESI.indexOf(m[2].toLowerCase()) + 1) + '-' + p2(m[1]), y = +(m[3] || oggi.slice(0, 4)); return (!m[3] && y + '-' + k > oggi ? y - 1 : y) + '-' + k; }
    if (/^\W*oggi\b/i.test(s)) return oggi; if (/^\W*ieri\b/i.test(s)) return meno(oggi, 1); return null;
  }
  // ---------- testo dalle immagini ----------
  let motore = null;
  async function avvia(avviso) {
    if (motore) return motore; if (location.protocol === 'file:') throw new Error('Foto e screenshot si leggono solo dall\'app online, non con il doppio clic sul computer.');
    avviso('Preparo la lettura: la prima volta scarica circa 6 MB…');
    if (!globalThis.Tesseract) await new Promise((ok, ko) => { const s = document.createElement('script'); s.src = 'tesseract.min.js'; s.onload = ok; s.onerror = () => ko(new Error('Manca il file tesseract.min.js')); document.head.append(s); });
    const b = new URL('./', location.href).href.replace(/[?#].*$/, '');
    motore = await Tesseract.createWorker('ita', 1, { workerPath: b + 'tesseract.worker.min.js', corePath: b + 'tesseract-core.wasm.js', langPath: b.replace(/\/$/, ''), workerBlobURL: false }); return motore;
  }
  async function prepara(file) {
    const im = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 2400 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.filter = 'grayscale(1)'; x.drawImage(im, 0, 0, c.width, c.height); return c;
  }
  async function righe(file, avviso) { const w = await avvia(avviso); avviso('Leggo l\'immagine…'); const r = await w.recognize(await prepara(file), { rotateAuto: true }); return r.data.lines.map(l => l.text.replace(/\s+/g, ' ').trim()).filter(Boolean); }

  const IMP = /([+−–-])?\s?(?:€\s?)?(\d{1,3}(?:\.\d{3})*,\d\d|\d+,\d\d)\s?(€|EUR)?/;
  // ---------- che cosa c'è nell'immagine ----------
  function capisci(t, oggi) {
    const tutto = t.join('\n');
    if (/Venduto da|Ordine #|I miei ordini/i.test(tutto) && /Quantit|Condizione|Venduto da/i.test(tutto)) return { tipo: 'amazon', articoli: amazonFoto(t) };
    if (/PAGAMENTO P\.?O|PRE-ADDEBITO|Da contabilizzare|Bonifici e trasferimenti|Movimento in uscita|Cerca in questa lista/i.test(tutto)) { const r = inbank(t, oggi); if (r.length) return { tipo: 'lista', src: 'bcc', righe: r }; }
    if (/\bTOTALE\b|documento commerciale|scontrino|RESTO\b|P\.? ?IVA|IMPORTO PAGATO|PAGAMENTO ELETTRONICO/i.test(tutto)) return { tipo: 'scontrino', ...scontrino(t, oggi) };
    const r = lista(t, oggi), src = /satispay/i.test(tutto) ? 'satispay' : /paypal/i.test(tutto) ? 'paypal' : /edenred|buoni pasto/i.test(tutto) ? 'edenred' : /nexi/i.test(tutto) ? 'nexi' : '';
    if (r.length > 1) return { tipo: 'lista', src, righe: r }; if (r.length === 1) return { tipo: 'scontrino', n: r[0].nome, v: Math.abs(r[0].imp), d: r[0].d };
    return { tipo: 'scontrino', ...scontrino(t, oggi) };
  }
  // elenco movimenti dell'app Inbank: data, tipo e importo, due righe di descrizione
  function inbank(t, oggi) {
    const out = []; let d = null, c = null;
    for (const l of t) {
      const k = l.match(/^(\d\d\/\d\d\/20\d\d)\b(?! ?-)/); if (k) { d = data(k[1], oggi); c = null; continue; }
      const m = d && !c && l.match(/^(.*?)\s*([+−–-])\s?([\d.]+,\d\d)\s?(?:€|E|e)?\b.*$/); if (m) { c = { d, imp: num(m[3]) * (m[2] === '+' ? 1 : -1), tipo: m[1], desc: '' }; out.push(c); continue; }
      if (c && c.n !== 2 && !/^.{0,3}[<©@]/.test(l)) { c.desc += (c.desc ? ' ' : '') + l.replace(/P\.O\.\S{1,2}\.?(?= )/, 'P.O.S.').replace(/\s*\.{2,}\W*$/, ''); c.n = (c.n || 0) + 1; }
    }
    // la data di un movimento tagliato in fondo non basta: servono importo e descrizione
    return out.filter(r => r.desc).map(({ n, ...r }) => ({ ...r, dAcq: (x => x && x[3] + '-' + x[2] + '-' + x[1])(r.desc.match(/DATA-ORA (\d\d)-(\d\d)-(20\d\d)/)) || undefined }));
  }
  // elenco qualsiasi: ogni importo prende il nome dalla sua riga o da quella prima, e la data più vicina
  function lista(t, oggi) {
    const out = []; let d = null, prec = '';
    t.forEach((l, i) => {
      const g = data(l, oggi), m = l.match(IMP), suo = m && (m[3] || m[1] || /€/.test(l));
      if (suo && !/saldo|disponibil|totale|plafond|speso/i.test(l)) {
        const nome = l.slice(0, m.index).replace(/[^\p{L}\d&'.* -]/gu, '').trim(), x = { nome: nome.length > 2 ? nome : prec, imp: num(m[2]) * (m[1] === '+' ? 1 : -1), d: g || d };
        if (!g) { const dopo = data(t[i + 1] || '', oggi); if (dopo && !IMP.test(t[i + 1])) x.d = dopo; } if (x.nome) out.push(x);
      }
      if (g && !suo) d = g; if (!suo && /\p{L}{3}/u.test(l) && !g) prec = l;
    });
    return out.map(x => ({ ...x, d: x.d || oggi, desc: '' }));
  }
  function scontrino(t, oggi) {
    let v = 0, n = '', d = null; const imp = l => [...l.matchAll(/(\d{1,3}(?:\.\d{3})+|\d+) ?(?:, ?(\d\d)\d?|\. ?(\d\d))(?!\d)/g)].map(m => num(m[1].replace(/\./g, '') + ',' + (m[2] || m[3]))), no = /SUB|IVA|SCONT|RESTO|PUNTI|PEZZI|ARTICOLI/i;
    for (const re of [/TOTALE (COMPLESSIVO|EURO|DA PAGARE|DOVUTO|€)/i, /\b(TOTALE|TOT\.?|TOTAL)\b/i, /IMPORTO (PAGATO|DA PAGARE)|IMPORTO\b|PAGAMENTO|BANCOMAT|CARTA/i]) { if (v) break; t.forEach((l, i) => { if (v || !re.test(l) || /SUB ?-?TOT/i.test(l) || /\bDI CUI|TOTALE IVA/i.test(l)) return; const a = imp(l), c = l.match(/(\d+) (\d\d)$/), b = a.length ? a : c ? [num(c[1] + ',' + c[2])] : /^\W*\d/.test(t[i + 1] || '') ? imp(t[i + 1]) : []; if (b.length) v = b[b.length - 1]; }); }
    if (!v && !t.some(l => /\bTOTALE\b/i.test(l) && !/SUB/i.test(l))) v = Math.max(0, ...t.filter(l => !no.test(l)).flatMap(imp));
    for (const l of t) { const g = data(l.replace(/\b(\d\d)(\d\d)(20\d\d)\b/, '$1/$2/$3'), oggi); if (g && g <= oggi) { d = g; break; } }
    for (const l of t.slice(0, 8)) { const k = l.replace(/[^\p{L}\d&'. ]/gu, '').trim(); if ((k.match(/\p{L}/gu) || []).length >= 4 && !/^(VIA|VIALE|PIAZZA|P\.? ?IVA|C\.? ?F|TEL|DOCUMENTO|SCONTRINO|RICEVUTA|FATTURA|BENVENUT|COPIA|DATA)\b/i.test(k) && !data(k, oggi)) { n = k; break; } }
    return { n: n.slice(0, 40), v, d: d || oggi };
  }
  function amazonFoto(t) {
    const out = []; t.forEach((l, i) => { if (!/Venduto da/i.test(l)) return; const pulisci = s => s.replace(/^[^\p{L}]+/u, '').replace(/^\S{1,2}\s+(?=\p{Lu})/u, '').replace(/\s*\.{2,}$/, '').trim(), su = []; for (let k = i - 1; k >= 0 && k >= i - 3; k--) { const x = pulisci(t[k]); if (/\d€|Quantit|Condizione|Ordine|arrivo|, ?[A-Z]{2}$/.test(t[k])) break; if (x.length > 9) { su.unshift(x); break; } } if (su.length) out.push(su.join(' ')); }); return out;
  }

  // ---------- notifiche ----------
  // Ogni notifica nel file di MacroDroid: @@data@@app@@titolo@@testo
  const APP = [[/inbank|bcc|banca/i, 'bcc'], [/nexi/i, 'nexi'], [/satispay/i, 'satispay'], [/edenred|ticket restaurant/i, 'edenred'], [/paypal/i, 'paypal']];
  const impronta = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + s.length; };
  function quando(s, oggi) {
    let m = s.match(/^\s*(\d{10})(\d{3})?\s*$/); if (m) { const x = new Date(+m[1] * 1000); return { d: x.getFullYear() + '-' + p2(x.getMonth() + 1) + '-' + p2(x.getDate()), h: p2(x.getHours()) + ':' + p2(x.getMinutes()) }; }
    const h = (s.match(/\b(\d{1,2})[:.](\d\d)(?::\d\d)?\s*$/) || []); m = s.match(/^\s*(20\d\d)\D(\d{1,2})\D(\d{1,2})/);
    return { d: m ? m[1] + '-' + p2(m[2]) + '-' + p2(m[3]) : data(s, oggi), h: h[1] ? p2(h[1]) + ':' + h[2] : '' };
  }
  function leggiNotifiche(testo, oggi) {
    return testo.replace(/\r/g, '').split(/(?:^|\n)\s*@@/).slice(1).map(r => {
      const [q, app = '', tit = '', ...x] = r.split('@@'), txt = x.join(' ').replace(/\s+/g, ' ').trim(), w = quando(q, oggi), src = (APP.find(a => a[0].test(app)) || APP.find(a => a[0].test(tit)) || [])[1] || '';
      return { h: impronta(r.trim()), src, app: app.trim(), ora: w.h, testo: (tit.trim() + (tit.trim() && txt ? ' – ' : '') + txt).trim(), ...capisciNotifica(src, tit.trim(), txt, w.d || oggi, oggi) };
    });
  }
  function capisciNotifica(src, tit, txt, d, oggi) {
    const s = (tit + '. ' + txt).replace(/\s+/g, ' '), no = { tipo: 'ignora', d };
    if (/rifiutat|negat[oa]|non autorizzat|non (è )?andat|non riuscit|annullat[oa] dall|codice (di sicurezza|otp|temporaneo)|\botp\b|password|è il tuo codice|autorizza (il|l'|la|questo)|conferma (il pagamento|l'operazione|l'acquisto)/i.test(s)) return no;
    const cifre = [...s.matchAll(/([+−-])?\s?(?:(?:€|EUR|euro)\s?([+−-])?\s?(\d{1,3}(?:[.,]\d{3})*(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)|(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s?(?:€|EUR\b|euro\b))/gi)].map(m => ({ v: num(m[3] || m[4]), seg: m[1] || m[2] || '', i: m.index, f: m.index + m[0].length })).filter(m => !/(saldo|disponibil\S*|residu\S*|plafond|limite|credito)[^.]{0,25}$/i.test(s.slice(0, m.i)));
    if (!cifre.length) return /\d/.test(s) && /pagament|addebit|accredit|acquist|bonific|ricevut/i.test(s) ? { tipo: 'boh', d } : no;
    if (src === 'satispay' && /ricaric|dalla (tua )?banca/i.test(s)) return no;
    if (/promo|sconto|offert|cashback fino|vinci|scopri|fino a/i.test(s) && !/pagat|addebit|accredit|pagamento di|ricevut|acquisto/i.test(s)) return no;
    const c = cifre[0], en = c.seg === '+' || (c.seg === '' && /ricevut|accredit|in entrata|in arrivo|rimbors|storno|ti ha (inviato|mandato|pagato)|stipendio|emolument|caricat[oi] .{0,20}buoni|nuovi buoni/i.test(s) && !/hai (pagato|inviato)|addebit/i.test(s)), fine = '(?=\\s+(?:il|in data|alle|alle ore|con|per|del|dell|di|€|EUR|euro|carta|effettuat\\S*|eseguit\\S*|è|sul|sulla|dal|da|tramite|data|ore|autorizzat\\S*)\\b|\\s*[.,;!(–]\\s|\\s*[.,;!]?$|\\s+-\\s|\\s+\\d{1,2}[/:.]\\d\\d)';
    const prova = (...pre) => { for (const p of pre) { const m = s.match(new RegExp('(?:^|[\\s.,:])(?:' + p + ')\\s*:?\\s+([\\p{Lu}\\d*][^\\n]*?)' + fine, 'u')); if (m) { const k = m[1].replace(/^(?:il|la|lo|l')\s+/i, '').trim(); if (k.length > 2 && !/^(\d|€|EUR)/.test(k) && !/^(carta|conto|inbank|nexi|satispay|paypal|edenred)\b/i.test(k)) return k; } } return ''; };
    let n = en ? prova('[Dd]a parte di', '[Oo]rdinante', '[Dd]a', '[Dd]al') || ((s.match(/([\p{Lu}][\p{L}' ]+?) ti ha (?:inviato|mandato|pagato)/u) || [])[1] || '') : prova('[Pp]resso', '[Ee]sercente', '[Nn]egozio', '[Cc]/o', '[Aa] favore di', '[Bb]eneficiario', 'PRESSO', '[Aa]l?', '[Dd]a', '[Ss]u');
    if (!n && tit && !/inbank|nexi|satispay|paypal|edenred|pagament|movimento|notifica|avviso|addebito|accredito|acquisto|operazione|transazione|€|EUR/i.test(tit)) n = tit;
    const g = data(txt, oggi); return { tipo: 'ok', d: g && g <= oggi && g >= meno(d, 10) ? g : d, imp: en ? c.v : -c.v, n };
  }
  return { righe, capisci, leggiNotifiche, data, scontrino, inbank, lista };
})();
