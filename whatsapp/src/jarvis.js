// Jarvis: painel de administrador do Torvy, só do dono.
// Guarda um registro técnico (log) do que acontece no servidor e resume para o painel.
//
// LGPD: o log NUNCA guarda o conteúdo das mensagens, perguntas, respostas, valores ou dados das pessoas.
// Guarda só: quando, o tipo do evento, quem (dono ou "convidado …1234"), se deu certo, quanto tempo levou
// e um código de erro técnico. Tudo é apagado sozinho depois de 30 dias.

const DIA = 86400000;
export const DIAS_LOG = 30;

let logsProntos = false;
export async function prepararLogs(env) {
  if (logsProntos || !env.DB) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS logs (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, tipo TEXT NOT NULL, quem TEXT NOT NULL DEFAULT '', ok INTEGER NOT NULL DEFAULT 1, ms INTEGER, cod TEXT NOT NULL DEFAULT '', det TEXT NOT NULL DEFAULT '')").run();
  await env.DB.prepare("CREATE INDEX IF NOT EXISTS logs_ts ON logs (ts)").run();
  logsProntos = true;
}

// Quem, sem expor o número: "dono", "convidado …1234" ou vazio
export function rotuloQuem(quem) {
  if (!quem) return "";
  if (typeof quem === "string") return quem;
  return quem.amigo ? "convidado …" + String(quem.chave || "").slice(-4) : "dono";
}
// Detalhe técnico curto, sem chave e sem número de telefone
export function limparDet(t) {
  return String(t ?? "").replace(/sk-ant-[\w-]+/g, "sk-ant-…").replace(/(EAA|IGAA)[\w-]{10,}/g, "$1…").replace(/re_[\w]{10,}/g, "re_…")
    .replace(/\d{6,}/g, (d) => "…" + d.slice(-4)).replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "(e-mail)").replace(/\s+/g, " ").trim().slice(0, 200);
}

// Grava um evento. Nunca derruba o pedido: se o log falhar, segue a vida.
export async function registrar(env, tipo, info = {}) {
  if (!env?.DB) return;
  try {
    await prepararLogs(env);
    await env.DB.prepare("INSERT INTO logs (ts, tipo, quem, ok, ms, cod, det) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(Date.now(), String(tipo).slice(0, 20), rotuloQuem(info.quem).slice(0, 40), info.ok === false ? 0 : 1,
        Number.isFinite(info.ms) ? Math.round(info.ms) : null, String(info.cod ?? "").slice(0, 40), limparDet(info.det)).run();
  } catch (e) { console.log("log não gravado", e?.message); }
}

export async function limparLogsVelhos(env, agoraMs = Date.now()) {
  if (!env?.DB) return;
  await prepararLogs(env);
  await env.DB.prepare("DELETE FROM logs WHERE ts < ?").bind(agoraMs - DIAS_LOG * DIA).run();
}

// ---------------- explicar erros em linguagem simples ----------------
const NOMES = { login: "Entrada no app", jarvis: "Entrada no Jarvis", entrar: "Link de entrada do WhatsApp", convite: "Convites", whatsapp: "Mensagens do WhatsApp",
  ia: "IA (Claude)", audio: "Áudio (Whisper)", envio: "Envio pelo WhatsApp", email: "E-mail (Resend)", erro: "Erro do servidor", seguranca: "Segurança", lembrete: "Lembretes", pluggy: "Open Finance", agente: "Agente do Jarvis", redes: "Instagram" };
export const nomeTipo = (t) => NOMES[t] || t;

