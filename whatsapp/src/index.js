// Torvy no WhatsApp + sincronização do app.
// Roda grátis num Cloudflare Worker. Recebe suas mensagens (texto, foto e áudio) pela API oficial
// do WhatsApp (Meta), entende os mesmos comandos do app ("gastei 32 no almoço") e, quando não
// entende, pergunta ao Claude. Os dados ficam num banco D1 do Cloudflare, o mesmo que o app no
// GitHub lê e grava, então os dois lados ficam sempre iguais.
//
// NENHUMA chave fica neste arquivo. Tudo vai em Settings > Variables and Secrets do Worker:
//   Segredos (tipo Secret):
//     ANTHROPIC_API_KEY   chave da API da Anthropic (sk-ant-...)
//     WHATSAPP_TOKEN      token de acesso do WhatsApp (Meta)
//     APP_SECRET          chave secreta do app da Meta (Configurações do app > Básico)
//     VERIFY_TOKEN        uma palavra que você inventa e repete no painel da Meta
//     USUARIO             seu nome de usuário para entrar no app (ex.: iarley)
//     SENHA_APP           sua senha para entrar no app. Use uma senha longa (12 letras ou mais)
//   Variáveis comuns (tipo Text):
//     PHONE_NUMBER_ID     identificação do número de envio (Meta > WhatsApp > Configuração da API)
//     NUMEROS_PERMITIDOS  seu celular com 55 + DDD, só números. Ex.: 5564999998888 (vários: separe por vírgula; o seu primeiro)
//     MODELO              opcional. Padrão claude-haiku-5-5
//     DONO                opcional. Seu número; se faltar, o dono é o primeiro de NUMEROS_PERMITIDOS.
//                         Só o dono usa os dados do app; cada amigo tem os próprios dados, só no WhatsApp.
//     LIMITE_AMIGO        opcional. Máximo de perguntas à IA por dia para cada amigo (padrão 30)
//     LIMITE_DIARIO       opcional. Máximo de perguntas à IA por dia (padrão 100), para proteger o crédito
//     ORIGEM              opcional. Endereço(s) do app, separados por vírgula. Padrão: torvy.com.br e iarley000.github.io
//   Ligações (Bindings): banco D1 com o nome DB; Workers AI com o nome AI (para entender áudio, grátis).

import Anthropic from "@anthropic-ai/sdk";
import { torvy, estadoVazio, hoje } from "./torvy.js";

const GRAPH = "https://graph.facebook.com/v24.0";
const BOAS_VINDAS_AMIGO = "Oi! Sou o Torvy, um assistente pessoal em teste. 👋 O que você mandar aqui fica guardado na conta do Iarley, separado dos dados dele, só para este teste. Para apagar tudo, escreva *apagar meus dados*.";
const MAX_CHAT = 200;          // mensagens guardadas no histórico
const LIMITE_WHATSAPP = 4000;  // o WhatsApp aceita até 4096 caracteres por mensagem

const SISTEMA = `Você é o Torvy, assessor pessoal brasileiro, direto, gentil e discreto. Você conversa com uma única pessoa, pelo WhatsApp e pelo app Torvy, onde ela guarda gastos, contas, empresas, agenda, rotina, dieta e notas.

Leia a mensagem nova e escolha UMA das duas saídas:
1. Se for um registro ou consulta que o app sabe fazer, devolva em "comando" UMA linha no formato exato de um destes exemplos, e deixe "resposta" vazia:
   "gastei 25 no uber" | "recebi 300 de freela" | "vendi 197 <nome da empresa>" | "gastei 300 anúncio <nome da empresa>" | "empresas" | "agenda amanhã 15h dentista" | "agenda 20/12 9h reunião" | "tarefa ligar pro banco" | "comi arroz e frango 600 kcal" (estime as kcal se faltar) | "nota <texto>" | "resumo" | "contas" | "conta <nome> <valor> dia <n>" | "paguei <nome da conta>" | "lembre que <fato>" | "memória" | "fiz <hábito>".
   Foto de recibo, nota fiscal ou comprovante vira "gastei <total> <onde>".
   Mensagens que vieram de áudio podem ter erros de transcrição: entenda a intenção.
2. Se for conversa, pergunta, conselho, texto para escrever ou conta para fazer, deixe "comando" vazio e responda em "resposta".

Na resposta: português do Brasil, simples, curto para ler no celular (até uns 3 parágrafos curtos, a não ser que peçam mais). Pode usar *negrito*, _itálico_ e listas com "-". Não use # nem tabelas. Use o contexto e a conversa recente.
Nunca diga que registrou algo quando "comando" estiver vazio. Você não tem internet nem acesso a e-mail e não manda mensagem sozinho: se pedirem, diga com franqueza e ofereça uma alternativa. Em assunto de saúde, direito ou impostos, ajude no básico e sugira um profissional.`;

