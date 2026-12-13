// Plugin opcional "Open Finance (Meu Pluggy)", só para uso pessoal.
// Cada pessoa usa a PRÓPRIA conta Meu Pluggy e o próprio Client ID / Client Secret.
// As chaves ficam no banco D1, criptografadas (AES-GCM) com uma chave tirada do APP_SECRET;
// nunca voltam para o app. O Torvy só lê contas e transações; não move dinheiro.
import { guessCat } from "./torvy.js";

const API = "https://api.pluggy.ai";
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u8) => btoa(String.fromCharCode(...u8));
const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function chave(env) {
  const bruto = await crypto.subtle.digest("SHA-256", enc.encode(String(env.APP_SECRET || env.SENHA_APP || "") + "|torvy-pluggy"));
  return crypto.subtle.importKey("raw", bruto, "AES-GCM", false, ["encrypt", "decrypt"]);
}
async function cifrar(env, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await chave(env), enc.encode(JSON.stringify(obj))));
  return b64(iv) + "." + b64(c);
}
async function decifrar(env, s) {
  const [iv, c] = String(s).split(".");
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(iv) }, await chave(env), deB64(c))));
}

async function chamar(caminho, apiKey, init = {}) {
  const r = await fetch(API + caminho, { ...init, headers: { "Content-Type": "application/json", ...(apiKey ? { "X-API-KEY": apiKey } : {}), ...(init.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.message || "Erro " + r.status), { status: r.status });
  return j;
}
const entrarPluggy = async (c) => (await chamar("/auth", null, { method: "POST", body: JSON.stringify({ clientId: c.clientId, clientSecret: c.clientSecret }) })).apiKey;

const linhaDe = (env, k) => env.DB.prepare("SELECT v, u FROM dados WHERE k = ?").bind("pluggy:" + k).first();

// Situação, sem mostrar as chaves
export async function statusPluggy(env, k) {
  const l = await linhaDe(env, k);
  if (!l) return { ligado: false };
  const c = await decifrar(env, l.v).catch(() => null);
  return { ligado: !!c, ultima: c?.ultima || 0, contas: c?.contas || 0, importadas: c?.importadas || 0, erro: c?.erro || "" };
}

// Confere as chaves com o Pluggy e guarda criptografado
export async function salvarPluggy(env, k, corpo) {
  const ids = String(corpo?.itemId || "").split(/[\s,;]+/).map((x) => x.trim()).filter((x) => /^[\w-]{8,64}$/.test(x)).slice(0, 5);
  const c = { clientId: String(corpo?.clientId || "").trim().slice(0, 100), clientSecret: String(corpo?.clientSecret || "").trim().slice(0, 200), itens: ids };
  if (!c.clientId || !c.clientSecret || !ids.length) return { erro: "Preencha o Client ID, o Client Secret e pelo menos um Item ID." };
  let apiKey;
  try { apiKey = await entrarPluggy(c); } catch { return { erro: "O Pluggy recusou o Client ID ou o Client Secret. Confira e cole de novo." }; }
  try { for (const id of ids) await chamar("/accounts?itemId=" + encodeURIComponent(id), apiKey); }
  catch { return { erro: "Não encontrei esse Item ID no Pluggy. Copie de novo em Connected Items." }; }
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind("pluggy:" + k, await cifrar(env, c), Date.now()).run();
  return { ok: true };
}

export async function apagarPluggy(env, k) {
  await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("pluggy:" + k).run();
  return { ok: true };
}

const CAT_PLUGGY = [[/food|groceries|restaurant|supermarket|delivery/i, "Alimentação"], [/transport|taxi|ride|gas station|fuel|parking|toll/i, "Transporte"], [/housing|rent|utilities|electricity|water|internet|telecom/i, "Moradia"], [/health|pharmacy|drugstore|gym|medical/i, "Saúde"], [/leisure|entertainment|travel|streaming|tickets/i, "Lazer"], [/education|school|course|books/i, "Educação"]];
const catDe = (t) => (CAT_PLUGGY.find(([re]) => re.test(t.category || "")) || [])[1] || guessCat(t.description || "");
const ymdBR = (ms) => new Date(ms - 3 * 3600000).toISOString().slice(0, 10);

// Busca transações novas e junta no estado (sem repetir). ler/gravar vêm do index.js.
export async function sincronizarPluggy(env, k, ler, gravar) {
  const l = await linhaDe(env, k); if (!l) return { erro: "Plugin não ligado." };
  const c = await decifrar(env, l.v);
  const desde = ymdBR((c.ultima ? c.ultima - 5 * 86400000 : Date.now() - 60 * 86400000));
  const novas = []; let contas = 0;
  try {
    const apiKey = await entrarPluggy(c);
    for (const item of c.itens || []) {
      const ac = await chamar("/accounts?itemId=" + encodeURIComponent(item), apiKey);
      for (const conta of ac.results || []) {
        contas++;
        for (let page = 1; page <= 10; page++) {
          const t = await chamar(`/transactions?accountId=${encodeURIComponent(conta.id)}&from=${desde}&pageSize=500&page=${page}`, apiKey);
          for (const x of t.results || []) {
            const v = Math.abs(Number(x.amount) || 0); if (!v) continue;
            const entrada = x.type ? x.type === "CREDIT" : Number(x.amount) > 0;
            if (entrada && conta.type === "CREDIT") continue; // pagamento da fatura ou estorno no cartão: o pagamento já sai da conta do banco
            novas.push({ k: "pg:" + x.id, d: String(x.date || "").slice(0, 10) || ymdBR(Date.now()), desc: String(x.description || "Transação").slice(0, 120), cat: entrada ? "Outros" : catDe(x), val: Math.round(v * 100) / 100, tipo: entrada ? "entrada" : "saida", via: "banco" });
          }
          if (!t.totalPages || page >= t.totalPages) break;
        }
      }
    }
  } catch (e) {
    c.erro = e.status === 401 || e.status === 403 ? "O Pluggy recusou as chaves. Cole de novo no plugin." : "O Pluggy não respondeu agora.";
    await env.DB.prepare("UPDATE dados SET v = ? WHERE k = ?").bind(await cifrar(env, c), "pluggy:" + k).run();
    return { erro: c.erro };
  }
  let importadas = 0;
  for (let i = 0; i < 4; i++) {
    const { S, u } = await ler(env, k);
    S.tx = Array.isArray(S.tx) ? S.tx : [];
    const tem = new Set(S.tx.map((x) => x.k).filter(Boolean)); importadas = 0;
    for (const n of novas) if (!tem.has(n.k)) { S.tx.push({ id: n.k.replace(":", ""), ...n }); tem.add(n.k); importadas++; }
    if (!importadas || (await gravar(env, S, u, k))) break;
  }
  c.ultima = Date.now(); c.contas = contas; c.importadas = (c.importadas || 0) + importadas; c.erro = "";
  await env.DB.prepare("UPDATE dados SET v = ?, u = ? WHERE k = ?").bind(await cifrar(env, c), Date.now(), "pluggy:" + k).run();
  return { ok: true, importadas, contas };
}

// Para o Cron Trigger (opcional): sincroniza todo mundo que ligou o plugin
export async function sincronizarTodos(env, ler, gravar) {
  const r = await env.DB.prepare("SELECT k FROM dados WHERE k LIKE 'pluggy:%'").all();
  for (const l of r.results || []) await sincronizarPluggy(env, l.k.slice(7), ler, gravar).catch(() => {});
}
