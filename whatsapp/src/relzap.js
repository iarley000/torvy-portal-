// Relatórios pelo WhatsApp: "relatório de finanças", "relatório da dieta da semana", "relatório completo" e o
// relatório diário no horário que cada pessoa escolheu ("relatório todo dia às 7h"). Cada especialista entrega o seu,
// em Word (.docx) no mesmo padrão do app e do e-mail, com um resumo curto na legenda.
import { montar, docx, textoWhats, nomeArquivo, periodo, ORDEM_DEPS, INICIO_PADRAO, EQUIPE_REL, deBase64, hojeBr } from "../../relatorios/torvy-relatorio.js";
import { LOGO_PNG_B64 } from "../../relatorios/logo.js";

const GRAPH = "https://graph.facebook.com/v24.0";
const TIPO_DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

// Qual especialista e qual período a pessoa pediu. null = não é pedido de relatório.
export function pedidoRelatorio(texto) {
  const t = String(texto || "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[.!?]+$/, "");
  const m = t.match(/^(?:(?:me\s+)?(?:manda|mande|envia|envie|gera|gere|quero|ver)\s+(?:o\s+|um\s+|meu\s+)?)?relatorios?\b(.*)$/);
  if (!m) return null;
  const r = m[1];
  if (/\b(diario|todo dia|todos os dias|as \d|\d{1,2}\s*h)\b/.test(r) && /\b(diario|todo dia|todos os dias)\b/.test(r)) return null; // configuração, não pedido
  const deps = /financ|dinheiro|gasto|conta|cartao|assessor/.test(r) ? ["fin"] : /treino|academia|peso|personal/.test(r) ? ["rot"] : /dieta|aliment|refei|caloria|nutri/.test(r) ? ["die"] : /rotina|agenda|projeto|tarefa|habito|organiz/.test(r) ? ["ag"] : /complet|geral|tudo|todos/.test(r) ? ORDEM_DEPS : null;
  const tipo = /\bhoje|do dia\b/.test(r) ? "dia" : /ontem/.test(r) ? "ontem" : /seman/.test(r) ? "semana" : /tudo desde|desde o inicio|inteiro/.test(r) ? "tudo" : "mes";
  return { deps, tipo };
}
// "relatório todo dia às 7h", "relatório diário 7:30 da semana", "relatório diário desligar"
export function configRelatorio(texto) {
  const t = String(texto || "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (!/^(?:quero\s+(?:o\s+)?)?relatorio\s+(?:diario|todo dia|todos os dias)\b/.test(t)) return null;
  if (/deslig|parar|para de|cancel|nao quero/.test(t)) return { off: true };
  const h = t.match(/\b(\d{1,2})(?:(?::|h)(\d{2}))?\s*(?:h|horas?)?\b/);
  if (!h || +h[1] > 23 || +(h[2] || 0) > 59) return { falta: true };
  const tipo = /seman/.test(t) ? "semana" : /\bmes\b|mensal/.test(t) ? "mes" : /(?<!to)do dia|de hoje/.test(t) ? "dia" : +h[1] < 12 ? "ontem" : "dia";
  return { h: String(+h[1]).padStart(2, "0") + ":" + String(+(h[2] || 0)).padStart(2, "0"), tipo };
}
export const NOME_PER = { ontem: "o dia anterior", dia: "o próprio dia", semana: "os últimos 7 dias", mes: "o mês até o dia" };

const dataHora = () => new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 16).replace(/(\d+)-(\d+)-(\d+)T/, "$3/$2/$1 às ");
export function fazerRelatorio(S, deps, tipo) {
  const hoje = hojeBr(), inicio = S.cfg?.relInicio || INICIO_PADRAO, p = periodo(tipo, hoje, inicio);
  const op = { de: p.de, ate: p.ate, nome: p.nome, hoje, geradoEm: dataHora() };
  const fichas = deps.map((d) => montar(S, d, op));
  return { fichas, arquivo: docx(fichas, { logo: deBase64(LOGO_PNG_B64) }), nome: nomeArquivo(fichas, hoje), p };
}

// Sobe o .docx para a Meta e manda como documento. Devolve "ok" ou o erro.
export async function mandarDocumento(env, para, phoneId, bytes, nome, legenda, buscar = fetch) {
  const lista = typeof para === "string" ? [para] : para.lista;
  try {
    const fd = new FormData();
    fd.append("messaging_product", "whatsapp"); fd.append("type", TIPO_DOCX);
    fd.append("file", new Blob([bytes], { type: TIPO_DOCX }), nome);
    const up = await buscar(`${GRAPH}/${phoneId}/media`, { method: "POST", headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}` }, body: fd });
    const j = await up.json().catch(() => ({}));
    if (!up.ok || !j.id) return "erro upload " + up.status;
    let ult = "erro";
    for (const to of lista) {
      const r = await buscar(`${GRAPH}/${phoneId}/messages`, { method: "POST", headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", to, type: "document", document: { id: j.id, filename: nome, caption: String(legenda || "").slice(0, 1000) } }) });
      if (r.ok) return "ok";
      ult = "erro " + r.status; if (r.status !== 400) break;
    }
    return ult;
  } catch (e) { return "erro rede"; }
}

export function legendaDe(fichas) {
  if (fichas.length === 1) return textoWhats(fichas[0]);
  return "📊 *Seu relatório completo*\n" + fichas.map((f) => `- *${f.quem.n}* (${f.quem.area}): ${f.leitura[0] || "sem dados no período"}`).join("\n");
}

// Relatório diário no horário de cada pessoa. Roda a cada volta do agendador; uma vez por dia por pessoa.
export async function rodarRelatorioDiario(env, k, S, ctx, agoraMs = Date.now()) {
  const c = S.cfg?.relZap; if (!c || c.on === false || !/^\d{2}:\d{2}$/.test(String(c.h || ""))) return null;
  const n = new Date(agoraMs - 3 * 3600000), dia = n.toISOString().slice(0, 10), min = n.getUTCHours() * 60 + n.getUTCMinutes();
  const alvo = +c.h.slice(0, 2) * 60 + +c.h.slice(3, 5);
  if (min < alvo || min - alvo > 180) return null;
  const marca = "reldia:" + k + ":" + dia;
  const ins = await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, 'enviando', ?) ON CONFLICT(k) DO NOTHING").bind(marca, agoraMs + 3 * 86400000).run().catch(() => null);
  if (!ins?.meta?.changes) return null;
  const { fichas, arquivo, nome } = fazerRelatorio(S, ORDEM_DEPS, c.tipo || "ontem");
  const uteis = fichas.filter((f, i) => i === 0 || !f.vazio), doc = uteis.length === fichas.length ? arquivo : fazerRelatorio(S, uteis.map((f) => f.dep), c.tipo || "ontem").arquivo;
  const nomeP = String(S.cfg?.nome || "").split(" ")[0];
  const legenda = `${min < 720 ? "Bom dia" : min < 1080 ? "Boa tarde" : "Boa noite"}${nomeP ? ", " + nomeP : ""}! ☀️ Seu relatório diário (${NOME_PER[c.tipo || "ontem"]}) chegou.\n\n` + legendaDe(uteis);
  let res = "janela fechada";
  if (ctx.janelaAberta(S, agoraMs) && ctx.numero) res = await mandarDocumento(env, ctx.numero, env.PHONE_NUMBER_ID, doc, nome.replace("completo", "diario"), legenda, ctx.buscar);
  if (res !== "ok") {
    // Fora das 24 horas do WhatsApp a Meta não deixa mandar arquivo: vai por e-mail (se tiver) e avisa no celular
    if (env.RESEND_API_KEY && ctx.emails?.length) {
      let s = ""; for (let i = 0; i < doc.length; i += 0x8000) s += String.fromCharCode(...doc.subarray(i, i + 0x8000));
      for (const e of ctx.emails) await ctx.enviarEmail(env, e, `Seu relatório diário · ${dia.split("-").reverse().join("/")}`, ctx.emailHtml("Seu relatório diário", legenda.replace(/\*/g, "").replace(/\n/g, "<br>"), "Abrir o Torvy", ctx.link, "Relatório completo em anexo (Word)."), legenda.replace(/\*/g, ""), [{ filename: nome.replace("completo", "diario"), content: btoa(s) }]);
      res = "email";
    }
    await ctx.dispararAviso(env, k, S, `📊 Seu relatório diário está pronto. ${res === "email" ? "Mandei no seu e-mail. " : ""}No WhatsApp, mande *relatório completo* para receber o arquivo.`, agoraMs);
  }
  await env.DB.prepare("UPDATE dados SET v = ? WHERE k = ?").bind(res, marca).run().catch(() => {});
  return res;
}
export const especialistas = () => ORDEM_DEPS.map((d) => `- *${EQUIPE_REL[d].n}* (${EQUIPE_REL[d].area}): relatório de ${EQUIPE_REL[d].area.toLowerCase()}`).join("\n");
