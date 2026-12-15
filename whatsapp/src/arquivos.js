// Lê o texto de arquivos do Office e do LibreOffice mandados no WhatsApp (Word, Excel, PowerPoint, ODT, ODS, ODP).
// São arquivos ZIP com XML dentro: abre o ZIP aqui mesmo (DecompressionStream, nativo do Cloudflare) e tira o texto.

async function abrirZip(bytes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), arqs = new Map();
  let fim = -1; for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { fim = i; break; }
  if (fim < 0) throw new Error("não é zip");
  const n = dv.getUint16(fim + 10, true); let p = dv.getUint32(fim + 16, true);
  const dec = new TextDecoder();
  for (let i = 0; i < n && p + 46 <= bytes.length; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const metodo = dv.getUint16(p + 10, true), tam = dv.getUint32(p + 20, true), real = dv.getUint32(p + 24, true), ln = dv.getUint16(p + 28, true), le = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    const nome = dec.decode(bytes.subarray(p + 46, p + 46 + ln));
    arqs.set(nome, { metodo, tam, real, off });
    p += 46 + ln + le + lc;
  }
  return {
    nomes: [...arqs.keys()],
    async ler(nome) {
      const a = arqs.get(nome); if (!a || a.real > 20 * 1024 * 1024) return "";
      const l = a.off, ini = l + 30 + dv.getUint16(l + 26, true) + dv.getUint16(l + 28, true), dados = bytes.subarray(ini, ini + a.tam);
      if (a.metodo === 0) return dec.decode(dados);
      if (a.metodo !== 8) return "";
      const s = new Blob([dados]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return dec.decode(new Uint8Array(await new Response(s).arrayBuffer()));
    },
  };
}
const ent = (t) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, "&");
const semTags = (x) => ent(x.replace(/<[^>]+>/g, ""));

// Texto de um arquivo do Office pelo nome (.docx, .xlsx, .pptx, .odt, .ods, .odp). "" se não deu.
export async function textoOffice(bytes, nome) {
  const ext = String(nome || "").toLowerCase().split(".").pop();
  const z = await abrirZip(bytes);
  if (ext === "docx") {
    const x = await z.ler("word/document.xml");
    return semTags(x.replace(/<w:tab\/>/g, "\t").replace(/<\/w:p>/g, "\n").replace(/<w:br[^>]*\/>/g, "\n").replace(/<\/w:tc>/g, " | ")).replace(/\n{3,}/g, "\n\n").trim();
  }
  if (ext === "xlsx") {
    const ss = await z.ler("xl/sharedStrings.xml"), comp = [...ss.matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => semTags(m[1]));
    const nomesAbas = [...(await z.ler("xl/workbook.xml")).matchAll(/<sheet [^>]*name="([^"]+)"/g)].map((m) => ent(m[1]));
    const abas = z.nomes.filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/)));
    const out = [];
    for (const [i, a] of abas.slice(0, 6).entries()) {
      const x = await z.ler(a), linhas = [];
      for (const r of x.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
        const cels = [...r[1].matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map((c) => {
          const t = (c[1].match(/t="(\w+)"/) || [])[1], v = ((c[2] || "").match(/<v>([\s\S]*?)<\/v>/) || [])[1], is = ((c[2] || "").match(/<is>([\s\S]*?)<\/is>/) || [])[1];
          return t === "s" ? comp[+v] ?? "" : t === "inlineStr" ? semTags(is || "") : ent(v || "");
        });
        if (cels.some((c) => c !== "")) linhas.push(cels.join(" ; "));
        if (linhas.length >= 400) break;
      }
      out.push(`[Planilha ${nomesAbas[i] || i + 1}]\n` + linhas.join("\n"));
    }
    return out.join("\n\n").trim();
  }
  if (ext === "pptx") {
    const sl = z.nomes.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/)));
    const out = []; for (const [i, s] of sl.slice(0, 60).entries()) out.push(`[Slide ${i + 1}] ` + [...(await z.ler(s)).matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((m) => ent(m[1])).join(" "));
    return out.join("\n").trim();
  }
  if (["odt", "ods", "odp"].includes(ext)) {
    const x = await z.ler("content.xml");
    return semTags(x.replace(/<\/text:p>|<\/text:h>|<\/table:table-row>/g, "\n").replace(/<\/table:table-cell>/g, " ; ")).replace(/\n{3,}/g, "\n\n").trim();
  }
  return "";
}
export const EXT_OFFICE = /\.(docx|xlsx|pptx|odt|ods|odp)$/i;
export const EXT_AUDIO = /\.(mp3|m4a|ogg|oga|opus|wav|aac|amr|flac|webm)$/i;
