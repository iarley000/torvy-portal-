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
  const out = [], fora = [], tit = cab >= 0 ? n[cab].filter(Boolean) : [];
  // planilha própria ou extrato com colunas que mudam o sentido do valor: quem lê é lerPropria
  const certa = cab >= 0 && (tit.some((t) => /titularidade|numero final|final do cartao/.test(t)) || new Set(tit).size === tit.length && !tit.some((t) => /^(tipo$|tipo (de|da) (lancamento|movimento|movimentacao|transacao|operacao)|natureza|credito|debito|entradas?|saidas?|receitas?|despesas?|vencimento|situacao|status)\b|forma|como pag|meio de pag/.test(t)) && !(tit.some((t) => /categoria/.test(t)) && col.parc === undefined && col.fim === undefined));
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
  if (!fatura && out.length && out.every((x) => x.v > 0)) for (const x of out) if (!GANHO.test(semAcento(x.desc))) x.v = -x.v;
  return arruma({ certa, tipo: fatura ? "fatura" : "extrato", linhas: out, venc, fecha: fe ? data(fe[1]) : null, total, ...fc, banco: /\bitau\b/.test(resto) ? "Itaú" : /\bnubank\b/.test(resto) || /^date title amount/.test(titulo) ? "Nubank" : "" });
}