export function explicar(tipo, cod, det = "") {
  const c = String(cod || ""), d = String(det || "");
  if (tipo === "ia" || tipo === "agente") {
    if (c === "tempo") return ["A IA demorou demais para responder.", "Normalmente passa sozinho. Se repetir muito, mande \"diagnóstico\" no WhatsApp e veja o status em status.anthropic.com."];
    if (c === "401") return ["A chave da IA está errada ou foi apagada.", "Crie uma chave nova no console da Anthropic e troque ANTHROPIC_API_KEY no Cloudflare."];
    if (c === "429") return ["Muitas perguntas seguidas: a Anthropic segurou por alguns segundos.", "Nada a fazer se for raro. Se for sempre, aumente o limite de uso no console da Anthropic."];
    if (c === "400" && /credit|balance/i.test(d)) return ["O crédito da IA acabou.", "Recarregue em platform.claude.com, em Billing."];
    if (c === "400") return ["A IA recusou o pedido (formato inválido).", "Mande \"diagnóstico\" no WhatsApp. Se continuar, me mande o código e o horário."];
    if (/^5\d\d$/.test(c) || c === "529") return ["A Anthropic estava instável.", "Passa sozinho. Veja status.anthropic.com."];
    if (c === "formato") return ["A IA respondeu fora do formato esperado.", "O Torvy já tenta de novo sozinho. Se repetir muito, me avise."];
    if (c === "limite") return ["Chegou ao limite diário de perguntas à IA.", "Libera amanhã. Para mudar, ajuste LIMITE_DIARIO ou LIMITE_AMIGO no Cloudflare."];
    if (c === "sem-chave") return ["Falta a chave da IA no Cloudflare.", "Coloque ANTHROPIC_API_KEY em Settings > Variables and Secrets do Worker."];
    if (c === "rede") return ["Falhou a conexão com a IA.", "Normalmente passa sozinho."];
  }
  if (tipo === "envio") {
    if (c === "131047" || /24 ?h|re-engagement/i.test(d)) return ["Passaram 24 horas sem mensagem da pessoa: a Meta não deixa responder fora dessa janela.", "Peça para a pessoa mandar uma mensagem; lembretes caem na notificação do app."];
    if (c === "131030" || /recipient.*allowed|not in allowed list/i.test(d)) return ["O número não está na lista \"Para\" do número de teste da Meta.", "Adicione o número em Meta > WhatsApp > Configuração da API > Para."];
    if (c === "190" || c === "401" || /token/i.test(d)) return ["O token do WhatsApp venceu ou está errado.", "Gere de novo o token do usuário do sistema na Meta e troque WHATSAPP_TOKEN no Cloudflare."];
    if (c === "131056") return ["Mensagens demais para o mesmo número em pouco tempo.", "Passa sozinho em alguns minutos."];
    if (c === "100") return ["A Meta recusou a mensagem (parâmetro inválido).", "Confira PHONE_NUMBER_ID no Cloudflare."];
    return ["A Meta não aceitou a mensagem.", "Veja o código do erro na documentação do WhatsApp Cloud API ou me mande o horário."];
  }
  if (tipo === "whatsapp") {
    if (c === "nao-permitido") return ["Um número que não está na lista mandou mensagem e foi ignorado.", "Se for alguém que você quer liberar, adicione em Convidados aqui no Jarvis. Se não conhece, não precisa fazer nada."];
    return ["Uma mensagem do WhatsApp deu erro no meio do caminho.", "Peça para a pessoa mandar de novo. Se repetir, pergunte ao agente aqui embaixo com o horário."];
  }
  if (tipo === "audio") return ["Não deu para entender um áudio.", c === "sem-ai" ? "Ligue o Workers AI com o nome AI no Worker." : "Normalmente é áudio muito baixo, longo ou com barulho. Nada a fazer."];
  if (tipo === "login" || tipo === "jarvis" || tipo === "entrar") return ["Alguém errou usuário, senha ou usou um link vencido.", "Se não foi você e repetir muito, troque SENHA_APP no Cloudflare. Depois de 8 erros o endereço fica bloqueado 15 minutos."];
  if (tipo === "seguranca") return ["Um endereço foi bloqueado por errar a senha muitas vezes.", "Se não foi você, tudo certo: o bloqueio funcionou. Se foi você, espere 15 minutos."];
  if (tipo === "email") return ["Um e-mail não saiu pelo Resend.", "Confira RESEND_API_KEY e se o domínio torvy.com.br está verificado no Resend."];
  if (tipo === "erro") return ["O servidor teve um erro inesperado.", /CHAVE/.test(d) ? "A CHAVE_MESTRA mudou: coloque a antiga em CHAVE_ANTIGA (veja SEGURANCA.md)." : "Me mande o horário e o caminho que aparece no detalhe."];
  if (tipo === "lembrete") return ["Um lembrete não saiu.", "Confira se o Cron de 5 minutos está ligado no Worker (Settings > Triggers)."];
  if (tipo === "redes") return ["Não deu para ler o Instagram.", "O token do Instagram pode ter vencido (dura 60 dias). Gere outro e troque IG_TOKEN no Cloudflare."];
  return ["Algo falhou.", "Me mande o horário e o código."];
}

