// Travas de acesso do Torvy
// 1) Senha errada 3 vezes seguidas trava a conta: só entra de novo criando uma senha nova pelo e-mail
//    confirmado.
// 2) Aparelho novo precisa ser confirmado: código de 6 números no e-mail confirmado,
//    ou aprovação no aparelho principal (Ajustes > Segurança). O primeiro aparelho vira o principal.
// Cada aparelho cria no próprio navegador uma chave aleatória (256 bits) que nunca sai dele em texto: o servidor
// guarda só um resumo (SHA-256) dela, e cada sessão fica presa a esse resumo.
//
// No banco (tabela dados):
//   erros:<u>      senhas erradas seguidas desse usuário (zera ao acertar ou depois de 24 h sem erro)
//   trava:<u>      conta travada: só sai criando senha nova
//   disp:<conta>   aparelhos liberados da conta, criptografado [{id, nome, tipo, pais, ts, ult, p}]
//   pedap:<resumo> pedido de aparelho novo, criptografado, vale 10 minutos
//   acesso:dono    senha nova do dono (resumo PBKDF2), quando ele troca pela recuperação
// <u> é um resumo do nome de usuário (o nome não fica guardado) e <conta> é "dono" ou o número do convidado.
import { fechar, abrir } from "./cripto.js";
import { assinaturas, enviarPush } from "./push.js";
import {
  sha256, tokenAleatorio, alertar, permitidosDe, chaveNumero, quemPelaChave, acessoDe, iguais,
  resumoSenha, b64, deB64, ITERACOES, normUsuario, mascararEmail, emailHtml, enviarEmail, paisDe, aparelhoDe, contatoVapid, convidadoBloqueado, conviteEmailDe, anotarAcertoEntrada
} from "./index.js";

export const MAX_ERROS = 3;
const DIA = 86400000, PEDIDO_MIN = 10, MAX_TENTATIVAS = 5;

// ---------------- 3 senhas erradas: trava ----------------
export const chaveUsuario = async (usuario) => "u:" + (await sha256(normUsuario(usuario))).slice(0, 24);
export async function contaTravada(env, ku) {
  return !!(await env.DB.prepare("SELECT 1 AS x FROM dados WHERE k = ?").bind("trava:" + ku).first());
}
// Conta mais um erro seguido; no 3º trava. Vale também para usuários que não existem, para a resposta ser sempre igual.
export async function errouConta(env, ku) {
  const agora = Date.now();
  const r = await env.DB.prepare(`INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO UPDATE SET
      v = CASE WHEN u < ? THEN '1' ELSE CAST(CAST(v AS INTEGER) + 1 AS TEXT) END, u = excluded.u RETURNING v`).bind("erros:" + ku, agora, agora - DIA).first().catch(() => null);
  const n = Number(r?.v || 0);
  if (n >= MAX_ERROS) await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO NOTHING").bind("trava:" + ku, agora).run();
  return n;
}
export async function acertouConta(env, ku) {
  await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("erros:" + ku).run();
}
export async function destravarConta(env, ku) {
  await env.DB.prepare("DELETE FROM dados WHERE k IN (?, ?)").bind("erros:" + ku, "trava:" + ku).run();
}