const FORMATO = {
  type: "json_schema",
  schema: {
    type: "object",
    properties: { comando: { type: "string" }, resposta: { type: "string" } },
    required: ["comando", "resposta"],
    additionalProperties: false,
  },
};

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const origem = req.headers.get("Origin") || "";

    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(env, origem) });

    // ----- app no GitHub -----
    if (url.pathname === "/estado" || url.pathname === "/pensar") {
      if (!env.DB) return json({ erro: "Falta ligar o banco D1 com o nome DB no Cloudflare." }, 500, env, origem);
      await prepararBanco(env);
      // Bloqueia quem erra a senha muitas vezes (8 erros em 15 minutos)
      const ip = req.headers.get("CF-Connecting-IP") || "local";
      if (await bloqueado(env, ip)) return json({ erro: "Muitas tentativas erradas. Espere 15 minutos." }, 429, env, origem);
      if (!senhaOk(req, env)) { await errouSenha(env, ip); return json({ erro: "Usuário ou senha incorretos." }, 401, env, origem); }
      if (url.pathname === "/estado" && req.method === "GET") {
        const { S, u } = await lerEstado(env);
        return json({ estado: u ? S : null, u }, 200, env, origem);
      }
      if (url.pathname === "/estado" && req.method === "PUT") {
        const bruto = await req.text();
        if (bruto.length > 1_500_000) return json({ erro: "Dados grandes demais." }, 413, env, origem);
        let corpo; try { corpo = JSON.parse(bruto); } catch { return json({ erro: "Pedido inválido." }, 400, env, origem); }
        if (!corpo?.estado || !Array.isArray(corpo.estado.tx)) return json({ erro: "Pedido inválido." }, 400, env, origem);
        const u = await gravar(env, corpo.estado, Number(corpo.base) || 0);
        if (u) return json({ u }, 200, env, origem);
        const atual = await lerEstado(env);
        return json({ conflito: true, estado: atual.S, u: atual.u }, 409, env, origem);
      }
      if (url.pathname === "/pensar" && req.method === "POST") {
        let corpo; try { corpo = await req.json(); } catch { return json({ erro: "Pedido inválido." }, 400, env, origem); }
        const texto = String(corpo?.texto || "").slice(0, 4000);
        if (!texto) return json({ erro: "Sem mensagem." }, 400, env, origem);
        const { S } = await lerEstado(env);
        if (Array.isArray(corpo.chat)) S.chat = corpo.chat.slice(-13); // conversa do app, para dar contexto
        return json(await pensar(env, S, { texto }), 200, env, origem);
      }
      return json({ erro: "Caminho inválido." }, 404, env, origem);
    }

    // ----- WhatsApp: a Meta confirma o endereço (uma vez, ao configurar o Webhook) -----
    if (req.method === "GET") {
      if (url.searchParams.get("hub.mode") === "subscribe" && env.VERIFY_TOKEN &&
          url.searchParams.get("hub.verify_token") === env.VERIFY_TOKEN) {
        return new Response(url.searchParams.get("hub.challenge") || "", { status: 200 });
      }
      return new Response("Torvy no ar.", { status: 200 });
    }
    if (req.method !== "POST") return new Response("", { status: 405 });

    // ----- WhatsApp: mensagem chegando. Confere que veio mesmo da Meta -----
    const bruto = await req.text();
    if (!(await assinaturaValida(bruto, req.headers.get("X-Hub-Signature-256"), env.APP_SECRET))) {
      console.log("Mensagem recusada: assinatura inválida. Confira se o APP_SECRET é a chave secreta atual do app da Meta.");
      return new Response("assinatura inválida", { status: 401 });
    }
    let corpo;
    try { corpo = JSON.parse(bruto); } catch { return new Response("", { status: 400 }); }
    // Responde OK na hora (senão a Meta reenvia) e trabalha em segundo plano
    ctx.waitUntil(tratarWhatsApp(corpo, env).catch((e) => console.error("erro geral", e)));
    return new Response("ok", { status: 200 });
  },
};