// ---------------- resumo para o painel ----------------
export async function resumo(env, extra = {}) {
  await prepararLogs(env);
  const agora = Date.now(), d1 = agora - DIA, d7 = agora - 7 * DIA;
  const grupo = async (desde) => {
    const { results } = await env.DB.prepare("SELECT tipo, ok, COUNT(*) AS n, AVG(ms) AS ms FROM logs WHERE ts > ? GROUP BY tipo, ok").bind(desde).all();
    const o = {};
    for (const r of results || []) { const x = (o[r.tipo] ||= { ok: 0, falha: 0, ms: null }); if (r.ok) { x.ok = r.n; x.ms = r.ms == null ? null : Math.round(r.ms); } else x.falha = r.n; }
    return o;
  };
  const [h24, s7] = await Promise.all([grupo(d1), grupo(d7)]);
  // Por dia (horário de Brasília), últimos 7 dias
  const { results: porDia } = await env.DB.prepare("SELECT CAST((ts - 10800000) / 86400000 AS INTEGER) AS d, tipo, SUM(CASE WHEN ok = 1 THEN 1 ELSE 0 END) AS ok, SUM(CASE WHEN ok = 0 THEN 1 ELSE 0 END) AS falha FROM logs WHERE ts > ? GROUP BY d, tipo").bind(d7).all();
  const dias = [];
  for (let i = 6; i >= 0; i--) {
    const d = Math.floor((agora - 10800000) / DIA) - i;
    const linhas = (porDia || []).filter((r) => r.d === d);
    const soma = (t, c) => linhas.filter((r) => r.tipo === t).reduce((a, r) => a + r[c], 0);
    dias.push({ dia: new Date(d * DIA).toISOString().slice(0, 10), mensagens: soma("whatsapp", "ok") + soma("whatsapp", "falha"), ia: soma("ia", "ok"), erros: linhas.reduce((a, r) => a + r.falha, 0) });
  }
  return { agora, h24, s7, dias, erros: await errosAgrupados(env, d7), ...extra };
}

export async function errosAgrupados(env, desde) {
  await prepararLogs(env);
  const { results } = await env.DB.prepare("SELECT tipo, cod, COUNT(*) AS n, MAX(ts) AS ult, MAX(det) AS det FROM logs WHERE ok = 0 AND ts > ? GROUP BY tipo, cod ORDER BY ult DESC LIMIT 30").bind(desde).all();
  return (results || []).map((r) => { const [frase, como] = explicar(r.tipo, r.cod, r.det); return { tipo: r.tipo, area: nomeTipo(r.tipo), cod: r.cod, n: r.n, ult: r.ult, det: r.det, frase, como }; });
}

export async function listarLogs(env, { tipo = "", falhas = false, antes = 0, n = 100 } = {}) {
  await prepararLogs(env);
  n = Math.max(1, Math.min(200, Number(n) || 100));
  const { results } = await env.DB.prepare("SELECT id, ts, tipo, quem, ok, ms, cod, det FROM logs WHERE (? = '' OR tipo = ?) AND (? = 0 OR ok = 0) AND (? = 0 OR id < ?) ORDER BY id DESC LIMIT ?")
    .bind(String(tipo), String(tipo), falhas ? 1 : 0, Number(antes) || 0, Number(antes) || 0, n).all();
  return (results || []).map((r) => ({ ...r, area: nomeTipo(r.tipo), ...(r.ok ? {} : { frase: explicar(r.tipo, r.cod, r.det)[0] }) }));
}

