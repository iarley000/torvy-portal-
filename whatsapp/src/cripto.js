// Criptografia dos dados guardados no banco D1 (AES-256-GCM).
// Uma chave diferente para cada finalidade e para cada pessoa, tirada (HKDF-SHA-256)
// da CHAVE_MESTRA, um segredo do Cloudflare que só você conhece.
//
// Formato guardado: "e1.<id da chave>.<base64 de iv + texto cifrado>".
// Texto sem esse começo é dado antigo, sem criptografia: continua sendo lido,
// e na próxima gravação já vai criptografado.
//
// Sem CHAVE_MESTRA: os dados das pessoas ficam como antes (sem esta camada; o D1 já
// criptografa o disco). As chaves do Pluggy, que são de terceiros, usam o APP_SECRET
// como reserva, para nunca ficarem em texto puro.
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
const deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const cacheId = new Map(), cacheChave = new Map();

async function idDe(segredo) {
  if (!cacheId.has(segredo)) {
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode("torvy-id|" + segredo)));
    cacheId.set(segredo, [...h.slice(0, 4)].map((b) => b.toString(16).padStart(2, "0")).join(""));
  }
  return cacheId.get(segredo);
}
async function chaveDe(segredo, finalidade) {
  const k = finalidade + "\u0000" + segredo;
  if (!cacheChave.has(k)) {
    const base = await crypto.subtle.importKey("raw", enc.encode(segredo), "HKDF", false, ["deriveKey"]);
    cacheChave.set(k, await crypto.subtle.deriveKey({ name: "HKDF", hash: "SHA-256", salt: enc.encode("torvy-v1"), info: enc.encode(finalidade) },
      base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]));
  }
  return cacheChave.get(k);
}
// Segredos que servem para abrir (o atual primeiro)
function segredos(env, reservaApp) {
  const l = [];
  if (env.CHAVE_MESTRA && String(env.CHAVE_MESTRA).length >= 16) l.push(String(env.CHAVE_MESTRA));
  if (reservaApp && env.APP_SECRET) l.push("app|" + env.APP_SECRET);
  if (env.CHAVE_ANTIGA && String(env.CHAVE_ANTIGA).length >= 16) l.push(String(env.CHAVE_ANTIGA)); // para trocar a chave sem perder dados
  return l;
}
export const temChaveMestra = (env) => !!(env.CHAVE_MESTRA && String(env.CHAVE_MESTRA).length >= 16);

// Fecha um texto. "reservaApp" = usar o APP_SECRET quando não houver CHAVE_MESTRA (só para chaves de terceiros).
export async function fechar(env, finalidade, texto, reservaApp = false) {
  const s = segredos(env, reservaApp)[0];
  if (!s || (!reservaApp && !temChaveMestra(env))) return texto;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await chaveDe(s, finalidade), enc.encode(texto)));
  const tudo = new Uint8Array(12 + c.length); tudo.set(iv); tudo.set(c, 12);
  return "e1." + (await idDe(s)) + "." + b64(tudo);
}
// Abre um texto fechado (ou devolve como está, se for dado antigo sem criptografia)
export async function abrir(env, finalidade, guardado, reservaApp = false) {
  guardado = String(guardado ?? "");
  if (!guardado.startsWith("e1.")) return guardado;
  const [, id, dados] = guardado.split(".");
  for (const s of segredos(env, true)) {
    if ((await idDe(s)) !== id) continue;
    const tudo = deB64(dados);
    return dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: tudo.slice(0, 12) }, await chaveDe(s, finalidade), tudo.slice(12)));
  }
  throw new Error("chave de criptografia não encontrada (a CHAVE_MESTRA mudou?)");
}