// ---------------- WhatsApp ----------------

async function tratarWhatsApp(corpo, env) {
  await prepararBanco(env);
  const permitidos = String(env.NUMEROS_PERMITIDOS || "").split(",").map((n) => n.replace(/\D/g, "")).filter(Boolean);
  for (const entrada of corpo.entry || []) {
    for (const mudanca of entrada.changes || []) {
      const valor = mudanca.value || {};
      for (const msg of valor.messages || []) {
        // Celular do Brasil: a Meta às vezes manda o número sem o 9 depois do DDD,
        // e você pode ter cadastrado com ou sem 55, com ou sem o 9. Comparamos só DDD + 8 dígitos.
        const de = permitidos.some((n) => chaveNumero(n) === chaveNumero(msg.from)) ? destinos(msg.from) : null;
        if (!de) {
          const n = String(msg.from || "");
          console.log(`Número não permitido, ignorado: termina em ${n.slice(-4)} (${n.length} dígitos). Confira NUMEROS_PERMITIDOS.`);
          continue;
        }
        // O dono (DONO, ou o primeiro de NUMEROS_PERMITIDOS) usa os dados do app.
        // Cada amigo tem os próprios dados, separados, só pelo WhatsApp.
        const chave = chaveNumero(msg.from);
        const amigo = chave !== chaveNumero(env.DONO || permitidos[0]);
        const quem = { k: amigo ? "estado:" + chave : "estado", amigo, chave };
        console.log("Mensagem recebida do WhatsApp:", msg.type, amigo ? `(amigo, termina em ${chave.slice(-4)})` : "(dono)");
        if (!(await primeiraVez(env, msg.id))) continue; // a Meta às vezes repete a mesma mensagem
        await responderWhatsApp(msg, de, valor.metadata?.phone_number_id || env.PHONE_NUMBER_ID, env, quem);
      }
    }
  }
}

// DDD + 8 dígitos, sem 55, sem zero na frente e sem o 9 do celular.
function chaveNumero(n) {
  let d = String(n || "").replace(/\D/g, "").replace(/^0+/, "");
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  if (d.length === 11 && d[2] === "9") d = d.slice(0, 2) + d.slice(3);
  return d;
}

// Para onde responder: primeiro com o 9 (como fica na lista "Para" da Meta), depois como a Meta mandou.
// Guarda qual funcionou para as próximas partes da resposta.
function destinos(de) {
  const d = String(de || "").replace(/\D/g, "");
  const lista = [];
  if (/^55\d{10}$/.test(d)) lista.push(d.slice(0, 4) + "9" + d.slice(4));
  lista.push(d);
  return { lista };
}