// ---------------- senha do dono ----------------
// Enquanto o dono não cria uma senha nova pela recuperação, vale a SENHA_APP do Cloudflare.
// Depois, vale a senha nova (guardada só como resumo PBKDF2, criptografado). Se o dono trocar a SENHA_APP
// no Cloudflare, a SENHA_APP volta a valer (ela é a palavra final do dono).
const marcaSenhaApp = async (env) => (await sha256("senha-app|" + String(env.SENHA_APP || ""))).slice(0, 16);
export async function senhaDonoOk(env, usuario, senha) {
  if (!env.USUARIO || !usuario || !senha) return false;
  const u = iguais(normUsuario(usuario), normUsuario(env.USUARIO));
  const a = await acessoDe(env, "dono").catch(() => null);
  if (a?.h && a.sa === (await marcaSenhaApp(env))) {
    const h = await resumoSenha(senha, deB64(a.s), a.it || ITERACOES);
    return u && iguais(b64(h), a.h);
  }
  return u && !!env.SENHA_APP && iguais(senha, env.SENHA_APP);
}
export async function definirSenhaDono(env, senha) {
  senha = String(senha || "");
  if (senha.length < 8 || senha.length > 128) return { erro: "A senha precisa ter pelo menos 8 caracteres." };
  const sal = crypto.getRandomValues(new Uint8Array(16)), h = await resumoSenha(senha, sal, ITERACOES);
  const v = await fechar(env, "acesso|dono", JSON.stringify({ u: normUsuario(env.USUARIO), s: b64(sal), h: b64(h), it: ITERACOES, ts: Date.now(), sa: await marcaSenhaApp(env) }));
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES ('acesso:dono', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind(v, Date.now()).run();
  return { ok: true, usuario: normUsuario(env.USUARIO) };
}
export const emailDaConta = async (env, conta) => (conta === "dono" ? String(env.EMAIL_DONO || "").trim().toLowerCase() : (await acessoDe(env, conta).catch(() => null))?.e || "");
export function numeroDaConta(env, conta) {
  if (conta === "dono") return String(env.DONO || String(env.NUMEROS_PERMITIDOS || "").split(",")[0] || "").replace(/\D/g, "");
  return permitidosDe(env).find((n) => chaveNumero(n) === conta) || "";
}

// ---------------- aparelhos ----------------
// O app manda a chave do aparelho no cabeçalho X-Torvy-Aparelho (ou no corpo, ao entrar). Aqui vira um resumo.
export async function idAparelho(bruto) {
  bruto = String(bruto || "");
  return /^[\w-]{30,100}$/.test(bruto) ? (await sha256("aparelho|" + bruto)).slice(0, 32) : "";
}
export function nomeAparelho(req) {
  const ua = req.headers.get("User-Agent") || "";
  const so = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /CrOS/.test(ua) ? "Chromebook" : /Macintosh|Mac OS X/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "Aparelho";
  const nav = /Edg\//.test(ua) ? "Edge" : /OPR\/|Opera/.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
  return nav ? so + " · " + nav : so;
}
export async function aparelhosDe(env, conta) {
  const l = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind("disp:" + conta).first();
  if (!l) return [];
  try { return JSON.parse(await abrir(env, "disp|" + conta, l.v)); } catch { return []; }
}
async function salvarAparelhos(env, conta, lista) {
  if (!lista.length) { await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("disp:" + conta).run(); return; }
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u")
    .bind("disp:" + conta, await fechar(env, "disp|" + conta, JSON.stringify(lista)), Date.now()).run();
}
// Libera o aparelho. principal: vira o principal; unico: os outros saem da lista (senha nova).
export async function registrarAparelho(env, conta, disp, req, { principal = false, unico = false } = {}) {
  if (!disp) return;
  const lista = unico ? [] : await aparelhosDe(env, conta), agora = Date.now();
  let a = lista.find((x) => x.id === disp);
  if (a) { a.ult = agora; a.pais = paisDe(req) || a.pais; }
  else { a = { id: disp, nome: nomeAparelho(req), tipo: aparelhoDe(req), pais: paisDe(req), ts: agora, ult: agora }; lista.push(a); }
  if (principal || !lista.some((x) => x.p)) for (const x of lista) x.p = x.id === disp;
  // no máximo 10 aparelhos: sai o usado há mais tempo (nunca o principal)
  while (lista.length > 10) { const velho = lista.filter((x) => !x.p).sort((x, y) => x.ult - y.ult)[0]; lista.splice(lista.indexOf(velho), 1); }
  await salvarAparelhos(env, conta, lista);
}
// Sessão presa ao país, ao tipo de aparelho e à chave do aparelho
export async function criarSessao(env, conta, req, disp) {
  const sessao = tokenAleatorio();
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?)").bind("sessao:" + (await sha256(sessao)), [conta, paisDe(req), aparelhoDe(req), disp || ""].join("|"), Date.now() + 180 * DIA).run();
  await anotarAcertoEntrada(env, conta); // Cérebro > Erros de entrada: esta pessoa conseguiu entrar
  return sessao;
}
export async function sairDoAparelho(env, conta, disp) {
  await env.DB.prepare("DELETE FROM dados WHERE (k >= 'sessao:' AND k < 'sessao;') AND v LIKE ?").bind(conta + "|%|%|" + disp).run();
}