// Texto curto com os logs para o agente ler (sem conteúdo de ninguém)
export async function contextoAgente(env, info) {
  const r = await resumo(env);
  const ultimos = await listarLogs(env, { n: 120 });
  const hora = (ts) => new Date(ts - 3 * 3600000).toISOString().slice(5, 16).replace("T", " ");
  const linhas = [];
  linhas.push("Agora (Brasília): " + hora(Date.now()));
  linhas.push("Configuração: " + Object.entries(info.config || {}).map(([k, v]) => `${k}=${v}`).join(", "));
  linhas.push(`Uso da IA hoje: ${info.usoHoje}/${info.limite}. Convidados: ${info.convidados}.`);
  if (info.ultimoErroIA) linhas.push("Último erro guardado da IA: " + info.ultimoErroIA);
  linhas.push("\nÚltimas 24 h por área (ok/falha/tempo médio ms): " + Object.entries(r.h24).map(([t, x]) => `${nomeTipo(t)} ${x.ok}/${x.falha}${x.ms ? "/" + x.ms : ""}`).join("; "));
  linhas.push("Últimos 7 dias por dia: " + r.dias.map((d) => `${d.dia.slice(5)} msgs ${d.mensagens}, ia ${d.ia}, erros ${d.erros}`).join("; "));
  linhas.push("\nErros dos últimos 7 dias, agrupados:\n" + (r.erros.map((e) => `- ${e.area} código ${e.cod || "-"}: ${e.n}x, último ${hora(e.ult)}. ${e.frase} Detalhe: ${e.det || "-"}`).join("\n") || "nenhum"));
  linhas.push("\nÚltimos eventos (mais novo primeiro):\n" + ultimos.map((l) => `${hora(l.ts)} ${l.tipo} ${l.quem || "-"} ${l.ok ? "ok" : "FALHA"}${l.ms != null ? " " + l.ms + "ms" : ""}${l.cod ? " cod " + l.cod : ""}${l.det ? " (" + l.det + ")" : ""}`).join("\n"));
  return linhas.join("\n");
}

export const SISTEMA_AGENTE = `Você é o Jarvis, o agente de suporte técnico do Torvy, falando só com o dono e desenvolvedor (Iarley).
O Torvy é um app pessoal: site estático no GitHub Pages (torvy.com.br), servidor num Cloudflare Worker chamado "torvy" com banco D1, WhatsApp pela API oficial da Meta, IA Claude da Anthropic, áudio pelo Whisper do Workers AI, e-mails pelo Resend.
Você recebe um resumo técnico dos registros (logs) do servidor. Os logs não têm conteúdo de mensagens das pessoas, por causa da LGPD; nunca peça nem invente esse conteúdo.
Responda em português do Brasil, simples, para quem não é técnico:
1. Primeiro a resposta direta (o que aconteceu, quando, quantas vezes).
2. A causa mais provável, dizendo se é certeza ou suposição.
3. O que fazer, em passos curtos e numerados, dizendo onde clicar (Cloudflare, Meta, Anthropic, GitHub, Resend). Se não precisa fazer nada, diga.
Nunca peça para colar chaves ou senhas no chat. Não invente números que não estão no resumo. Se faltar informação, diga qual e como conseguir (por exemplo: mandar "diagnóstico" no WhatsApp, ou abrir Cloudflare > Workers > torvy > Logs).
Seja curto: até uns 12 linhas, a não ser que peçam detalhes. Pode usar listas com "-" e números. Não use tabelas.`;

