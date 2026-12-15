// Despertador dos avisos: em vez de alguém chamar o servidor a cada minuto (Cron do Cloudflare, cron-job.org),
// o Torvy marca no QStash (Upstash) a hora exata do próximo aviso. Na hora, o QStash chama /despertar, o servidor
// manda o que venceu (WhatsApp, notificação do app e Pushover) e marca o próximo. Grátis até 1.000 chamadas por dia.
// Precisa só do segredo QSTASH_TOKEN no Cloudflare. Sem ele, nada aqui roda e o Cron/carona continuam como antes.

const BR = 3 * 3600000; // Brasília = UTC-3
const hm = (x) => { const m = String(x || "").match(/^(\d{1,2}):(\d{2})$/); return m ? +m[1] * 60 + +m[2] : null; };
// ms (UTC) de um dia AAAA-MM-DD + minutos do dia em Brasília
const msDe = (dia, min) => Date.parse(dia + "T00:00:00Z") + min * 60000 + BR;
const diaBr = (ms) => new Date(ms - BR).toISOString().slice(0, 10);

// Próximo momento em que vencidos() terá algo para mandar a esta pessoa (até 7 dias), ou 0
export function proximoAviso(S, agoraMs = Date.now()) {
  const cfg = S?.cfg || {}, notif = cfg.notif || {}, tipos = notif.tipos || {};
  if (notif.ligado === false) return 0;
  let melhor = 0; const ver = (t) => { if (t > agoraMs + 20000 && t < agoraMs + 7 * 86400000 && (!melhor || t < melhor)) melhor = t; };
  for (let i = 0; i < 8; i++) {
    const dia = diaBr(agoraMs + i * 86400000), dow = new Date(dia + "T12:00:00Z").getUTCDay();
    for (const x of S.lembretes || []) {
      if (x.on === false || tipos[x.tipo || "outro"] === false) continue;
      const m = hm(x.h); if (m === null) continue;
      if (x.dias?.length ? x.dias.includes(dow) : x.d === dia) ver(msDe(dia, m));
    }
  }
  const antes = Math.min(240, Math.max(0, Number.isFinite(+notif.antes) ? +notif.antes : 30));
  if (tipos.agenda !== false) for (const e of S.ev || []) {
    const m = hm(e.h); if (m === null || !/^\d{4}-\d{2}-\d{2}$/.test(String(e.d || ""))) continue;
    ver(msDe(e.d, m)); if (antes) ver(msDe(e.d, m - antes));
  }
  const rz = S.cfg?.relZap; if (rz && rz.on !== false && hm(rz.h) !== null) for (let i = 0; i < 2; i++) ver(msDe(diaBr(agoraMs + i * 86400000), hm(rz.h)));
  if (tipos.contas !== false && (S.contas || []).length) {
    const m = hm(notif.horaContas || "09:00") ?? 540;
    for (let i = 0; i < 2; i++) ver(msDe(diaBr(agoraMs + i * 86400000), m));
  }
  return melhor;
}

const assinaturaLink = async (env, minuto) => {
  const dados = new TextEncoder().encode("torvy-despertar|" + minuto + "|" + (env.CHAVE_MESTRA || env.APP_SECRET || env.SENHA_APP || ""));
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", dados))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
};
export async function linkValido(env, minuto, s) { return /^\d{6,10}$/.test(String(minuto)) && !!s && (await assinaturaLink(env, minuto)) === s; }