// ---------------- pedido de aparelho novo ----------------
const resumoCodigo = async (k, cod) => (await sha256(k + "|" + cod)).slice(0, 32);
const codigo6 = () => String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
const lugar = (p) => p.nome + (p.pais ? ", " + (p.pais === "BR" ? "Brasil" : p.pais) : "");
async function lerPedido(env, token) {
  if (!/^[\w-]{20,100}$/.test(String(token || ""))) return null;
  const k = "pedap:" + (await sha256(token)), l = await env.DB.prepare("SELECT v, u FROM dados WHERE k = ?").bind(k).first();
  if (!l) return null;
  if (Number(l.u) < Date.now()) { await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(k).run(); return null; }
  try { return { k, ...JSON.parse(await abrir(env, "pedap", l.v)), u: Number(l.u) }; } catch { return null; }
}
async function gravarPedido(env, p) {
  const { k, u, ...resto } = p;
  await env.DB.prepare("UPDATE dados SET v = ? WHERE k = ?").bind(await fechar(env, "pedap", JSON.stringify(resto)), k).run();
}
async function pedidosAtivos(env) {
  const agora = Date.now();
  await env.DB.prepare("DELETE FROM dados WHERE ((k >= 'pedap:' AND k < 'pedap;') OR (k >= 'pedapd:' AND k < 'pedapd;') OR (k >= 'pedapn:' AND k < 'pedapn;') OR (k >= 'pedapt:' AND k < 'pedapt;') OR (k >= 'pedapr:' AND k < 'pedapr;')) AND u < ?").bind(agora).run();
  const r = await env.DB.prepare("SELECT k, v, u FROM dados WHERE (k >= 'pedap:' AND k < 'pedap;')").all(), out = [];
  for (const l of r.results || []) { try { out.push({ k: l.k, ...JSON.parse(await abrir(env, "pedap", l.v)), u: Number(l.u) }); } catch {} }
  return out;
}
// Usuário e senha certos, mas o aparelho é novo: manda o código e devolve o pedido para o app esperar.
// Conta atômica no banco (um único comando): vários pedidos ao mesmo tempo não passam juntos do limite
export async function contar(env, k, janelaMs) {
  const agora = Date.now();
  const r = await env.DB.prepare(`INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO UPDATE SET
      v = CASE WHEN u < ? THEN '1' ELSE CAST(CAST(v AS INTEGER) + 1 AS TEXT) END,
      u = CASE WHEN u < ? THEN excluded.u ELSE u END RETURNING v`).bind(k, agora + janelaMs, agora, agora).first();
  return Number(r?.v || 0);
}
export async function pedirAparelho(env, conta, disp, req, base, { conhecido = false } = {}) {
  // no máximo 1 pedido por minuto por aparelho e 3 a cada 10 minutos por conta, contados antes de mandar qualquer código
  if ((await contar(env, "pedapd:" + conta + ":" + disp, 60000)) > 1) return { erro: "Acabei de mandar um código para este aparelho. Use esse código ou espere 1 minuto para pedir outro.", st: 429, jaEnviado: true };
  if ((await contar(env, "pedapn:" + conta, PEDIDO_MIN * 60000)) > 3) return { erro: "Muitos pedidos de aparelho novo agora. Espere 10 minutos.", st: 429 };
  const ativos = (await pedidosAtivos(env)).filter((p) => p.c === conta);
  for (const p of ativos.filter((p) => p.d === disp)) await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(p.k).run();
  const token = tokenAleatorio(), cod = codigo6(), agora = Date.now(), kp = "pedap:" + (await sha256(token));
  const p = { c: conta, d: disp, nome: nomeAparelho(req), tipo: aparelhoDe(req), pais: paisDe(req), ts: agora, h: await resumoCodigo(kp, cod), t: 0, st: "esperando" };
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?)").bind(kp, await fechar(env, "pedap", JSON.stringify(p)), agora + PEDIDO_MIN * 60000).run();

  const por = [], texto = conhecido ? `Seu código para entrar no Torvy: ${cod}\nAparelho: ${lugar(p)}.\nVale ${PEDIDO_MIN} minutos. Se não foi você, não passe esse código para ninguém e crie uma senha nova.` : `Código para liberar um aparelho novo no Torvy: ${cod}\nAparelho: ${lugar(p)}.\nVale ${PEDIDO_MIN} minutos. Se não foi você, não passe esse código para ninguém e crie uma senha nova: alguém sabe a sua senha.`;
  // conta criada pelo dono só tem o e-mail do convite: o código vai para ele
  const email = (await emailDaConta(env, conta)) || (conta !== "dono" && (await conviteEmailDe(env, conta).catch(() => null))?.email) || "";
  if (email && env.RESEND_API_KEY) {
    const ok = await enviarEmail(env, email, "Código do Torvy: " + cod,
      emailHtml("Seu código: " + cod, conhecido ? `Use o código ${cod} para entrar no Torvy (${lugar(p)}). Ele vale ${PEDIDO_MIN} minutos.` : `Alguém entrou com o seu e-mail e senha num aparelho novo (${lugar(p)}). Se foi você, digite o código ${cod} na tela do Torvy. Ele vale ${PEDIDO_MIN} minutos.`, "Abrir o Torvy", String(env.APP_URL || "https://torvy.com.br"), "Se não foi você, não passe esse código para ninguém e crie uma senha nova em \"Esqueci a senha\": alguém sabe a sua senha."),
      texto);
    if (ok) por.push("e-mail " + mascararEmail(email));
  }
  if (!por.length) { // o código não saiu: não conta como pedido, para dar para tentar de novo na hora
    await env.DB.prepare("DELETE FROM dados WHERE k IN (?, ?)").bind("pedapd:" + conta + ":" + disp, "pedapn:" + conta).run();
    if (conhecido) {
      await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(kp).run();
      return { erro: "E-mail e senha certos, mas o código não saiu: o envio de e-mails está com problema. O responsável já foi avisado. Tente de novo em alguns minutos.", st: 503 };
    }
  }
  if (conhecido) return { pedido: token, por, minutos: PEDIDO_MIN };
  // Aviso no aparelho principal (se as notificações estiverem ligadas nele)
  const q = conta === "dono" ? { k: "estado" } : quemPelaChave(env, conta);
  if (q) {
    const subs = await assinaturas(env, q.k).catch(() => []);
    for (const sub of subs) await enviarPush(env, sub, { titulo: "Torvy: aparelho novo", texto: `${lugar(p)} quer entrar na sua conta. Para aprovar, abra Ajustes > Segurança no aparelho principal.`, tag: "aparelho" }, contatoVapid(env, base ? new URL(base) : null)).catch(() => {});
  }
  if (conta === "dono") await alertar(env, "aparelho:" + disp, `Pedido de entrada na sua conta de dono por um aparelho novo: ${lugar(p)}. Se não foi você, crie uma senha nova.`);
  return { pedido: token, por, minutos: PEDIDO_MIN, ...(por.length ? {} : { semCodigo: true }) };
}
// Conclui o pedido (código certo ou aprovado no principal): libera o aparelho e cria a sessão
async function concluir(env, p, req) {
  // apaga o pedido num comando só: se dois pedidos iguais chegam juntos, só um leva a sessão
  if ((await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(p.k).run()).meta?.changes !== 1) return { erro: "Esse pedido já foi usado.", st: 401 };
  await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("pedapn:" + p.c).run(); // deu certo: a conta volta a ter 3 pedidos livres
  if (p.c !== "dono" && (!quemPelaChave(env, p.c) || (await convidadoBloqueado(env, p.c)))) return { erro: "Seu acesso de teste foi pausado pelo dono do Torvy.", st: 403 };
  await registrarAparelho(env, p.c, p.d, req);
  return { sessao: await criarSessao(env, p.c, req, p.d), convidado: p.c !== "dono" };
}
export async function confirmarAparelho(env, corpo, req) {
  const p = await lerPedido(env, corpo.pedido), disp = await idAparelho(corpo.aparelho);
  if (!p || !disp || p.d !== disp) return { erro: "Esse pedido venceu. Entre de novo com e-mail e senha para receber outro código.", st: 401 };
  if (p.st === "nao") { await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(p.k).run(); return { erro: "A entrada deste aparelho foi recusada no aparelho principal.", st: 403 }; }
  const cod = String(corpo.codigo || "").replace(/\D/g, "");
  // tentativas contadas num comando só, antes de conferir: chutes em paralelo não passam de 5
  const tent = await contar(env, "pedapt:" + p.k.slice(6, 38), PEDIDO_MIN * 60000);
  if (tent > MAX_TENTATIVAS) { await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(p.k).run(); return { erro: "Código errado muitas vezes. Entre de novo com e-mail e senha para receber outro.", st: 401 }; }
  if (cod.length !== 6 || !iguais(await resumoCodigo(p.k, cod), p.h)) {
    p.t = tent;
    if (p.t >= MAX_TENTATIVAS) {
      await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(p.k).run();
      await alertar(env, "codigo:" + p.c, `Erraram ${MAX_TENTATIVAS} vezes o código de aparelho novo da conta ${p.c === "dono" ? "de dono" : "do convidado final " + p.c.slice(-4)} (${lugar(p)}). Cancelei o pedido. Se não foi você, crie uma senha nova: alguém sabe a senha.`);
      return { erro: "Código errado muitas vezes. Entre de novo com e-mail e senha para receber outro.", st: 401 };
    }
    return { erro: `Código errado. Mais ${MAX_TENTATIVAS - p.t} tentativa(s).`, st: 400 }; // a conta de tentativas fica no contador, sem regravar o pedido
  }
  return concluir(env, p, req);
}
export async function situacaoAparelho(env, corpo, req) {
  const p = await lerPedido(env, corpo.pedido), disp = await idAparelho(corpo.aparelho);
  if (!p || !disp || p.d !== disp) return { erro: "Esse pedido venceu. Entre de novo com e-mail e senha.", st: 401 };
  if (p.st === "nao") { await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(p.k).run(); return { recusado: true, erro: "A entrada deste aparelho foi recusada no aparelho principal.", st: 403 }; }
  if (p.st === "ok") return concluir(env, p, req);
  return { esperando: true, ate: p.u };
}