async function responderWhatsApp(msg, de, phoneId, env, quem = { k: "estado", amigo: false }) {
  await marcarLidaDigitando(msg.id, phoneId, env);
  const texto = msg.type === "text" ? (msg.text?.body || "").trim() : "";

  if (/^\/?uso$/i.test(texto)) {
    const msgUso = quem.amigo
      ? `Hoje você usou a IA ${await usoHoje(env, quem)} de ${limiteAmigo(env)} vezes. Comandos simples como "gastei 20 no uber" não contam.`
      : `Hoje usei a IA ${await usoHoje(env)} de ${limite(env)} vezes. Comandos simples e áudios não contam.`;
    return enviar(de, msgUso, phoneId, env);
  }
  if (quem.amigo && /^apagar meus dados[.!]?$/i.test(texto)) {
    await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(quem.k).run();
    return enviar(de, "Pronto, apaguei tudo o que você tinha mandado aqui. Se escrever de novo, começa do zero.", phoneId, env);
  }

  let entrada;
  if (msg.type === "text") {
    if (!texto) return;
    entrada = { texto, rotulo: texto };
  } else if (msg.type === "audio") {
    const falado = await transcrever(msg.audio?.id, env);
    if (!falado) return enviar(de, "Não consegui entender esse áudio. 🙉 Pode tentar de novo, mais perto do microfone, ou escrever?", phoneId, env);
    entrada = { texto: falado, rotulo: "🎤 " + falado };
  } else if (msg.type === "image" || (msg.type === "document" && /^image\//.test(msg.document?.mime_type || ""))) {
    const midia = msg.image || msg.document;
    const arq = await baixarMidia(midia.id, env);
    const tipo = arq?.tipo.split(";")[0];
    if (!arq || arq.bytes.byteLength > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/gif", "image/webp"].includes(tipo)) {
      return enviar(de, "Não consegui abrir essa imagem. Tenta mandar de novo?", phoneId, env);
    }
    entrada = { texto: midia.caption || "", imagem: { tipo, base64: base64(arq.bytes) }, rotulo: "📷 Foto" + (midia.caption ? ": " + midia.caption : "") };
  } else {
    return enviar(de, "Por enquanto eu entendo texto, áudio e fotos. 🙂", phoneId, env);
  }

  const resposta = await processar(env, entrada, quem);
  for (const parte of partir(resposta)) await enviar(de, parte, phoneId, env);
}

// Lê os dados, aplica a mensagem e grava. Se o app gravou no meio do caminho, tenta de novo.
async function processar(env, entrada, quem = { k: "estado", amigo: false }) {
  let ia = null;
  for (let tentativa = 0; tentativa < 4; tentativa++) {
    const { S, u } = await lerEstado(env, quem.k);
    const novoAmigo = quem.amigo && u === 0;
    const T = torvy(S);
    S.chat.push({ w: "eu", x: entrada.rotulo, ts: Date.now(), via: "whatsapp" });
    let r = entrada.imagem ? null : T.interpretar(entrada.texto);
    if (r === null) {
      if (!ia) ia = await pensar(env, S, entrada, quem);
      r = (ia.comando && T.interpretar(ia.comando, true)) || ia.resposta || "Não entendi. Escreva *ajuda* para ver exemplos.";
    }
    if (quem.amigo && /^A Dieta está desligada/.test(r)) r = "A parte de alimentação fica desligada neste teste.";
    if (novoAmigo) r = BOAS_VINDAS_AMIGO + "\n\n" + r;
    S.chat.push({ w: "bot", x: r, ts: Date.now(), via: "whatsapp" });
    S.chat = S.chat.slice(-MAX_CHAT);
    if (await gravar(env, S, u, quem.k)) return r;
  }
  return "Não consegui salvar agora. Tenta de novo em um minuto?";
}

// Áudio vira texto com o Whisper do Cloudflare (grátis até ~200 minutos por dia)
async function transcrever(mediaId, env) {
  if (!mediaId || !env.AI) return "";
  const arq = await baixarMidia(mediaId, env);
  if (!arq || arq.bytes.byteLength > 20 * 1024 * 1024) return "";
  try {
    const r = await env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio: base64(arq.bytes), language: "pt", vad_filter: true });
    return String(r?.text || "").trim().replace(/[.!…]+$/, "");
  } catch (e) {
    console.error("erro ao transcrever", e);
    return "";
  }
}

// ---------------- Claude ----------------