// ---------------- Instagram (opcional, grátis) ----------------
// Precisa de IG_TOKEN (Secret): token da "API do Instagram com login do Instagram", gerado no painel do app da Meta.
// O token dura 60 dias; o Jarvis renova sozinho e guarda o renovado no banco (criptografado).
const IG = "https://graph.instagram.com";
export async function tokenInstagram(env, abrir) {
  const linha = await env.DB.prepare("SELECT v, u FROM dados WHERE k = 'ig:token'").first().catch(() => null);
  if (linha) { try { const x = JSON.parse(await abrir(env, "ig|token", linha.v)); if (x.t && x.de === (await resumoCurto(env.IG_TOKEN))) return { t: x.t, ts: Number(linha.u) }; } catch { /* usa o do Cloudflare */ } }
  return env.IG_TOKEN ? { t: String(env.IG_TOKEN).trim(), ts: 0 } : null;
}
async function resumoCurto(t) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(t || "").trim()));
  return [...new Uint8Array(h)].slice(0, 6).map((b) => b.toString(16).padStart(2, "0")).join("");
}
export async function renovarInstagram(env, abrir, fechar, buscar) {
  if (!env.IG_TOKEN || !env.DB) return;
  const tk = await tokenInstagram(env, abrir);
  if (!tk || Date.now() - tk.ts < 7 * DIA) return; // renova no máximo uma vez por semana
  const r = await buscar(`${IG}/refresh_access_token?grant_type=ig_refresh_token&access_token=${encodeURIComponent(tk.t)}`);
  if (!r.ok) { await registrar(env, "redes", { ok: false, cod: String(r.status), det: "renovar token" }); return; }
  const j = await r.json();
  if (!j.access_token) return;
  const v = await fechar(env, "ig|token", JSON.stringify({ t: j.access_token, de: await resumoCurto(env.IG_TOKEN) }));
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES ('ig:token', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind(v, Date.now()).run();
}
export async function redes(env, abrir, buscar, forcar = false) {
  const out = { instagram: { ligado: !!env.IG_TOKEN }, tiktok: { ligado: false } };
  if (!env.IG_TOKEN) return out;
  // Guarda por 30 minutos: abrir o painel muitas vezes não gasta o limite da Meta
  const cache = await env.DB.prepare("SELECT v, u FROM dados WHERE k = 'ig:cache'").first().catch(() => null);
  if (cache && !forcar && Date.now() - Number(cache.u) < 30 * 60000) { try { return { ...out, instagram: { ligado: true, ...JSON.parse(cache.v), cache: true } }; } catch { /* busca de novo */ } }
  const tk = await tokenInstagram(env, abrir);
  try {
    const r = await buscar(`${IG}/v24.0/me?fields=user_id,username,name,followers_count,follows_count,media_count&access_token=${encodeURIComponent(tk.t)}`);
    const j = await r.json();
    if (!r.ok || j.error) throw Object.assign(new Error(j?.error?.message || "erro " + r.status), { cod: String(j?.error?.code || r.status) });
    const ig = { usuario: j.username, nome: j.name || "", seguidores: j.followers_count, seguindo: j.follows_count, posts: j.media_count, ts: Date.now() };
    // Métricas da conta dos últimos 7 dias (só contas profissionais; se não der, fica só o básico)
    try {
      const desde = Math.floor((Date.now() - 7 * DIA) / 1000), ate = Math.floor(Date.now() / 1000);
      const ri = await buscar(`${IG}/v24.0/me/insights?metric=reach,views,accounts_engaged,total_interactions,follows_and_unfollows&period=day&metric_type=total_value&since=${desde}&until=${ate}&access_token=${encodeURIComponent(tk.t)}`);
      const ji = await ri.json();
      if (ri.ok && Array.isArray(ji.data)) {
        ig.metricas = {};
        for (const m of ji.data) ig.metricas[m.name] = m.total_value?.value ?? (Array.isArray(m.total_value?.breakdowns) ? m.total_value.breakdowns : null);
      }
    } catch { /* sem métricas */ }
    await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES ('ig:cache', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind(JSON.stringify(ig), Date.now()).run();
    // Guarda só o número de seguidores por dia, para o gráfico de crescimento
    const dia = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
    await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind("ig:seg:" + dia, String(ig.seguidores ?? ""), Date.now()).run();
    return { ...out, instagram: { ligado: true, ...ig } };
  } catch (e) {
    await registrar(env, "redes", { ok: false, cod: e.cod || "rede", det: e.message });
    return { ...out, instagram: { ligado: true, erro: explicar("redes")[1] } };
  }
}
export async function historicoSeguidores(env) {
  const { results } = await env.DB.prepare("SELECT k, v FROM dados WHERE k >= 'ig:seg:' AND k < 'ig:seg;' ORDER BY k DESC LIMIT 30").all().catch(() => ({ results: [] }));
  return (results || []).reverse().map((r) => ({ dia: r.k.slice(7), n: Number(r.v) || 0 }));
}
