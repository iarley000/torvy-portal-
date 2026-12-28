// Lê fatura de cartão e extrato em Excel (.xlsx) ou CSV, no próprio aparelho, sem bibliotecas.
// lerPlanilha(bytes) e lerCsv(texto) devolvem tabelas (linhas de células); lerTabela(linhas) devolve
// { tipo: "fatura" | "extrato", linhas: [{ d, desc, v, p, quem, fid }], venc, fecha, total, banco }.
// Na fatura, v > 0 é compra e v < 0 é estorno; no extrato, v > 0 entrou e v < 0 saiu. p = [parcela, total].

const LIMITE = 40e6; // tamanho máximo de cada parte aberta: protege contra arquivo malicioso

// ---------- ZIP + inflate (funciona em iPhone antigo, sem DecompressionStream) ----------
const BASE_C = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const EXTRA_C = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const BASE_D = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const EXTRA_D = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const ORDEM = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
function huffman(tams) {
  const cont = new Uint16Array(16), ini = new Uint16Array(16), simb = new Uint16Array(tams.length);
  for (const t of tams) cont[t]++;
  cont[0] = 0;
  for (let i = 1; i < 16; i++) ini[i] = ini[i - 1] + cont[i - 1];
  tams.forEach((t, s) => { if (t) simb[ini[t]++] = s; });
  return { cont, simb };
}
export function inflate(dados, tamanho) {
  let pos = 0, buf = 0, nb = 0, n = 0, out = new Uint8Array(Math.min(Math.max(tamanho || 0, 1024), LIMITE));
  const cresce = (falta) => {
    if (n + falta <= out.length) return;
    if (n + falta > LIMITE) throw new Error("arquivo grande demais");
    const maior = new Uint8Array(Math.min(LIMITE, Math.max(out.length * 2, n + falta))); maior.set(out); out = maior;
  };
  const bits = (q) => {
    while (nb < q) { if (pos >= dados.length) throw new Error("arquivo incompleto"); buf |= dados[pos++] << nb; nb += 8; }
    const v = buf & ((1 << q) - 1); buf >>>= q; nb -= q; return v;
  };
  const le = (h) => {
    let cod = 0, prim = 0, ind = 0;
    for (let t = 1; t < 16; t++) { cod |= bits(1); const c = h.cont[t]; if (cod - c < prim) return h.simb[ind + (cod - prim)]; ind += c; prim = (prim + c) << 1; cod <<= 1; }
    throw new Error("arquivo com defeito");
  };
  let fim = 0;
  while (!fim) {
    fim = bits(1); const tipo = bits(2);
    if (tipo === 0) {
      buf = 0; nb = 0; const t = dados[pos] | (dados[pos + 1] << 8); pos += 4;
      if (pos + t > dados.length) throw new Error("arquivo incompleto");
      cresce(t); out.set(dados.subarray(pos, pos + t), n); n += t; pos += t; continue;
    }
    if (tipo === 3) throw new Error("arquivo com defeito");
    let hl, hd;
    if (tipo === 1) {
      const t = []; for (let i = 0; i < 288; i++) t.push(i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8);
      hl = huffman(t); hd = huffman(Array(30).fill(5));
    } else {
      const nl = bits(5) + 257, nd = bits(5) + 1, nc = bits(4) + 4, tc = Array(19).fill(0), t = [];
      for (let i = 0; i < nc; i++) tc[ORDEM[i]] = bits(3);
      const hc = huffman(tc);
      while (t.length < nl + nd) {
        const s = le(hc);
        if (s < 16) t.push(s);
        else { const v = s === 16 ? t[t.length - 1] || 0 : 0; let r = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); while (r--) t.push(v); }
      }
      hl = huffman(t.slice(0, nl)); hd = huffman(t.slice(nl, nl + nd));
    }
    for (;;) {
      const s = le(hl);
      if (s === 256) break;
      if (s < 256) { cresce(1); out[n++] = s; continue; }
      const c = BASE_C[s - 257] + bits(EXTRA_C[s - 257]), sd = le(hd), dist = BASE_D[sd] + bits(EXTRA_D[sd]);
      if (!(dist <= n)) throw new Error("arquivo com defeito");
      cresce(c); for (let i = 0; i < c; i++) { out[n] = out[n - dist]; n++; }
    }
  }
  return out.subarray(0, n);
}
function abrirZip(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), arq = {};
  let f = b.length - 22; while (f >= 0 && v.getUint32(f, true) !== 0x06054b50) f--;
  if (f < 0) throw new Error("não é um arquivo .xlsx");
  let p = v.getUint32(f + 16, true);
  for (let i = v.getUint16(f + 10, true); i > 0 && v.getUint32(p, true) === 0x02014b50; i--) {
    const met = v.getUint16(p + 10, true), comp = v.getUint32(p + 20, true), cheio = v.getUint32(p + 24, true), tn = v.getUint16(p + 28, true), loc = v.getUint32(p + 42, true);
    const nome = new TextDecoder().decode(b.subarray(p + 46, p + 46 + tn)).replace(/^\//, "");
    arq[nome] = () => {
      const ini = loc + 30 + v.getUint16(loc + 26, true) + v.getUint16(loc + 28, true), d = b.subarray(ini, ini + comp);
      return new TextDecoder().decode(met === 0 ? d : inflate(d, cheio));
    };
    p += 46 + tn + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return arq;
}

// ---------- Excel ----------
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const limpo = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (t, e) => (e[0] === "#" ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENT[e] ?? t));
const atrib = (t, a) => limpo((t.match(new RegExp(`(?:^|\\s)${a}="([^"]*)"`)) || [])[1] || "");
const textoDe = (x) => [...x.replace(/<(?:\w+:)?rPh\b[\s\S]*?<\/(?:\w+:)?rPh>/g, "").matchAll(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g)].map((m) => limpo(m[1])).join("");
const iso = (a, m, d) => `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const coluna = (ref) => { let n = 0; for (const c of ref.replace(/\d+$/, "")) n = n * 26 + c.charCodeAt(0) - 64; return n - 1; };
export function lerPlanilha(bytes) {
  const z = abrirZip(bytes), ler = (n) => (z[n] ? z[n]() : "");
  const livro = ler("xl/workbook.xml"); if (!livro) throw new Error("não é um arquivo .xlsx");
  const textos = [...ler("xl/sharedStrings.xml").matchAll(/<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g)].map((m) => textoDe(m[1]));
  const est = ler("xl/styles.xml"), fmt = {};
  for (const m of est.matchAll(/<(?:\w+:)?numFmt\s([^>]*)>/g)) fmt[atrib(m[1], "numFmtId")] = atrib(m[1], "formatCode");
  const ehData = [...((est.match(/<(?:\w+:)?cellXfs[\s\S]*?<\/(?:\w+:)?cellXfs>/) || [""])[0]).matchAll(/<(?:\w+:)?xf\s([^>]*)>/g)].map((m) => {
    const id = +atrib(m[1], "numFmtId");
    return (id >= 14 && id <= 17) || id === 22 || (!!fmt[id] && /[dy]/i.test(fmt[id].replace(/"[^"]*"|\[[^\]]*\]|\\./g, "")));
  });
  const base = /date1904="(1|true)"/.test(livro) ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  const rels = {}; for (const m of ler("xl/_rels/workbook.xml.rels").matchAll(/<(?:\w+:)?Relationship\s([^>]*)>/g)) rels[atrib(m[1], "Id")] = atrib(m[1], "Target");
  const abas = [];
  for (const m of livro.matchAll(/<(?:\w+:)?sheet\s([^>]*)>/g)) {
    const alvo = rels[atrib(m[1], "r:id")] || "", xml = ler(alvo.startsWith("/") ? alvo.slice(1) : "xl/" + alvo), linhas = [];
    for (const r of xml.matchAll(/<(?:\w+:)?row\b[^>]*>([\s\S]*?)<\/(?:\w+:)?row>/g)) {
      const l = [];
      for (const c of r[1].matchAll(/<(?:\w+:)?c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g)) {
        const i = coluna(atrib(c[1], "r") || "A1"), t = atrib(c[1], "t"), x = c[2] || "", bruto = limpo((x.match(/<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/) || [])[1] || "");
        if (i > 200) continue;
        let val = t === "s" ? textos[+bruto] ?? "" : t === "inlineStr" ? textoDe(x) : t === "str" || t === "e" ? bruto : t === "d" ? bruto.slice(0, 10) : bruto === "" ? "" : +bruto;
        if (typeof val === "number" && ehData[+atrib(c[1], "s")] && val > 20000 && val < 80000) { const d = new Date(base + Math.floor(val) * 864e5); val = iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); }
        l[i] = typeof val === "string" ? val.trim() : val;
      }
      linhas.push(Array.from(l, (x) => x ?? ""));
    }
    abas.push({ nome: atrib(m[1], "name"), linhas });
  }
  return abas;
}

// ---------- CSV ----------
export function lerCsv(txt) {
  const t = String(txt).replace(/^\uFEFF/, ""), amostra = t.slice(0, 4000), conta = (s) => amostra.split(s).length;
  const sep = conta(";") > 3 && conta(";") * 1.2 >= conta(",") ? ";" : conta("\t") > conta(",") ? "\t" : conta(",") > 1 ? "," : ";";
  const linhas = []; let l = [], c = "", asp = false;
  for (let i = 0; i < t.length; i++) {
    const x = t[i];
    if (asp) { if (x === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else asp = false; } else c += x; }
    else if (x === '"' && !c.trim()) { asp = true; c = ""; }
    else if (x === sep) { l.push(c.trim()); c = ""; }
    else if (x === "\n") { l.push(c.trim()); linhas.push(l); l = []; c = ""; }
    else if (x !== "\r") c += x;
  }
  if (c || l.length) { l.push(c.trim()); linhas.push(l); }
  return linhas;
}

// ---------- tabela -> lançamentos ----------
const semAcento = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
export function valor(x) {
  if (typeof x === "number") return Number.isFinite(x) ? Math.round(x * 100) / 100 : NaN;
  let s = String(x ?? "").replace(/[\s\u00a0]/g, "").replace(/R\$/i, "").replace(/[−–]/g, "-");
  const neg = /^-|-$|^\(.*\)$|D$/i.test(s); s = s.replace(/[-()+]|[DC]$/gi, "");
  if (!/^\d[\d.,]*$/.test(s)) return NaN;
  const dec = Math.max(s.lastIndexOf(","), s.lastIndexOf(".")), temDec = dec >= 0 && s.length - dec - 1 <= 2;
  const n = temDec ? +(s.slice(0, dec).replace(/[.,]/g, "") + "." + s.slice(dec + 1)) : +s.replace(/[.,]/g, "");
  return neg ? -n : n;
}
export function data(x) {
  const s = String(x ?? "").trim(); let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/), r = null;
  if (m) r = [+m[1], +m[2], +m[3]];
  else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/))) r = [m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]];
  return r && r[1] >= 1 && r[1] <= 12 && r[2] >= 1 && r[2] <= 31 ? iso(...r) : "";
}
const COL = {
  d: /^(data( (da|do|de) (compra|lancamento|transacao|movimentacao|movimento))?|date|dt\.?)$/,
  desc: /^(lancamentos?|descricao|historico|estabelecimento|title|detalhes?|memo|transacao|nome do estabelecimento|description)$/,
  v: /^(valor( \(?(r\$|em r\$|em reais|brl)\)?)?|amount|quantia|valor da (transacao|compra|parcela))$/,
  parc: /^(parcelamento|parcelas?|tipo de compra)$/, quem: /^(titularidade|titular)$/, fim: /^(numero final|final( do cartao)?|cartao final|final cartao|cartao)$/, fid: /^(identificador|id( da transacao)?)$/,
};
const PAG_FATURA = /^(pagamento|pagto|pgto)\b.*\b(efetuado|recebido|fatura|on ?line|debito automatico)|^pagamento$/;
export const parcelaDe = (t) => {
  const m = String(t ?? "").match(/parc(?:ela)?\.?\s*(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})\b/i) || String(t ?? "").match(/(?:^|[^\d/])?(\d{2})\/(\d{2})$/) || String(t ?? "").match(/^(\d{1,2})\s*(?:\/|de)\s*(\d{1,2})$/);
  const a = m ? +m[1] : 0, b = m ? +m[2] : 0;
  return a >= 1 && b >= 2 && a <= b && b <= 72 ? [a, b] : null;
};
export function lerTabela(linhas) {
  const n = linhas.map((l) => l.map(semAcento)); let cab = -1, col = {};
  for (let i = 0; i < n.length && cab < 0; i++) {
    const c = {}; n[i].forEach((t, j) => { for (const k in COL) if (c[k] === undefined && COL[k].test(t)) { c[k] = j; break; } });
    if (c.d !== undefined && c.v !== undefined && c.desc !== undefined) { cab = i; col = c; }
  }
  const out = [], fora = [];
  linhas.forEach((l, i) => {
    if (i === cab) return;
    let d, desc, v, p = null, quem = "", fid = "", fim = "";
    if (cab >= 0) {
      if (i < cab) { fora.push(n[i].join(" ")); return; }
      d = data(l[col.d]); v = valor(l[col.v]); desc = String(l[col.desc] ?? ""); quem = col.quem === undefined ? "" : String(l[col.quem] ?? ""); fid = col.fid === undefined ? "" : String(l[col.fid] ?? ""); fim = col.fim === undefined ? "" : (String(l[col.fim] ?? "").match(/(\d{4})\s*$/) || [])[1] || "";
      if (col.parc !== undefined) p = parcelaDe(l[col.parc]);
    } else {
      // sem cabeçalho: primeira célula com data, última com valor, texto no meio
      const a = l.findIndex((x) => data(x)); if (a >= 0) { d = data(l[a]); let b = l.length - 1; while (b > a && !Number.isFinite(valor(l[b]))) b--; if (b > a + 1) { v = valor(l[b]); desc = l.slice(a + 1, b).filter((x) => x !== "").join(" "); } }
    }
    if (!d || !Number.isFinite(v) || !v || !String(desc).trim()) { fora.push(n[i].join(" ")); return; }
    out.push({ d, desc: String(desc).replace(/\s+/g, " ").trim(), v, p: p || null, quem: /^adicional/i.test(quem) ? "Adicional" : /^titular/i.test(quem) ? "Titular" : "", fid, ...(fim ? { fim } : {}) });
  });
  const resto = fora.join("\n"), titulo = cab >= 0 ? n[cab].join(" ") : "";
  // vencimento e total: rótulo numa célula, dado na de baixo ou na do lado
  const perto = (re, le) => {
    for (let i = 0; i < (cab < 0 ? Math.min(n.length, 40) : cab); i++) for (let j = 0; j < n[i].length; j++) {
      if (!re.test(n[i][j])) continue;
      for (const x of [linhas[i + 1]?.[j], linhas[i][j + 1], linhas[i][j + 2], String(linhas[i][j]).replace(/^[^\d]*/, "")]) { const r = le(x); if (r) return r; }
    }
    return null;
  };
  const venc = perto(/^(data d[eo] )?vencimento/, data), total = perto(/^(valor( \(parcial\)| total)?|total( d[ae]sta fatura| da fatura)?)$/, (x) => { const v = valor(x); return Number.isFinite(v) && v > 0 ? v : null; });
  const fe = resto.match(/fechamento[^\d]{0,20}(\d{2}\/\d{2}\/\d{4})/), pos = out.filter((x) => x.v > 0).length;
  const pago = out.some((x) => x.v < 0 && PAG_FATURA.test(semAcento(x.desc)));
  // quase tudo positivo e sem Pix, salário ou transferência: é lista de compras, não extrato da conta (na prévia dá para trocar)
  const conta = out.some((x) => /\bpix\b|transfer|\bted\b|\bdoc\b|salario|rendimento|deposito/.test(semAcento(x.desc)));
  const fatura = /\bfatura\b/.test(resto) || col.parc !== undefined || /\btitle\b.*\bamount\b/.test(titulo) || (pago && pos > out.length / 2) || (out.length > 3 && pos >= out.length * 0.8 && !conta);
  const fc = finalCartao(resto, out);
  return arruma({ tipo: fatura ? "fatura" : "extrato", linhas: out, venc, fecha: fe ? data(fe[1]) : null, total, ...fc, banco: /\bitau\b/.test(resto) ? "Itaú" : /\bnubank\b/.test(resto) || /^date title amount/.test(titulo) ? "Nubank" : "" });
}

// Final do cartão (só os 4 últimos dígitos) e bandeira: "MASTERCARD final 1234", "**** 1234", "Cartão *1234"
export function finalCartao(texto, linhas = []) {
  const t = String(texto || ""), m = t.match(/(?:\bfinal(?: do cartao)?|\*{1,4}|x{4}|•{2,})\s*(\d{4})(?!\d)/i), c = {};
  if (!m) for (const x of linhas) if (x.fim) c[x.fim] = (c[x.fim] || 0) + (x.quem === "Adicional" ? 1 : 3);
  const fim = m ? m[1] : Object.entries(c).sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  const b = t.match(/\b(mastercard|master card|visa|elo|american express|amex|hipercard|diners)\b/i);
  const band = b ? { mastercard: "Mastercard", "master card": "Mastercard", visa: "Visa", elo: "Elo", "american express": "American Express", amex: "American Express", hipercard: "Hipercard", diners: "Diners Club" }[b[1].toLowerCase()] : "";
  return { ...(fim ? { fim } : {}), ...(band ? { band } : {}) };
}

// Fatura: tira o pagamento da fatura anterior, desconta o estorno na própria compra e acha a parcela no nome
export const nomeBase = (t) => String(t).replace(/\s*(?:\bparc(?:ela)?\.?\s*)?\d{1,2}\s*(?:\/|de)\s*\d{1,2}$/i, "").trim() || String(t);
export function arruma(r) {
  if (r.tipo !== "fatura") return r;
  const L = r.linhas.filter((x) => !(x.v < 0 && PAG_FATURA.test(semAcento(x.desc)))).map((x) => ({ ...x, p: x.p || parcelaDe(x.desc) }));
  r.pagamentos = (r.pagamentos || 0) + r.linhas.length - L.length;
  const chave = (x) => semAcento(nomeBase(x.desc)).replace(/[^a-z0-9]/g, "");
  r.linhas = L.filter((e) => {
    if (e.v >= 0) return true;
    const k = chave(e), c = L.find((x) => x.v > 0 && x.d === e.d && x.v + e.v > 0 && (chave(x).startsWith(k) || k.startsWith(chave(x))));
    if (!c) return true;
    c.est = Math.round(((c.est || 0) - e.v) * 100) / 100; c.v0 = c.v0 || c.v; c.v = Math.round((c.v + e.v) * 100) / 100; return false;
  });
  return r;
}

// ---------- nome da loja como a pessoa conhece ----------
const LOJAS = [[/^mercado ?livre|^ml\*/i, "Mercado Livre"], [/^mlp ?\*? ?netshoes|^netshoes/i, "Netshoes"], [/^shopee/i, "Shopee"], [/^magazine ?luiza|^magalu/i, "Magazine Luiza"], [/melimais/i, "Meli+"], [/^paramount/i, "Paramount+"],
  [/^microsoft\*?microsoft 36/i, "Microsoft 365"], [/^amazon ?prime/i, "Amazon Prime"], [/^vivo/i, "Vivo"], [/^ifood/i, "iFood"], [/^netflix/i, "Netflix"], [/^spotify/i, "Spotify"], [/^uber/i, "Uber"]];
export function nomeLoja(t) {
  const b = nomeBase(t).replace(/\s+/g, " ").trim(), l = LOJAS.find(([re]) => re.test(b));
  if (l) { const res = /^shopee/i.test(b) ? b.replace(/^shopee\s*\*?\s*/i, "") : ""; return res ? `${l[1]} · ${res}`.slice(0, 60) : l[1]; }
  const m = b.match(/^(mp|jim\.com|infpay|pag|ec|pagseguro|picpay)\s?\*\s?(.+)$/i), q = { mp: "Mercado Pago", "jim.com": "Jim.com", infpay: "InfinitePay", pag: "PagBank", pagseguro: "PagBank", picpay: "PicPay" };
  return (m && q[m[1].toLowerCase()] ? `${q[m[1].toLowerCase()]} · ${m[2]}` : b).slice(0, 60);
}
export const ASSINATURAS = /^(meli\+|paramount|microsoft 365|amazon prime|netflix|spotify|disney|hbo|max\b|globoplay|youtube|icloud|google one|deezer|apple\.com|chatgpt|openai|claude|anthropic|canva|adobe|vivo\b|claro\b|tim\b)/i;