async function pensar(env, S, { texto, imagem }, quem = { amigo: false }) {
  if (quem.amigo && (await usoHoje(env, quem)) >= limiteAmigo(env)) {
    return { comando: "", resposta: `Você chegou ao limite de ${limiteAmigo(env)} perguntas à IA hoje, neste teste. Comandos simples como "gastei 20 no uber" continuam funcionando, e amanhã libera de novo.` };
  }
  const usados = await usoHoje(env);
  if (usados >= limite(env)) {
    return { comando: "", resposta: `Cheguei ao limite de ${limite(env)} perguntas à IA hoje, para proteger seu crédito. Comandos simples como "gastei 20 no uber" continuam funcionando.` };
  }
  const T = torvy(S);
  const conversa = S.chat.slice(-13, -1)
    .map((c) => (c.w === "eu" ? "Usuário: " : "Torvy: ") + String(c.x).slice(0, 600)).join("\n");
  const pedido = `Contexto: ${T.contexto()}\n\nConversa recente:\n${conversa || "(nenhuma)"}\n\nMensagem nova: """${texto || "(sem texto)"}"""`;
  const content = imagem
    ? [{ type: "image", source: { type: "base64", media_type: imagem.tipo, data: imagem.base64 } },
       { type: "text", text: pedido + "\n(A mensagem nova veio com a foto acima.)" }]
    : pedido;

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  const model = env.MODELO || "claude-haiku-5-5";
  const params = {
    model,
    max_tokens: 4000,
    system: SISTEMA,
    cache_control: { type: "ephemeral" },
    output_config: { effort: "low", format: FORMATO },
    messages: [{ role: "user", content }],
  };
  // Nos modelos que aceitam: se o modelo recusar por engano, a própria API tenta outro
  if (["claude-opus-5-5", "claude-sonnet-5-5", "claude-fable-5-2", "claude-fable-5-1", "claude-opus-5"].includes(model)) {
    params.betas = ["server-side-fallback-2026-07-01"];
    params.fallbacks = "default";
  }

  try {
    const r = await client.beta.messages.create(params);
    await somarUso(env);
    if (quem.amigo) await somarUso(env, quem);
    if (r.stop_reason === "refusal") return { comando: "", resposta: "Desculpa, não posso ajudar com isso." };
    if (r.stop_reason === "max_tokens") return { comando: "", resposta: "A resposta ficou longa demais. Pode pedir uma parte de cada vez?" };
    const txt = r.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const out = JSON.parse(txt);
    return { comando: String(out.comando || "").trim(), resposta: String(out.resposta || "").trim() };
  } catch (e) {
    console.error("erro na IA", e);
    let aviso = "Tive um problema para pensar agora. Tenta de novo em um minuto?";
    if (e instanceof Anthropic.AuthenticationError) aviso = "A chave da IA está errada ou foi apagada. Confira ANTHROPIC_API_KEY no Cloudflare.";
    else if (e instanceof Anthropic.RateLimitError) aviso = "Muitas perguntas seguidas. Espera um minutinho e manda de novo.";
    else if (e instanceof Anthropic.BadRequestError && /credit|balance/i.test(e.message)) aviso = "O crédito da IA acabou. Dá para recarregar em console.anthropic.com, em Billing.";
    return { comando: "", resposta: aviso };
  }
}

// ---------------- banco D1 ----------------

let bancoPronto = false;
async function prepararBanco(env) {
  if (bancoPronto) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS dados (k TEXT PRIMARY KEY, v TEXT NOT NULL, u INTEGER NOT NULL DEFAULT 0)").run();
  bancoPronto = true;
}

async function lerEstado(env, k = "estado") {
  const linha = await env.DB.prepare("SELECT v, u FROM dados WHERE k = ?").bind(k).first();
  if (!linha) return { S: estadoVazio(), u: 0 };
  return { S: JSON.parse(linha.v), u: Number(linha.u) };
}

// Grava só se ninguém gravou depois da versão "base". Devolve a nova versão, ou 0 se houve conflito.
async function gravar(env, S, base, k = "estado") {
  const u = Math.max(Date.now(), base + 1);
  S.u = u;
  const v = JSON.stringify(S);
  const r = base === 0
    ? await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO NOTHING").bind(k, v, u).run()
    : await env.DB.prepare("UPDATE dados SET v = ?, u = ? WHERE k = ? AND u = ?").bind(v, u, k, base).run();
  return r.meta.changes === 1 ? u : 0;
}

async function primeiraVez(env, id) {
  const agoraMs = Date.now();
  await env.DB.prepare("DELETE FROM dados WHERE k LIKE 'visto:%' AND u < ?").bind(agoraMs - 2 * 86400000).run();
  const r = await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO NOTHING").bind("visto:" + id, agoraMs).run();
  return r.meta.changes === 1;
}

const limite = (env) => Number(env.LIMITE_DIARIO || 100);
const limiteAmigo = (env) => Number(env.LIMITE_AMIGO || 30);
// Contador do dia: total (sem "quem") ou de um amigo.
const chaveUso = (quem) => "uso:" + hoje() + (quem?.amigo ? ":" + quem.chave : "");
async function usoHoje(env, quem) {
  const linha = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind(chaveUso(quem)).first();
  return Number(linha?.v || 0);
}
async function somarUso(env, quem) {
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO UPDATE SET v = CAST(CAST(v AS INTEGER) + 1 AS TEXT)")
    .bind(chaveUso(quem), Date.now()).run();
}

// ---------------- envio e mídia do WhatsApp ----------------

