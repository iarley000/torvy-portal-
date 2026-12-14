// Notificações push (Web Push com VAPID), sem biblioteca e sem chave para configurar:
// o Worker cria o próprio par de chaves VAPID na primeira vez e guarda no D1.
// O texto vai criptografado de ponta a ponta até o aparelho (RFC 8291, aes128gcm).
import { fechar, abrir } from "./cripto.js";
// Toda chamada externa tem tempo máximo, para nada ficar preso esperando
const buscar = (u, i = {}) => fetch(u, { ...i, signal: i.signal || AbortSignal.timeout(15000) });
const enc = new TextEncoder();
const b64u = (u8) => btoa(String.fromCharCode(...new Uint8Array(u8))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const deB64u = (s) => Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(s).length + 3) % 4)), (c) => c.charCodeAt(0));
const juntar = (...a) => { const n = a.reduce((x, y) => x + y.length, 0), o = new Uint8Array(n); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };

let cacheVapid = null;
export async function chavesVapid(env) {
  if (cacheVapid) return cacheVapid;
  const l = await env.DB.prepare("SELECT v FROM dados WHERE k = 'vapid'").first();
  if (l) {
    try { const v = JSON.parse(await abrir(env, "vapid", l.v)); cacheVapid = { pub: v.pub, priv: await crypto.subtle.importKey("jwk", v.jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]) }; return cacheVapid; }
    catch (e) { console.error("chave VAPID ilegível (a chave mudou?); criando outra. Ative as notificações de novo nos aparelhos.", e.message); await env.DB.prepare("DELETE FROM dados WHERE k = 'vapid'").run(); }
  }
  const par = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  const pub = b64u(await crypto.subtle.exportKey("raw", par.publicKey)), jwk = await crypto.subtle.exportKey("jwk", par.privateKey);
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES ('vapid', ?, ?) ON CONFLICT(k) DO NOTHING").bind(await fechar(env, "vapid", JSON.stringify({ pub, jwk }), true), Date.now()).run();
  cacheVapid = null; return chavesVapid(env);
}

// Contato do VAPID ("sub"): a Apple recusa (BadJwtToken) o que não for "mailto:..." ou "https://site" sem caminho.
// Antes, sem APP_URL, os lembretes do agendador saíam com "https://.../torvy-portal-/" e o iPhone podia recusar.
export function contatoValido(c) {
  c = String(c || "").trim();
  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)) return c;
  try { const u = new URL(c); if (u.protocol === "https:" && !/^(localhost|127\.|.*\.local$)/.test(u.hostname)) return u.origin; } catch { /* inválido */ }
  return "mailto:torvy.app@outlook.com";
}
async function jwtVapid(env, endpoint, contato) {
  contato = contatoValido(env.VAPID_CONTATO || contato);
  const { pub, priv } = await chavesVapid(env);
  const cab = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const corpo = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: contato })));
  const ass = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, priv, enc.encode(cab + "." + corpo));
  return { jwt: cab + "." + corpo + "." + b64u(ass), pub };
}

const hkdf = async (salt, ikm, info, bytes) => new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info },
  await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]), bytes * 8));

// Criptografa o texto para a assinatura do aparelho (p256dh + auth). "teste" permite fixar sal e chaves.
export async function cifrarPush(sub, texto, teste = {}) {
  const ua = deB64u(sub.keys.p256dh), auth = deB64u(sub.keys.auth);
  const par = teste.par || await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const as = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", ua, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const segredo = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, par.privateKey, 256));
  const ikm = await hkdf(auth, segredo, juntar(enc.encode("WebPush: info\0"), ua, as), 32);
  const sal = teste.sal || crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(sal, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(sal, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const chave = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, chave, juntar(enc.encode(texto), new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]); // 4096
  return juntar(sal, rs, new Uint8Array([as.length]), as, cifrado);
}

// Manda uma notificação. Devolve "ok", "sumiu" (assinatura vencida: apagar) ou "erro".
export async function enviarPush(env, sub, dados, contato) {
  try {
    const corpo = await cifrarPush(sub, JSON.stringify(dados));
    const { jwt, pub } = await jwtVapid(env, sub.endpoint, contato);
    const r = await buscar(sub.endpoint, { method: "POST", body: corpo, headers: { Authorization: `vapid t=${jwt}, k=${pub}`, "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high" } });
    if (r.status === 404 || r.status === 410) return "sumiu";
    if (!r.ok) { console.error("push recusado", r.status, (await r.text()).slice(0, 200)); return "erro"; }
    return "ok";
  } catch (e) { console.error("erro no push", e); return "erro"; }
}

// Assinaturas por pessoa: push:<k> = [{endpoint, keys, ts, nome}]
export async function assinaturas(env, k) {
  const l = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind("push:" + k).first();
  try { return l ? JSON.parse(await abrir(env, "push|" + k, l.v)) : []; } catch { return []; }
}
// Muda a lista de aparelhos sem perder nada quando dois aparelhos ativam ao mesmo tempo:
// grava só se ninguém gravou no meio (versão u) e tenta de novo se gravou. Devolve a lista final.
export async function mudarAssinaturas(env, k, fn) {
  const chave = "push:" + k;
  for (let i = 0; i < 8; i++) {
    const l = await env.DB.prepare("SELECT v, u FROM dados WHERE k = ?").bind(chave).first();
    let atual = []; try { atual = l ? JSON.parse(await abrir(env, "push|" + k, l.v)) : []; } catch { atual = []; }
    const nova = fn(atual).slice(-5);
    if (JSON.stringify(nova) === JSON.stringify(atual)) return nova;
    const u = Math.max(Date.now(), (l ? Number(l.u) : 0) + 1);
    let r;
    if (!l) r = nova.length ? await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO NOTHING").bind(chave, await fechar(env, "push|" + k, JSON.stringify(nova)), u).run() : { meta: { changes: 1 } };
    else if (!nova.length) r = await env.DB.prepare("DELETE FROM dados WHERE k = ? AND u = ?").bind(chave, l.u).run();
    else r = await env.DB.prepare("UPDATE dados SET v = ?, u = ? WHERE k = ? AND u = ?").bind(await fechar(env, "push|" + k, JSON.stringify(nova)), u, chave, l.u).run();
    if (r.meta.changes === 1) return nova;
    await new Promise((ok) => setTimeout(ok, 5 + Math.random() * 30));
  }
  throw new Error("não deu para gravar os aparelhos das notificações agora");
}
export async function salvarAssinaturas(env, k, lista) {
  if (!lista.length) { await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("push:" + k).run(); return; }
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind("push:" + k, await fechar(env, "push|" + k, JSON.stringify(lista.slice(-5))), Date.now()).run();
}
export function assinaturaValida(s) {
  return s && typeof s.endpoint === "string" && /^https:\/\//.test(s.endpoint) && s.endpoint.length < 1000 && s.keys && typeof s.keys.p256dh === "string" && typeof s.keys.auth === "string" && s.keys.p256dh.length < 200 && s.keys.auth.length < 60;
}
