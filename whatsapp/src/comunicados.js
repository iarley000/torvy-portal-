// Comunicados: mensagem do dono para as pessoas que têm conta no Torvy (Cérebro > Comunicados).
// Sai por notificação do app e e-mail, no modelo do Torvy, e fica guardada em Notificações. Nunca por WhatsApp.
// - Só o dono cria e publica. Quem desligou "Comunicados do Torvy" só vê dentro do app (LGPD).
// - Cada pessoa tem uma marca no banco posta ANTES do envio: o app e o agendador podem rodar juntos sem mandar duas vezes.
// - Vai em lotes pequenos (limite de consultas do Cloudflare por pedido); o que faltar o agendador termina.
import Anthropic from "@anthropic-ai/sdk";
import { fechar, abrir } from "./cripto.js";
import { GUIA } from "./guia.js";

export const MAX_TITULO = 80, MAX_COMUNICADO = 1500, MAX_POR_DIA = 5, LOTE = 3;
const DIAS = 90, FIN = "comunicado", ID = /^[\w-]{6,40}$/;
const limpa = (t, n) => String(t || "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, n);
const chaveS = (conta) => (conta === "dono" ? "estado" : "estado:" + conta);
const resumoPush = (t) => { const l = t.replace(/\s+/g, " "); return l.length > 170 ? l.slice(0, 167).replace(/\s\S*$/, "") + "…" : l; };

// Manda para uma pessoa e guarda na caixa de Notificações dela
async function entregar(env, conta, c, F, guardar) {
  const k = chaveS(conta), agora = Date.now();
  let S, tem = false;
  for (let i = 0; i < 3; i++) {
    const e = await F.lerEstado(env, k); S = e.S; tem = !!e.u || conta === "dono";
    if (!guardar || !tem) break;
    const l = Array.isArray(S.recados) ? S.recados : [];
    if (l.some((x) => x?.id === "rc:" + c.id)) break;
    S.recados = [...l, { id: "rc:" + c.id, t: c.titulo, x: c.texto, ts: agora }].slice(-20);
    if (await F.gravar(env, S, e.u, k)) break;
  }
  const n = S?.cfg?.notif || {}, quer = n.ligado !== false && (n.tipos || {}).comunicados !== false;
  if (!quer) return { push: "a pessoa desligou", email: "a pessoa desligou" };
  const nome = String(S?.perfil?.nome || S?.cfg?.nome || c.nomes?.[conta] || "").trim().split(/\s+/)[0].slice(0, 30);
  const T = { ...S, cfg: { ...(S?.cfg || {}), notif: { ...n, push: n.push !== false && c.push, email: n.email !== false && c.email } } };
  const r = await F.dispararAviso(env, k, T, `Olá${nome ? ", " + nome : ""}!\n\n${c.texto}\n\nAté logo,\nTorvy`, agora, false, {
    titulo: c.titulo, resumo: resumoPush(c.texto), tag: "comunicado-" + c.id,
    rodape: "Você recebeu este comunicado porque tem uma conta no Torvy. Para não receber mais, abra Plugins > Lembretes e notificações > O que avisar e desligue \"Comunicados do Torvy\".",
  });
  return { push: r.push, email: r.email };
}

async function ler(env, id) {
  const l = await env.DB.prepare("SELECT v, u FROM dados WHERE k = ?").bind("comun:" + id).first();
  return l ? { ...JSON.parse(await abrir(env, FIN, l.v)), aberto: !Number(l.u) } : null;
}
async function marcas(env, id) {
  const r = await env.DB.prepare("SELECT k, v FROM dados WHERE k >= ? AND k < ?").bind(`comunok:${id}:`, `comunok:${id};`).all(), o = {};
  for (const l of r.results || []) { try { o[l.k.slice(`comunok:${id}:`.length)] = JSON.parse(l.v); } catch { /* ignora */ } }
  return o;
}
const situacao = (c, m) => {
  const v = c.para.map((p) => m[p]).filter(Boolean), sim = (x) => /^ok/.test(String(x || ""));
  return { id: c.id, ts: c.ts, titulo: c.titulo, texto: c.texto, total: c.para.length, feitos: v.length, push: v.filter((x) => sim(x.push)).length, email: v.filter((x) => sim(x.email)).length,
    nada: v.filter((x) => !sim(x.push) && !sim(x.email) && !x.andando).length, comPush: c.push, comEmail: c.email };
};

// Um lote de um comunicado. Devolve a situação atual.
async function lote(env, id, F, max = LOTE) {
  const c = await ler(env, id); if (!c) return null;
  let m = await marcas(env, id);
  if (c.aberto) {
    for (const conta of c.para.filter((p) => !m[p]).slice(0, max)) {
      const km = `comunok:${id}:${conta}`;
      const ins = await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, '{\"andando\":1}', ?) ON CONFLICT(k) DO NOTHING").bind(km, Date.now()).run();
      if (!(ins?.meta?.changes > 0)) continue; // outra volta já pegou esta pessoa
      let r; try { r = (await F.podeReceber(env, conta)) ? await entregar(env, conta, c, F, true) : { push: "sem acesso", email: "sem acesso" }; } catch (e) { console.error("comunicado", e?.message); r = { push: "erro", email: "erro" }; }
      await env.DB.prepare("UPDATE dados SET v = ? WHERE k = ?").bind(JSON.stringify(r), km).run();
    }
    m = await marcas(env, id);
    if (c.para.every((p) => m[p])) await env.DB.prepare("UPDATE dados SET u = ? WHERE k = ? AND u = 0").bind(Date.now(), "comun:" + id).run();
  }
  return situacao(c, m);
}