// ---------- qualquer planilha de dinheiro ----------
// Entende gastos anotados à mão, contas do mês, parcelas, meses em colunas, receitas ao lado das despesas e extratos com
// crédito e débito separados. O papel de cada coluna vem do conteúdo dela, e o título só desempata.
// Item sem data vira { conta: { dia, parc, ini, pago } }: v < 0 é conta a pagar, v > 0 é dinheiro a receber.
const MES3 = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const RE_MES = "(jan(?:eiro)?|fev(?:ereiro)?|mar(?:co)?|abr(?:il)?|mai(?:o)?|jun(?:ho)?|jul(?:ho)?|ago(?:sto)?|set(?:embro)?|out(?:ubro)?|nov(?:embro)?|dez(?:embro)?)";
const mesNum = (t) => MES3.indexOf(t.slice(0, 3)) + 1;
const mesSoma = (mk, k) => { const n = +mk.slice(0, 4) * 12 + +mk.slice(5) - 1 + k; return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`; };
const mesDist = (a, b) => (+a.slice(0, 4) - +b.slice(0, 4)) * 12 + +a.slice(5) - +b.slice(5);
const hojeIso = () => { const t = new Date(); return iso(t.getFullYear(), t.getMonth() + 1, t.getDate()); };
const RECEITA = /\b(receitas?|entradas?|ganhos?|rendas?|recebimentos?|recebidos?|proventos|a receber|creditos?)\b/;
const DESPESA = /\b(despesas?|saidas?|gastos?|contas?|dividas?|pagamentos?|a pagar|debitos?|compras?|custos?|cartao|cartoes)\b/;
const GANHO = /\b(salario|recebid[oa]s?|recebimento|recebi|deposito|rendimentos?|estorno|reembolso|freelas?|freelancer|comissao|decimo terceiro|13o salario|aposentadoria|pensao recebida|mesada|pro ?labore|cashback|resgate|pix rem|venda|vendas)\b/;
const SOMA = /^(sub ?)?tota(l|is)\b|^saldo\b|^soma\b|^sobra\b|^resultado\b|^balanco\b|^valor total\b/;
const ehTexto = (x) => typeof x === "string" && x !== "" && !data(x) && !Number.isFinite(valor(x));

// "05/12", "5 dez", "12 de janeiro de 2027": sem ano, vale o ano que deixa a data mais perto de hoje
export function dataLivre(x, hj = hojeIso(), trocada = false) {
  const s = semAcento(x);
  if (trocada) { const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/); if (m) return data(`${m[2]}/${m[1]}/${m[3]}`); }
  const dt = data(s); if (dt) return dt;
  let m = typeof x === "number" ? null : s.match(/^(\d{1,2})[/-](\d{1,2})$/), d, me, a;
  if (m) { d = +m[1]; me = +m[2]; }
  else if ((m = s.match(new RegExp(`^(\\d{1,2})(?:º)?[ /.-]*(?:de )?${RE_MES}\\.?(?:[ /.-]*(?:de )?(\\d{4}|\\d{2}))?$`)))) { d = +m[1]; me = mesNum(m[2]); a = m[3] ? (m[3].length === 2 ? 2000 : 0) + +m[3] : 0; }
  if (!m || d < 1 || d > 31 || me < 1 || me > 12) return "";
  if (!a) { const y = +hj.slice(0, 4), dist = (k) => Math.abs(Date.UTC(k, me - 1, d) - Date.parse(hj)); a = [y - 1, y, y + 1].sort((p, q) => dist(p) - dist(q))[0]; }
  return iso(a, me, d);
}
// título de coluna ou de aba que é um mês: { m, a } (a = 0 quando não diz o ano)
function mesDe(x) {
  const s = semAcento(x); let m = s.match(new RegExp(`^${RE_MES}\\.?(?:[ /.-]*(?:de )?(\\d{4}|\\d{2}))?$`));
  if (m) return { m: mesNum(m[1]), a: m[2] ? (m[2].length === 2 ? 2000 : 0) + +m[2] : 0 };
  if ((m = s.match(/^(\d{1,2})[/.-](\d{4})$/)) && +m[1] >= 1 && +m[1] <= 12) return { m: +m[1], a: +m[2] };
  if ((m = s.match(/^(\d{4})-(\d{2})(?:-01)?$/))) return { m: +m[2], a: +m[1] };
  return null;
}
const sinalDe = (t) => { const s = semAcento(t), r = RECEITA.test(s), d = DESPESA.test(s); return r === d ? 0 : r ? 1 : -1; };

// uma aba pode ter tabelas lado a lado: separa por coluna vazia ou por título repetido
function blocos(linhas) {
  const L = linhas.filter((l) => l.some((x) => x !== "" && x != null)), W = Math.max(0, ...L.map((l) => l.length)); if (!W) return [];
  const util = (a, b) => L.filter((l) => l.slice(a, b).some(ehTexto) && l.slice(a, b).some((x) => x !== "" && Number.isFinite(valor(x)) && !data(x))).length >= 2;
  const cheia = Array.from({ length: W }, (_, j) => L.some((l) => (l[j] ?? "") !== "")), seg = [];
  for (let j = 0, a = -1; j <= W; j++) { if (j < W && cheia[j]) { if (a < 0) a = j; } else if (a >= 0) { seg.push([a, j]); a = -1; } }
  if (seg.length > 1 && seg.every(([a, b]) => util(a, b))) return seg.map(([a, b]) => L.map((l) => l.slice(a, b)));
  for (const l of L) {
    const n = l.map((x) => (ehTexto(x) ? semAcento(x) : "")), k = n.findIndex((t, j) => t && n.indexOf(t) < j); if (k < 1) continue;
    const a = n.indexOf(n[k]); if (n.filter(Boolean).length >= 4 && util(a, k) && util(k, W)) return [L.map((x) => x.slice(0, k)), L.map((x) => x.slice(k))];
  }
  return [L];
}
const TITULO = /^(data|date|dia|dt|quando|valor|amount|preco|quanto|quantia|custo|total|descricao|descriminacao|discriminacao|historico|lancamentos?|estabelecimento|title|memo|detalhes?|item|itens|nome|conta|contas|despesas?|gastos?|receitas?|compra|loja|fornecedor|divida|categoria|tipo|vencimento|vence|situacao|status|parcelas?|parcela atual|credito|debito|entradas?|saidas?|saldo|forma|pagamento|referencia|referente|motivo|observac|release_date|transaction|o que|como pag|mes)/;
const SALDO = /saldo|balance/, LIXO = /^(n|no|num|numero|nº|#)$|docto|documento|\bid\b|_id\b|identificador|agencia|us\$|\busd\b|dolar|cotacao|\bqtd|quantidade|diferenca|variacao|percent|%|\bcep\b|telefone|cpf|cnpj/;

function lerBloco(L, ctx) {
  const { hj, aba } = ctx, mkH = hj.slice(0, 7), out = [];
  const anoAba = +((aba + " " + L.slice(0, 4).flat().join(" ")).match(/\b(20\d{2})\b/) || [])[1] || 0, mAba = mesDe(aba.replace(/\s*\(.*$/, "")) || L.slice(0, 4).filter((l) => l.filter((x) => x !== "" && x != null).length === 1).map((l) => (semAcento(l.find((x) => x !== "")).match(new RegExp(`\\b${RE_MES}\\b(?:[ /.-]*(?:de )?(?:\\d{4}|\\d{2}))?$`)) || [])[0]).filter(Boolean).map(mesDe)[0];
  const mesCtx = mAba ? `${mAba.a || anoAba || (Math.abs(mAba.m - +mkH.slice(5)) <= 6 ? +mkH.slice(0, 4) : +mkH.slice(0, 4) + (mAba.m < +mkH.slice(5) ? 1 : -1))}-${String(mAba.m).padStart(2, "0")}` : "";
  const cabs = []; L.forEach((l, i) => {
    const c = l.filter((x) => x !== "" && x != null), t = c.filter((x) => ehTexto(x) && TITULO.test(semAcento(x))).length, ms = c.filter(mesDe).length;
    if ((ms >= 2 && c.length - ms <= 3) || (t >= 2 && c.every((x) => ehTexto(x))) || (!cabs.length && c.length >= 3 && c.every((x) => ehTexto(x)) && (L[i + 1] || []).some((x, j) => l[j] && x !== "" && x != null && Number.isFinite(valor(x))))) cabs.push(i);
  });
  const ini = cabs.length ? cabs : [-1]; let sinal = sinalDe(aba);
  ini.forEach((ic, q) => {
    const h = ic < 0 ? [] : L[ic].map((x) => (x instanceof Date ? "" : semAcento(x))), R = L.slice(ic + 1, ini[q + 1] ?? L.length), W = Math.max(h.length, ...R.map((l) => l.length), 0);
    const antes = L[ic - 1]?.filter((x) => x !== "" && x != null) || []; if (ic > 0 && antes.length === 1 && sinalDe(antes[0])) sinal = sinalDe(antes[0]);
    const soma = (l) => SOMA.test(semAcento(l.find((x) => ehTexto(x)) ?? "")), D = R.filter((l) => !soma(l) && l.filter((x) => x !== "" && x != null).length > 1);
    // tipo de cada coluna pelo que tem dentro dela
    const T = Array.from({ length: W }, (_, j) => {
      const c = D.map((l) => l[j]).filter((x) => x !== "" && x != null), n = c.length || 1, dt = c.filter((x) => dataLivre(x, hj)).length, nu = c.filter((x) => !dataLivre(x, hj) && Number.isFinite(valor(x))).length;
      const us = c.filter((x) => /^\d{1,2}[/.-](1[3-9]|2\d|3[01])[/.-]\d{2,4}$/.test(String(x))).length, br = c.filter((x) => /^(1[3-9]|2\d|3[01])[/.-]\d{1,2}[/.-]\d{2,4}$/.test(String(x))).length;
      return { n: c.length, c, k: !c.length ? "" : dt / n > 0.6 || (us && !br && us + dt >= n) ? "data" : nu / n > 0.6 ? "num" : "txt", us: us > 0 && !br, dia: c.length > 0 && c.every((x) => Number.isInteger(valor(x)) && valor(x) >= 1 && valor(x) <= 31), int: c.length > 0 && c.every((x) => Number.isInteger(valor(x)) && valor(x) >= 0 && valor(x) <= 480) };
    });
    const js = T.map((_, j) => j), acha = (f) => js.find((j) => T[j].n && f(h[j] || "", T[j], j)), col = {}, usa = new Set(), marca = (k, j) => { if (j !== undefined && !usa.has(j)) { col[k] = j; usa.add(j); } return j; };
    // meses nas linhas e gastos nas colunas: vira a tabela e lê como meses em colunas
    const jm = js.find((j) => D.length >= 2 && D.every((l) => mesDe(l[j] ?? "")));
    if (jm !== undefined && !js.some((j) => mesDe(h[j] || "")) && js.filter((j) => j !== jm && T[j].k === "num" && h[j] && !SOMA.test(h[j]) && !SALDO.test(h[j])).length >= 2) {
      const cs = js.filter((j) => j !== jm && T[j].k === "num" && h[j]); out.push(...lerBloco([["Conta", ...D.map((l) => l[jm])], ...cs.map((j) => [L[ic][j], ...D.map((l) => l[j] ?? "")])], ctx)); return;
    }
    // meses nas colunas
    const M = js.map((j) => ({ j, m: h[j] ? mesDe(L[ic][j]) : null })).filter((x) => x.m && T[x.j].k !== "txt" && T[x.j].k !== "data");
    if (M.length >= 2) {
      let ano = M[0].m.a || anoAba || +mkH.slice(0, 4), ant = 0; for (const x of M) { if (x.m.a) ano = x.m.a; else if (ant && x.m.m < ant) ano++; ant = x.m.m; x.mk = `${ano}-${String(x.m.m).padStart(2, "0")}`; }
      const jd = js.find((j) => T[j].k === "txt" && !M.some((x) => x.j === j)) ?? 0, jv = js.find((j) => /venc|\bdia\b/.test(h[j] || "") && T[j].dia);
      let s = sinal || sinalDe(h[jd] || "");
      for (const l of R) {
        const n = String(l[jd] ?? "").trim(), vs = M.map((x) => ({ mk: x.mk, v: Math.abs(valor(l[x.j])) })).filter((x) => x.v > 0);
        if (!n || SOMA.test(semAcento(n))) continue;
        if (!vs.length) { if (sinalDe(n)) s = sinalDe(n); continue; }
        const sg = GANHO.test(semAcento(n)) ? 1 : s || -1, dia = jv === undefined ? 0 : valor(l[jv]);
        for (const x of vs.filter((x) => x.mk < mkH)) out.push({ d: `${x.mk}-${String(dia || 5).padStart(2, "0")}`, desc: n, v: sg * x.v });
        // daqui para a frente, por trechos de valor igual: até o fim da planilha é conta fixa; se parar antes, é parcela
        const fim = M.at(-1).mk, tr = []; for (const x of vs.filter((x) => x.mk >= mkH)) { const t = tr.at(-1); if (t && t.v === x.v && mesDist(x.mk, t.ini) === t.n) t.n++; else tr.push({ ini: x.mk, v: x.v, n: 1 }); }
        for (const t of tr) { const vai = mesSoma(t.ini, t.n - 1) === fim && (t.n > 1 || (vs.length > 1 && vs.every((x) => x.v === t.v))); out.push({ d: "", desc: n, v: sg * t.v, conta: { dia, ini: t.ini, ...(vai ? {} : { parc: t.n }) } }); }
      }
      return;
    }
    marca("vd", acha((t, c) => c.k === "data" && /venc|vence|pagar ate/.test(t)));
    marca("d", acha((t, c, j) => c.k === "data" && j !== col.vd && /^(data|date|dia|dt|quando|release)/.test(t)) ?? acha((t, c, j) => c.k === "data" && j !== col.vd));
    marca("dia", acha((t, c) => c.k === "num" && c.dia && /\bdia\b|venc|vence/.test(t)));
    js.forEach((j) => { if (SALDO.test(h[j] || "") || LIXO.test(h[j] || "")) usa.add(j); });
    marca("pa", acha((t, c, j) => !usa.has(j) && c.k === "num" && c.int && /parcela (atual|n)|^atual$|pagas|ja pag|restante|falta/.test(t)));
    marca("pt", acha((t, c, j) => !usa.has(j) && c.k === "num" && c.int && /parcelas|^parcela$|vezes|prazo/.test(t) && !/valor/.test(t)));
    marca("p", acha((t, c, j) => !usa.has(j) && c.k !== "num" && (/^(parcelamento|parcelas?|n.? ?parcelas?)$/.test(t) || c.c.filter((x) => /^\s*\d{1,2}\s*(\/|de)\s*\d{1,2}\s*$/.test(x)).length / c.n > 0.6)));
    const S1 = /^(c|d|cr|db|credito|debito|receitas?|despesas?|entradas?|saidas?|gastos?|ganhos?|recebimento|pagamento|[+-])$/;
    marca("tipo", acha((t, c, j) => !usa.has(j) && c.k === "txt" && !/pag|forma|meio/.test(t) && c.c.filter((x) => S1.test(semAcento(x))).length / c.n >= 0.6));
    marca("pag", acha((t, c, j) => !usa.has(j) && c.k === "txt" && (/forma|meio|como pag|pagamento|paguei/.test(t) || c.c.filter((x) => /^(pix|debito|credito|dinheiro|boleto|cartao)$/.test(semAcento(x))).length / c.n >= 0.6)));
    marca("st", acha((t, c, j) => !usa.has(j) && c.k === "txt" && (/situacao|status|^pag[oa]\??$/.test(t) || c.c.filter((x) => /^(pag[oa]|pendente|em aberto|aberto|ok|sim|nao|atrasad[oa]|quitad[oa]|a pagar)$/.test(semAcento(x))).length / c.n >= 0.6)));
    marca("cartao", acha((t, c, j) => !usa.has(j) && c.k === "txt" && /^(cartao|cartoes|banco do cartao|nome do cartao)$/.test(t)));
    marca("cat", acha((t, c, j) => !usa.has(j) && c.k === "txt" && /categoria|classific|grupo|setor|^tipo/.test(t)));
    const num = js.filter((j) => T[j].k === "num" && !usa.has(j));
    const ent = num.find((j) => /credito|entrada|receita|recebid|ganho/.test(h[j] || "")), sai = num.find((j) => j !== ent && /debito|saida|despesa|gasto|pago/.test(h[j] || ""));
    if (ent !== undefined && sai !== undefined) { marca("ent", ent); marca("sai", sai); }
    else {
      const pref = [/^(valor )?(pago|realizado|real|gasto real|gasto)( r\$)?$/, /valor (da|de cada|por) parcela|parcela.*(r\$|valor)/, /^valor.*r\$|net_amount/, /^(valor|amount|quantia|preco|quanto|custo)\b/, /valor|amount|pre[cç]o|mensal|r\$/, /total|gasto|despesa|receita/];
      let j; for (const re of pref) if (j === undefined) j = num.find((k) => re.test(h[k] || ""));
      // sem título que ajude: descarta a coluna que é o saldo corrido (cada linha soma o valor da outra)
      if (j === undefined) {
        const corrido = (a, b) => { const p = D.filter((l) => Number.isFinite(valor(l[a])) && Number.isFinite(valor(l[b]))); let ok = 0; for (let i = 1; i < p.length; i++) if (Math.abs(Math.abs(valor(p[i][a]) - valor(p[i - 1][a])) - Math.abs(valor(p[i][b]))) < 0.011) ok++; return p.length > 2 && ok / (p.length - 1) > 0.7; };
        const cand = num.filter((a) => !num.some((b) => b !== a && corrido(a, b))).filter((a) => !T[a].int || num.length === 1 || num.every((k) => T[k].int)); j = cand.at(-1) ?? num.at(-1);
      }
      marca("v", j); col.feito = j !== undefined && num.length > 1 && /^(valor )?(pago|realizado|real|gasto real)\b/.test(h[j] || "") && num.some((k) => /previst|orcad|planejad|meta/.test(h[k] || ""));
    }
    if (col.v === undefined && col.ent === undefined) return;
    // lista de alunos, estoque, medidas: tem número, mas não é dinheiro
    const DIN = /valor|amount|preco|quant(o|ia)|custo|total|r\$|gasto|despesa|pag[oa]|mensal|saida|entrada|receita|debito|credito|parcela|salario|montante|\bmes\b|previst|cada/;
    if (ic >= 0 && col.v !== undefined && !DIN.test(h[col.v] || "") && col.d === undefined && col.vd === undefined && col.dia === undefined && !sinal && !js.some((j) => T[j].k === "txt" && /conta|gasto|despesa|receita|descri|discrimin|lancamento|historico|divida|compra/.test(h[j] || ""))) return;
    const txt = js.filter((j) => T[j].k === "txt" && !usa.has(j) && !/observac|^obs|cidade|nome no cartao|agencia/.test(h[j] || ""));
    let jd; for (const re of [/^(descricao|description|estabelecimento|title|discriminacao|descriminacao|o que|item|itens|memo|detalhes?)/, /^(lancamentos?|historico|transaction|nome|conta|despesas?|gastos?|receitas?|compra|loja|fornecedor|divida|referente|motivo)/]) if (jd === undefined) jd = txt.find((j) => re.test(h[j] || ""));
    jd = jd ?? txt.sort((a, b) => new Set(T[b].c).size - new Set(T[a].c).size || a - b)[0] ?? col.cat; if (jd === undefined) return;
    const extra = txt.filter((j) => j !== jd), neg = D.some((l) => col.v !== undefined && valor(l[col.v]) < 0); let s = sinal || (ic >= 0 ? sinalDe(h[jd] || "") || sinalDe(h[col.v] || "") : 0), ult = "";
    for (const l of R) {
      const c = l.filter((x) => x !== "" && x != null); if (!c.length) continue;
      if (c.length === 1) { if (ehTexto(c[0]) && sinalDe(c[0])) s = sinalDe(c[0]); continue; }
      const dt = col.d === undefined ? "" : dataLivre(l[col.d], hj, T[col.d].us), pri = semAcento(l.find((x) => ehTexto(x)) ?? ""); if (SOMA.test(pri) && (!dt || /^saldo/.test(pri))) continue;
      let desc = String(l[jd] ?? "").trim() || extra.map((j) => String(l[j] ?? "").trim()).find(Boolean) || String(l[col.cat] ?? "").trim(); if (!desc) continue;
      let v; if (col.ent !== undefined) { const a = Math.abs(valor(l[col.ent])) || 0, b = Math.abs(valor(l[col.sai])) || 0; v = a - b; } else v = valor(l[col.v]);
      if (!Number.isFinite(v) || !v) continue; v = Math.round(v * 100) / 100;
      const dica = semAcento([desc, ...extra.map((j) => l[j])].join(" ")), tp = col.tipo === undefined ? "" : semAcento(l[col.tipo]);
      if (col.ent === undefined && !neg) v = /^(c$|cr|receb|receita|entrada|ganho|\+)/.test(tp) ? v : tp ? -v : (s || (GANHO.test(dica) ? 1 : -1)) * v;
      const it = { d: dt, desc: desc.replace(/\s+/g, " "), v }, cat = col.cat === undefined || col.cat === jd ? "" : String(l[col.cat] ?? "").trim(), pg = col.pag === undefined ? "" : semAcento(l[col.pag]);
      if (cat) it.cat = cat; const fp = /pix/.test(pg) ? "pix" : /deb/.test(pg) ? "debito" : /dinheiro|especie/.test(pg) ? "dinheiro" : /cred|cartao/.test(pg) ? "credito" : ""; if (fp && v < 0) it.pag = fp; if (col.cartao !== undefined && l[col.cartao] && v < 0) { it.cartao = String(l[col.cartao]).trim(); it.pag = "credito"; }
      let p = col.p === undefined ? null : parcelaDe(l[col.p]); const st = col.st === undefined ? "" : semAcento(l[col.st]), pago = /^(pag[oa]|ok|sim|quitad[oa]|x)$/.test(st);
      const vd = col.vd === undefined ? "" : dataLivre(l[col.vd], hj, T[col.vd].us), dia = col.dia === undefined ? 0 : valor(l[col.dia]) || 0;
      if (col.pt !== undefined) { const t = valor(l[col.pt]), a = col.pa === undefined ? 0 : valor(l[col.pa]) || 0, ha = h[col.pa] || ""; if (t >= 2 && t <= 480) p = [Math.min(t, Math.max(1, /restante|falta/.test(ha) ? t - a + 1 : /paga|ja pag/.test(ha) ? a + 1 : a || 1)), t]; }
      if (dt && !dia && !vd) { if (dt > hj) { it.conta = { dia: +dt.slice(8), ini: dt.slice(0, 7), parc: 1 }; } else if (p) it.p = p; ult = dt; }
      else if (dt && !st && col.pt === undefined) { /* data da compra e vencimento juntos: vale a compra */ if (p) it.p = p; }
      else {
        // linha sem data: herda a data de cima (caderno), entra no mês da aba ou vira conta do mês
        if (!vd && !dia && ult && col.d !== undefined && !st) it.d = ult;
        else if (vd) { it.d = ""; const mk = vd.slice(0, 7), n = p ? p[1] : 1, i0 = p ? mesSoma(mk, 1 - p[0]) : mk; if (pago && mk < mkH && !p) it.d = vd; else it.conta = { dia: +vd.slice(8), ini: i0, parc: n, ...(pago ? { pago: mk } : {}) }; }
        else if (col.feito || (mesCtx && mesCtx < mkH)) it.d = `${mesCtx || mkH}-${String(dia || 5).padStart(2, "0")}`;
        else { const mk = mesCtx || mkH; it.d = ""; it.conta = { dia, ini: p ? mesSoma(mk, 1 - p[0]) : mk, ...(p ? { parc: p[1] } : {}), ...(pago ? { pago: mk } : {}) }; }
      }
      out.push(it);
      // compra parcelada sem cartão: o que ainda falta vira conta dos próximos meses
      if (it.p && it.p[0] < it.p[1] && !it.cartao && v < 0 && it.d) {
        const [a, t] = it.p, m0 = it.d.slice(0, 7), b0 = a > 1 && mesDist(mkH, m0) >= a - 1 ? mesSoma(m0, a - 1) : m0;
        out.push({ d: "", desc: `${nomeBase(it.desc)} (parcelas ${a + 1} a ${t})`, v, ...(it.cat ? { cat: it.cat } : {}), conta: { dia: +it.d.slice(8), ini: mesSoma(b0, 1), parc: t - a } });
      }
    }
  });
  return out;
}
export function lerPropria(abas, hj = hojeIso()) {
  const B = abas.flatMap((a) => blocos(a.linhas).map((L) => ({ aba: a.nome || "", l: lerBloco(L, { hj, aba: a.nome || "" }), forte: /venc|parcela|a pagar|a receber|fix|divida/.test(semAcento(a.nome + " " + L.slice(0, 3).flat().join(" "))) }))).filter((b) => b.l.length);
  // aba de resumo repete os mesmos valores: fica de fora quando existe a lista detalhada
  const det = B.filter((b) => b.l.filter((x) => x.d).length >= 3), usa = det.length ? B.filter((b) => (b.l.some((x) => x.d) || b.forte) && (det.includes(b) || /^(?!.*(resumo|painel|dashboard|grafico))/.test(semAcento(b.aba)))) : B;
  return usa.flatMap((b) => b.l);
}
// Ponto de entrada: abas = [{ nome, linhas }]. Formato de banco conhecido usa a leitura de banco; o resto, a leitura livre
export function lerAbas(abas, hj = hojeIso()) {
  let banco = null; for (const a of abas) { const r = lerTabela(a.linhas); if (r.certa && (!banco || r.linhas.length > banco.linhas.length)) banco = r; }
  const l = lerPropria(abas, hj), txt = semAcento(abas.map((a) => a.linhas.slice(0, 12).flat().join(" ")).join(" "));
  if (banco && banco.linhas.length && (banco.tipo === "fatura" || banco.linhas.length >= l.length)) return banco;
  const saida = l.filter((x) => x.v < 0).length, fat = /\bfatura\b/.test(txt) && l.length > 0 && l.every((x) => x.d && !x.conta) && saida >= l.length * 0.6;
  if (fat) return arruma({ tipo: "fatura", linhas: l.map((x) => ({ p: null, quem: "", fid: "", ...x, v: -x.v })), venc: null, fecha: null, total: null, ...finalCartao(txt), banco: "" });
  return { tipo: "extrato", propria: true, linhas: l.map((x) => ({ p: null, quem: "", fid: "", ...x })), venc: null, fecha: null, total: null, banco: /\bitau\b/.test(txt) ? "Itaú" : /\bnubank\b/.test(txt) ? "Nubank" : "" };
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
export const nomeBase = (t) => String(t).replace(/\s*(?:\bparc(?:ela)?\.?\s*)?\d{1,2}\s*(?:\/|de)\s*\d{1,2}$/i, "").replace(/\s+-\s*$/, "").trim() || String(t);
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