// Marca no QStash a chamada do minuto do próximo aviso. Um minuto marcado serve para todo mundo (o agendador roda para todos).
export async function marcarDespertador(env, S, base, agoraMs = Date.now()) {
  if (!env.QSTASH_TOKEN || !env.DB) return "desligado";
  if (!base) base = (await env.DB.prepare("SELECT v FROM dados WHERE k = 'desp:base'").first().catch(() => null))?.v || "";
  if (!/^https:\/\//.test(base)) return "sem endereço";
  const t = proximoAviso(S, agoraMs); if (!t) return "nada para avisar";
  return marcarMinuto(env, base, t);
}
// Marca uma chamada do agendador num horário exato (também usado para continuar no minuto seguinte quando há muito para mandar)
export async function marcarMinuto(env, base, t) {
  if (!env.QSTASH_TOKEN || !env.DB) return "desligado";
  if (!base) base = (await env.DB.prepare("SELECT v FROM dados WHERE k = 'desp:base'").first().catch(() => null))?.v || "";
  if (!/^https:\/\//.test(base)) return "sem endereço";
  const minuto = Math.floor(t / 60000);
  const r = await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, 'marcado', ?) ON CONFLICT(k) DO NOTHING").bind("desp:" + minuto, t + 86400000).run().catch(() => null);
  if (!(r?.meta?.changes > 0)) return "já marcado";
  const destino = `${base.replace(/\/$/, "")}/despertar?m=${minuto}&s=${await assinaturaLink(env, minuto)}`;
  try {
    const resp = await fetch(`${String(env.QSTASH_URL || "https://qstash.upstash.io").replace(/\/$/, "")}/v2/publish/${destino}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${String(env.QSTASH_TOKEN).trim()}`, "Upstash-Not-Before": String(Math.floor(minuto * 60) + 2), "Upstash-Retries": "2", "Content-Type": "text/plain" },
      body: "torvy",
    });
    const ok = resp.ok;
    await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES ('desp:status', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind(ok ? "ok" : "erro " + resp.status, Date.now()).run().catch(() => {});
    if (!ok) { await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("desp:" + minuto).run().catch(() => {}); return "erro " + resp.status; }
    return "marcado " + new Date(t - BR).toISOString().slice(5, 16).replace("T", " ");
  } catch (e) {
    await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("desp:" + minuto).run().catch(() => {});
    return "erro rede";
  }
}
// Depois de cada volta: marca o próximo de cada pessoa e limpa marcações velhas
export async function marcarTodos(env, lerEstado, base) {
  if (!env.QSTASH_TOKEN || !env.DB) return;
  await env.DB.prepare("DELETE FROM dados WHERE k >= 'desp:0' AND k < 'desp:A' AND u < ?").bind(Date.now()).run().catch(() => {});
  const r = await env.DB.prepare("SELECT k FROM dados WHERE k = 'estado' OR (k >= 'estado:' AND k < 'estado;')").all().catch(() => ({ results: [] }));
  for (const { k } of r.results || []) { try { const { S } = await lerEstado(env, k); await marcarDespertador(env, S, base); } catch (e) { console.error("despertador", k, e?.message); } }
}

// ---------- Pushover: notificação forte no iPhone e no Android (app pago uma vez, US$ 4,99 por plataforma) ----------
export const CHAVE_PUSHOVER = /^[A-Za-z0-9]{30}$/;
export async function enviarPushover(env, chave, titulo, texto, forte = false) {
  if (!env.PUSHOVER_TOKEN) return "sem PUSHOVER_TOKEN";
  if (!CHAVE_PUSHOVER.test(String(chave || ""))) return "sem chave";
  const corpo = new URLSearchParams({ token: String(env.PUSHOVER_TOKEN).trim(), user: chave, title: titulo, message: String(texto).slice(0, 1000), priority: forte ? "2" : "1", sound: forte ? "persistent" : "pushover", ...(forte ? { retry: "60", expire: "900" } : {}) });
  try {
    const r = await fetch("https://api.pushover.net/1/messages.json", { method: "POST", body: corpo });
    if (r.ok) return "ok";
    const j = await r.json().catch(() => ({}));
    return /user key is invalid|user identifier/i.test(JSON.stringify(j.errors || "")) ? "chave inválida" : "erro " + r.status;
  } catch { return "erro rede"; }
}