// Agendador: termina o que ficou pela metade e apaga o que passou de 90 dias
export async function rodarComunicados(env, F) {
  const r = await env.DB.prepare("SELECT k FROM dados WHERE k >= 'comun:' AND k < 'comun;' AND u = 0 ORDER BY k LIMIT 1").all();
  for (const { k } of r.results || []) await lote(env, k.slice(6), F);
  if (new Date().getUTCMinutes() === 7) await env.DB.prepare("DELETE FROM dados WHERE ((k >= 'comun:' AND k < 'comun;') OR (k >= 'comunok:' AND k < 'comunok;')) AND u > 0 AND u < ?").bind(Date.now() - DIAS * 864e5).run();
}

export async function publicados(env, n = 10) {
  const r = await env.DB.prepare("SELECT k, v, u FROM dados WHERE k >= 'comun:' AND k < 'comun;'").all(), l = [], m = {};
  for (const x of r.results || []) { try { l.push({ ...JSON.parse(await abrir(env, FIN, x.v)), aberto: !Number(x.u) }); } catch { /* chave trocada */ } }
  if (!l.length) return [];
  const t = await env.DB.prepare("SELECT k, v FROM dados WHERE k >= 'comunok:' AND k < 'comunok;'").all();
  for (const x of t.results || []) { const [, id, conta] = x.k.split(":"); try { (m[id] ||= {})[conta] = JSON.parse(x.v); } catch { /* ignora */ } }
  return l.sort((a, b) => b.ts - a.ts).slice(0, n).map((c) => situacao(c, m[c.id] || {}));
}

// Valida e publica. corpo = {id, titulo, texto, push, email, para: "todos" | [contas], teste}
export async function publicar(env, corpo, F) {
  const titulo = limpa(corpo.titulo, 500).replace(/\s+/g, " "), texto = limpa(corpo.texto, 5000), push = corpo.push !== false, email = corpo.email !== false, id = String(corpo.id || "");
  if (!ID.test(id)) return [{ erro: "Pedido inválido." }, 400];
  if (!titulo || !texto) return [{ erro: "Falta o título ou o texto do comunicado." }, 400];
  if (titulo.length > MAX_TITULO) return [{ erro: `O título passou de ${MAX_TITULO} letras.` }, 400];
  if (texto.length > MAX_COMUNICADO) return [{ erro: `O texto passou de ${MAX_COMUNICADO} letras.` }, 400];
  if (!push && !email) return [{ erro: "Escolha notificação, e-mail ou os dois." }, 400];
  if (corpo.teste === true) return [{ ok: true, teste: await entregar(env, "dono", { id: id + "-t", titulo: ("Teste: " + titulo).slice(0, MAX_TITULO), texto, push, email }, F, false) }, 200];
  const ja = await lote(env, id, F); if (ja) return [{ ok: true, comunicado: ja }, 200]; // mesmo pedido de novo (internet caiu): não manda duas vezes
  const pessoas = await F.pessoas(env), escolhidas = Array.isArray(corpo.para) ? new Set(corpo.para.map(String)) : null;
  const alvo = pessoas.filter((p) => !escolhidas || escolhidas.has(p.num));
  if (!alvo.length) return [{ erro: "Nenhuma pessoa com conta ativa para receber." }, 400];
  if ((await F.contar(env, "comunicados", 86400000)) > MAX_POR_DIA) return [{ erro: `Você já publicou ${MAX_POR_DIA} comunicados em 24 horas. Espere um pouco para não cansar as pessoas.` }, 429];
  const c = { id, ts: Date.now(), titulo, texto, push, email, para: alvo.map((p) => p.num), nomes: Object.fromEntries(alvo.map((p) => [p.num, p.nome || ""])) };
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, 0) ON CONFLICT(k) DO NOTHING").bind("comun:" + id, await fechar(env, FIN, JSON.stringify(c))).run();
  return [{ ok: true, comunicado: await lote(env, id, F) }, 200];
}
export const seguir = (env, id, F) => (ID.test(String(id || "")) ? lote(env, String(id), F) : null);

