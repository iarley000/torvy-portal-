// Exportar relatório da página em Word (.docx) e Excel (.xlsx), na cor escolhida pela pessoa em Ajustes.
// Sem bibliotecas: o arquivo é montado aqui (XML + ZIP sem compressão) e baixado no próprio aparelho.
// Ficha: { titulo, sub, pessoa, kpis: [[rótulo, valor]], secoes: [{ t, cab: [...], linhas: [[...]], al: ['l','r'] } | { t, lista: [...] } | { t, texto }] }
// Valor numérico numa linha de tabela vira dinheiro (R$) no Excel e texto formatado no Word.

const X = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
const brl = (v) => (Math.round((+v || 0) * 100) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/\u00a0/g, " ");
const hex = (c) => (/^#?[0-9a-f]{6}$/i.test(String(c || "")) ? String(c).replace("#", "").toUpperCase() : "111111");
export function textoSobre(cor) {
  const h = hex(cor), ch = (i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch(0) + 0.7152 * ch(2) + 0.0722 * ch(4) > 0.4 ? "111111" : "FFFFFF";
}
const txt = (v) => (typeof v === "number" ? brl(v) : String(v ?? ""));
const LGPD = "Documento pessoal e confidencial, gerado pelo Torvy só para o titular dos dados (LGPD, Lei 13.709/2018). Você pode pedir acesso, correção, exportação ou exclusão em Ajustes > Privacidade.";

// ---------- Word ----------
const CINZA = "6B6B6B", LINHA = "D9D9D9", CLARO = "F4F4F4", LARG = 9638;
const run = (t, o = {}) => `<w:r><w:rPr>${o.b ? "<w:b/>" : ""}${o.i ? "<w:i/>" : ""}<w:color w:val="${o.cor || "111111"}"/><w:sz w:val="${o.sz || 20}"/></w:rPr><w:t xml:space="preserve">${X(t)}</w:t></w:r>`;
const par = (r, o = {}) => `<w:p><w:pPr>${o.keep ? "<w:keepNext/>" : ""}<w:spacing w:before="${o.antes || 0}" w:after="${o.depois ?? 100}"/>${o.borda ? `<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="${o.borda}"/></w:pBdr>` : ""}${o.al ? `<w:jc w:val="${o.al}"/>` : ""}</w:pPr>${r}</w:p>`;
const cel = (c, w, o = {}) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${o.fundo ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fundo}"/>` : ""}<w:tcMar><w:top w:w="${o.m ?? 70}" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="${o.m ?? 70}" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar></w:tcPr>${c}</w:tc>`;
const tab = (linhas, ws, bordas = true) => `<w:tbl><w:tblPr><w:tblW w:w="${LARG}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${bordas ? `<w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="single" w:sz="4" w:color="${LINHA}"/><w:right w:val="nil"/><w:insideH w:val="single" w:sz="4" w:color="${LINHA}"/><w:insideV w:val="nil"/>` : '<w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/>'}</w:tblBorders></w:tblPr><w:tblGrid>${ws.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${linhas.join("")}</w:tbl>`;
const larguras = (n) => { const w = Math.floor(LARG / n), ws = Array(n).fill(w); ws[n - 1] += LARG - w * n; return ws; };

export function docx(f, o = {}) {
  const cor = hex(o.cor), sobre = textoSobre(cor), out = [];
  out.push(tab([`<w:tr>${cel(par(run("torvy.AI", { b: true, sz: 32, cor: sobre }), { depois: 0 }), 3600, { fundo: cor, m: 220 })}${cel(par(run(f.titulo, { b: true, sz: 26, cor: sobre }), { al: "right", depois: 20 }) + par(run(f.sub || "", { sz: 17, cor: sobre }), { al: "right", depois: 0 }), LARG - 3600, { fundo: cor, m: 220 })}</w:tr>`], [3600, LARG - 3600], false));
  out.push(par("", { depois: 160 }));
  if (f.kpis?.length) {
    const ws = larguras(f.kpis.length);
    out.push(tab([`<w:tr>${f.kpis.map((k, j) => cel(par(run(String(k[0]).toUpperCase(), { sz: 15, b: true, cor: CINZA }), { depois: 30 }) + par(run(txt(k[1]), { b: true, sz: 28 }), { depois: 0 }), ws[j], { fundo: CLARO, m: 140 })).join("")}</w:tr>`], ws, false));
    out.push(par("", { depois: 120 }));
  }
  for (const s of f.secoes || []) {
    out.push(par(run(s.t, { b: true, sz: 23, cor }), { borda: cor, antes: 200, depois: 100, keep: true }));
    if (s.cab && s.linhas?.length) {
      const ws = larguras(s.cab.length), al = (j) => ((s.al || [])[j] === "r" ? "right" : "left");
      out.push(tab([
        `<w:tr><w:trPr><w:tblHeader/></w:trPr>${s.cab.map((c, j) => cel(par(run(String(c).toUpperCase(), { b: true, sz: 15, cor: CINZA }), { al: al(j), depois: 0 }), ws[j])).join("")}</w:tr>`,
        ...s.linhas.map((l) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${l.map((c, j) => cel(par(run(txt(c), { sz: 19 }), { al: typeof c === "number" ? "right" : al(j), depois: 0 }), ws[j])).join("")}</w:tr>`),
      ], ws));
    } else if (s.lista?.length) for (const l of s.lista) out.push(par(run("•  ", { b: true, cor }) + run(l, { sz: 20 }), { depois: 60 }));
    else if (s.texto) for (const l of String(s.texto).split(/\n+/).filter(Boolean)) out.push(par(run(l, { sz: 20 }), { depois: 60 }));
    else out.push(par(run(s.vazio || "Nada registrado.", { sz: 19, cor: CINZA, i: true }), { depois: 60 }));
  }
  const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${ns}><w:body>${out.join("")}<w:sectPr><w:footerReference w:type="default" r:id="rRod"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="900" w:right="1134" w:bottom="1200" w:left="1134" w:header="500" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const rod = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${ns}>${par(run((f.pessoa ? f.pessoa + " · " : "") + (o.geradoEm || "") + " · " + LGPD, { sz: 14, cor: CINZA }), { depois: 0 })}</w:ftr>`;
  const est = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="20"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`;
  return zip([
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`],
    ["word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rEst" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rRod" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>`],
    ["word/document.xml", doc], ["word/styles.xml", est], ["word/footer1.xml", rod],
  ]);
}

// ---------- Excel ----------
const colL = (i) => { let s = ""; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
export function xlsx(f, o = {}) {
  const cor = hex(o.cor), sobre = textoSobre(cor), linhas = [], larg = [];
  const add = (cels, est = 0) => linhas.push({ cels, est });
  add([`Torvy · ${f.titulo}`], 1); if (f.sub) add([f.sub], 5); add([]);
  for (const k of f.kpis || []) add([k[0], k[1]]);
  if (f.kpis?.length) add([]);
  for (const s of f.secoes || []) {
    add([s.t], 2);
    if (s.cab && s.linhas?.length) { add(s.cab, 3); for (const l of s.linhas) add(l); }
    else if (s.lista?.length) for (const l of s.lista) add([l]);
    else if (s.texto) for (const l of String(s.texto).split(/\n+/).filter(Boolean)) add([l]);
    else add([s.vazio || "Nada registrado."], 5);
    add([]);
  }
  add([LGPD], 5);
  const rows = linhas.map((r, i) => `<row r="${i + 1}">${r.cels.map((v, j) => {
    const ref = colL(j) + (i + 1), est = typeof v === "number" ? 4 : r.est;
    if (r.est !== 1 && r.est !== 5 && !(r.est === 2 && j === 0)) larg[j] = Math.max(larg[j] || 8, Math.min(60, txt(v).length + 2));
    return typeof v === "number" ? `<c r="${ref}" s="${est}"><v>${Math.round(v * 100) / 100}</v></c>` : `<c r="${ref}" s="${est}" t="inlineStr"><is><t xml:space="preserve">${X(v)}</t></is></c>`;
  }).join("")}</row>`).join("");
  const cols = larg.length ? `<cols>${larg.map((w, j) => `<col min="${j + 1}" max="${j + 1}" width="${w || 10}" customWidth="1"/>`).join("")}</cols>` : "";
  const sheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews>${cols}<sheetData>${rows}</sheetData></worksheet>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;R$&quot; #,##0.00;-&quot;R$&quot; #,##0.00"/></numFmts><fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="16"/><color rgb="FF${cor}"/><name val="Calibri"/></font><font><b/><sz val="12"/><color rgb="FF${cor}"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF${sobre}"/><name val="Calibri"/></font><font><i/><sz val="10"/><color rgb="FF6B6B6B"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${cor}"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>`;
  const nome = X(String(f.titulo || "Relatório").replace(/[\\/?*[\]:]/g, " ").slice(0, 31));
  return zip([
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${nome}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
    ["xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ["xl/worksheets/sheet1.xml", sheet], ["xl/styles.xml", styles],
  ]);
}

// ---------- ZIP sem compressão ----------
const TAB = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TAB[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function zip(arqs) {
  const enc = new TextEncoder(), partes = [], central = []; let pos = 0;
  for (const [nome, dados] of arqs) {
    const n = enc.encode(nome), d = typeof dados === "string" ? enc.encode(dados) : dados, c = crc32(d);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(12, 0x21, true); h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
    partes.push(new Uint8Array(h.buffer), n, d);
    const ce = new DataView(new ArrayBuffer(46)); ce.setUint32(0, 0x02014b50, true); ce.setUint16(4, 20, true); ce.setUint16(6, 20, true); ce.setUint16(8, 0x0800, true); ce.setUint16(14, 0x21, true); ce.setUint32(16, c, true); ce.setUint32(20, d.length, true); ce.setUint32(24, d.length, true); ce.setUint16(28, n.length, true); ce.setUint32(42, pos, true);
    central.push(new Uint8Array(ce.buffer), n);
    pos += 30 + n.length + d.length;
  }
  const tamC = central.reduce((a, x) => a + x.length, 0), fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true); fim.setUint16(8, arqs.length, true); fim.setUint16(10, arqs.length, true); fim.setUint32(12, tamC, true); fim.setUint32(16, pos, true);
  const tudo = [...partes, ...central, new Uint8Array(fim.buffer)], out = new Uint8Array(tudo.reduce((a, x) => a + x.length, 0)); let o = 0;
  for (const x of tudo) { out.set(x, o); o += x.length; }
  return out;
}