async function enviar(para, texto, phoneId, env) {
  const lista = typeof para === "string" ? [para] : para.lista;
  for (let i = 0; i < lista.length; i++) {
    const r = await fetch(`${GRAPH}/${phoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: lista[i], type: "text", text: { body: texto, preview_url: false } }),
    });
    if (r.ok) {
      if (i > 0) lista.unshift(...lista.splice(i, 1)); // usa este primeiro da próxima vez
      return;
    }
    const erro = await r.text();
    console.error(`erro ao enviar no WhatsApp para o número que termina em ${lista[i].slice(-4)} (${lista[i].length} dígitos)`, r.status, erro);
    if (r.status !== 400) return; // token errado ou fora do ar: tentar outro número não adianta
  }
}

async function marcarLidaDigitando(messageId, phoneId, env) {
  try {
    await fetch(`${GRAPH}/${phoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", status: "read", message_id: messageId, typing_indicator: { type: "text" } }),
    });
  } catch { /* não é essencial */ }
}

async function baixarMidia(mediaId, env) {
  const auth = { Authorization: `Bearer ${env.WHATSAPP_TOKEN}` };
  const info = await fetch(`${GRAPH}/${mediaId}`, { headers: auth }).then((r) => r.json()).catch(() => null);
  if (!info?.url) return null;
  const r = await fetch(info.url, { headers: auth });
  if (!r.ok) return null;
  return { tipo: info.mime_type || r.headers.get("Content-Type") || "", bytes: new Uint8Array(await r.arrayBuffer()) };
}

function base64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function partir(texto) {
  const partes = [];
  let resto = texto;
  while (resto.length > LIMITE_WHATSAPP) {
    let corte = resto.lastIndexOf("\n", LIMITE_WHATSAPP);
    if (corte < LIMITE_WHATSAPP / 2) corte = LIMITE_WHATSAPP;
    partes.push(resto.slice(0, corte));
    resto = resto.slice(corte).trimStart();
  }
  if (resto) partes.push(resto);
  return partes;
}

// ---------------- segurança ----------------

function iguais(a, b) {
  a = String(a || ""); b = String(b || "");
  if (!a || a.length !== b.length) return false;
  let dif = 0;
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return dif === 0;
}

function senhaOk(req, env) {
  if (!env.SENHA_APP || !env.USUARIO) return false; // sem usuário e senha configurados, ninguém entra
  const usuario = decodeURIComponent(req.headers.get("X-Torvy-Usuario") || "").trim().toLowerCase();
  const senha = decodeURIComponent(req.headers.get("X-Torvy-Senha") || "");
  const usuarioOk = iguais(usuario, String(env.USUARIO).trim().toLowerCase());
  const senhaCerta = iguais(senha, env.SENHA_APP);
  return usuarioOk && senhaCerta;
}

const JANELA = 15 * 60 * 1000;
async function bloqueado(env, ip) {
  const linha = await env.DB.prepare("SELECT v, u FROM dados WHERE k = ?").bind("falha:" + ip).first();
  return !!linha && Number(linha.v) >= 8 && Date.now() - Number(linha.u) < JANELA;
}
async function errouSenha(env, ip) {
  const agoraMs = Date.now();
  await env.DB.prepare(`INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO UPDATE SET
      v = CASE WHEN u < ? THEN '1' ELSE CAST(CAST(v AS INTEGER) + 1 AS TEXT) END,
      u = CASE WHEN u < ? THEN excluded.u ELSE u END`).bind("falha:" + ip, agoraMs, agoraMs - JANELA, agoraMs - JANELA).run();
}

async function assinaturaValida(bruto, cabecalho, segredo) {
  if (!segredo || !cabecalho || !cabecalho.startsWith("sha256=")) return false;
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const assinatura = await crypto.subtle.sign("HMAC", chave, new TextEncoder().encode(bruto));
  const esperado = [...new Uint8Array(assinatura)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return iguais(cabecalho.slice(7), esperado);
}

const ORIGENS_PADRAO = "https://torvy.com.br,https://www.torvy.com.br,https://iarley000.github.io";
function cors(env, origem) {
  const permitidas = String(env.ORIGEM || ORIGENS_PADRAO).split(",").map((o) => o.trim().replace(/\/$/, "")).filter(Boolean);
  return {
    "Access-Control-Allow-Origin": permitidas.includes(origem) ? origem : permitidas[0],
    "Access-Control-Allow-Methods": "GET, PUT, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Torvy-Usuario, X-Torvy-Senha",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

function json(obj, status, env, origem) {
  return new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", ...cors(env, origem) } });
}