const SISTEMA = `Você é o assistente de comunicados do Torvy. Conversa com o dono do app e escreve com ele os avisos que vão para todas as pessoas que têm conta.
Responda sempre em português do Brasil, em três campos:
- resposta: o que você diz ao dono na conversa. Curto: 1 a 3 frases.
- titulo: o título do comunicado, até 60 letras, direto, sem ponto final.
- texto: o corpo do comunicado, até 700 letras.
Quando o pedido der para escrever, escreva já o comunicado inteiro e, em resposta, diga em uma frase o que fez e o que dá para ajustar. Se ele pedir mudança, devolva o comunicado inteiro de novo com a mudança. Se ele só conversar, perguntar algo, ou se faltar um dado sem o qual o aviso ficaria errado (dia, hora, o que mudou), deixe titulo e texto vazios e responda ou faça uma pergunta só.
Padrão Torvy do texto:
- Claro, próximo e profissional; frases curtas; trata a pessoa por "você". Parágrafos curtos separados por linha em branco; lista com "- " só se houver 3 itens ou mais. Sem markdown, sem asteriscos, sem MAIÚSCULAS para chamar atenção, no máximo 1 emoji e só se combinar.
- NÃO escreva saudação no começo nem despedida ou assinatura no fim: o app já põe "Olá, nome!" e "Até logo, Torvy".
- Diga primeiro o que muda para a pessoa e depois o que ela precisa fazer, se precisar. Botão para abrir o app já existe no e-mail; não escreva links, a não ser torvy.com.br.
- Nunca invente função, data, preço, prazo ou promessa: use só o que o dono disse e o guia abaixo. Nunca peça senha, código, número de cartão ou documento. Nunca cite dados ou nomes de outras pessoas.
Você só escreve. Quem publica é o dono, no botão Publicar que aparece embaixo do comunicado. Nunca diga que já enviou ou publicou.

`;
const ESQ = { type: "json_schema", schema: { type: "object", additionalProperties: false, required: ["resposta", "titulo", "texto"], properties: { resposta: { type: "string" }, titulo: { type: "string" }, texto: { type: "string" } } } };

// Conversa que cria o comunicado. corpo = {texto, chat: [{w, x, com}]}: a memória é a própria conversa e os últimos publicados.
export async function escrever(env, corpo, { modelo, chamarIA, ultimos = [] }) {
  const msg = limpa(corpo.texto, 4000);
  const conversa = (Array.isArray(corpo.chat) ? corpo.chat : []).slice(-20).map((c) => (c?.w === "eu" ? "Dono: " : "Você: ") + limpa(c?.x, 1200) + (c?.com?.t ? `\n[comunicado que você mostrou] Título: ${limpa(c.com.t, 100)}\nTexto: ${limpa(c.com.x, MAX_COMUNICADO)}` : "")).join("\n");
  const pub = ultimos.slice(0, 5).map((c) => `- ${new Date(c.ts - 3 * 36e5).toISOString().slice(0, 10)}: ${c.titulo}. ${c.texto.replace(/\s+/g, " ").slice(0, 300)}`).join("\n");
  const pedido = `Hoje: ${new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10)}\n\nÚltimos comunicados já publicados:\n${pub || "(nenhum)"}\n\nConversa até aqui:\n${conversa || "(começo)"}\n\nMensagem nova do dono: """${msg}"""`;
  const client = new Anthropic({ apiKey: String(env.ANTHROPIC_API_KEY || "").trim(), maxRetries: 1 });
  const v = await chamarIA(client, { model: modelo, max_tokens: 3000, system: [{ type: "text", text: SISTEMA + GUIA, cache_control: { type: "ephemeral" } }], output_config: { effort: "low", format: ESQ }, messages: [{ role: "user", content: pedido }] }, 25000);
  if (v.corte || v.r?.stop_reason === "refusal") throw new Error("sem resposta inteira");
  const o = JSON.parse(v.r.content.filter((b) => b.type === "text").map((b) => b.text).join(""));
  const t = limpa(o.titulo, MAX_TITULO).replace(/\s+/g, " "), x = limpa(o.texto, MAX_COMUNICADO);
  return { resposta: limpa(o.resposta, 2000) || (t && x ? "Escrevi o comunicado. Veja se ficou do seu jeito." : "Pode me contar mais sobre o aviso?"), ...(t && x ? { titulo: t, texto: x } : {}) };
}