// ---------------- tela Ajustes > Segurança > Aparelhos ----------------
export async function listaAparelhos(env, conta, disp) {
  const lista = await aparelhosDe(env, conta), principal = !!lista.find((x) => x.p && x.id === disp);
  const pedidos = principal ? (await pedidosAtivos(env)).filter((p) => p.c === conta && p.st === "esperando").map((p) => ({ id: p.k.slice(6, 22), nome: p.nome, pais: p.pais, ts: p.ts })) : [];
  return { aparelhos: lista.map(({ id, nome, tipo, pais, ts, ult, p }) => ({ id: id.slice(0, 12), nome, tipo, pais, ts, ult, principal: !!p, este: id === disp })), souPrincipal: principal, pedidos };
}
// Só o aparelho principal aprova, recusa, remove e passa o posto de principal
export async function mexerAparelhos(env, conta, disp, corpo) {
  const lista = await aparelhosDe(env, conta);
  if (!lista.find((x) => x.p && x.id === disp)) return { erro: "Só o aparelho principal pode fazer isso.", st: 403 };
  const id = String(corpo.id || "");
  if (corpo.acao === "aprovar" || corpo.acao === "recusar") {
    const p = (await pedidosAtivos(env)).find((x) => x.c === conta && x.k.slice(6, 22) === id && x.st === "esperando");
    if (!p) return { erro: "Esse pedido já venceu.", st: 404 };
    p.st = corpo.acao === "aprovar" ? "ok" : "nao";
    await gravarPedido(env, p);
    return { ok: true };
  }
  const alvo = id.length >= 8 ? lista.find((x) => x.id.startsWith(id)) : null;
  if (!alvo) return { erro: "Aparelho não encontrado.", st: 404 };
  if (corpo.acao === "remover") {
    if (alvo.p) return { erro: "Este é o aparelho principal. Passe o posto para outro antes de remover.", st: 400 };
    await salvarAparelhos(env, conta, lista.filter((x) => x !== alvo));
    await sairDoAparelho(env, conta, alvo.id);
    return { ok: true };
  }
  if (corpo.acao === "principal") {
    for (const x of lista) x.p = x === alvo;
    await salvarAparelhos(env, conta, lista);
    return { ok: true };
  }
  return { erro: "Ação inválida.", st: 400 };
}

// Código novo: troca o código do pedido mais recente da conta e devolve o novo (o anterior para de valer)
export async function reenviarCodigo(env, conta) {
  const p = (await pedidosAtivos(env)).filter((x) => x.c === conta && x.st === "esperando").sort((a, b) => b.ts - a.ts)[0];
  if (!p) return null;
  if ((await contar(env, "pedapr:" + p.k.slice(6, 38), PEDIDO_MIN * 60000)) > 3) return null; // no máximo 3 códigos novos por pedido
  const cod = codigo6();
  p.h = await resumoCodigo(p.k, cod);
  await gravarPedido(env, p);
  await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("pedapt:" + p.k.slice(6, 38)).run(); // código novo: tentativas zeram
  return { cod, lugar: lugar(p), min: Math.max(1, Math.round((p.u - Date.now()) / 60000)) };
}
