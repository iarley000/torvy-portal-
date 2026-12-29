// Pedido de acesso: quem encontra o site e não tem convite deixa nome, e-mail e celular.
// 1) a pessoa confirma o e-mail pelo link (48 h, uso único);
// 2) só então o dono recebe o aviso (notificação e EMAIL_DONO) e vê o pedido em Ajustes > Segurança;
// 3) aprovar = vira convidado e recebe o convite por e-mail (o fluxo de convite de sempre); recusar = o pedido é apagado.
// No banco: pacesso:<id> (criptografado, some em 30 dias), pactok:<resumo do link>, pacip:<resumo do IP> (limite por dia).
import { fechar, abrir } from "./cripto.js";
import { sha256, tokenAleatorio, alertar, mascararEmail, emailHtml, enviarEmail, numeroBR, EMAIL_OK, adicionarConvidado, permitidosDe, chaveNumero, registrarConvite } from "./index.js";

const DIA = 86400000, MAX_ABERTOS = 30, MAX_IP_DIA = 3;
const limpar = (t, n) => String(t || "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

async function todos(env) {
  const agora = Date.now();
  await env.DB.prepare("DELETE FROM dados WHERE ((k >= 'pacesso:' AND k < 'pacesso;') OR (k >= 'pactok:' AND k < 'pactok;') OR (k >= 'pacip:' AND k < 'pacip;')) AND u < ?").bind(agora).run();
  const r = await env.DB.prepare("SELECT k, v, u FROM dados WHERE (k >= 'pacesso:' AND k < 'pacesso;')").all(), out = [];
  for (const l of r.results || []) { try { out.push({ id: l.k.slice(8), ...JSON.parse(await abrir(env, "pacesso", l.v)), u: Number(l.u) }); } catch {} }
  return out.sort((a, b) => b.ts - a.ts);
}
async function gravar(env, p) {
  const { id, u, ...resto } = p;
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind("pacesso:" + id, await fechar(env, "pacesso", JSON.stringify(resto)), u).run();
}

export async function pedirAcesso(env, corpo, ipHash, appUrl, base) {
  if (corpo.site) return { ok: true }; // campo escondido: só robô preenche
  if (!env.RESEND_API_KEY) return { erro: "Os pedidos de acesso ainda não estão abertos. Fale com o responsável pelo Torvy.", st: 400 };
  const nome = limpar(corpo.nome, 60), email = String(corpo.email || "").trim().toLowerCase(), num = numeroBR(corpo.num), msg = limpar(corpo.msg, 300);
  if (nome.length < 2) return { erro: "Escreva o seu nome.", st: 400 };
  if (!EMAIL_OK.test(email) || email.length > 254) return { erro: "E-mail inválido.", st: 400 };
  if (String(corpo.num || "").trim() && !num) return { erro: "Celular inválido. Use DDD + número, por exemplo (11) 98888-7777, ou deixe em branco.", st: 400 };
  if (!corpo.aceite) return { erro: "Para pedir acesso, marque que concorda com o uso desses dados.", st: 400 };
  if (num && permitidosDe(env).some((n) => chaveNumero(n) === chaveNumero(num))) return { ok: true }; // já é convidado: resposta igual
  const lista = await todos(env), he = (await sha256("pac|" + email)).slice(0, 24);
  // até 3 pedidos por dia do mesmo endereço
  const agora = Date.now(), kip = "pacip:" + ipHash.slice(3, 27);
  const r = await env.DB.prepare(`INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO UPDATE SET v = CAST(CAST(v AS INTEGER) + 1 AS TEXT) RETURNING v`).bind(kip, agora + DIA).first().catch(() => null);
  if (Number(r?.v || 0) > MAX_IP_DIA) return { erro: "Muitos pedidos daqui hoje. Tente amanhã.", st: 429 };
  const igual = lista.find((p) => p.he === he);
  // já confirmado (esperando o dono) ou pedido há menos de 1 minuto: não manda de novo. Se o e-mail se perdeu, pedir outra vez manda outro.
  if (igual && (igual.ok ? agora - igual.ts < DIA : agora - igual.ts < 60000)) return { ok: true };
  if (lista.length >= MAX_ABERTOS) return { erro: "Muitos pedidos na fila agora. Tente de novo em alguns dias.", st: 429 };
  if (igual) await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("pacesso:" + igual.id).run();
  const id = igual?.id || tokenAleatorio().slice(0, 16), t = tokenAleatorio();
  await gravar(env, { id, nome, email, num, msg, he, ts: agora, ok: false, u: agora + 30 * DIA });
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?)").bind("pactok:" + (await sha256(t)), id, agora + 2 * DIA).run();
  const link = `${appUrl.replace(/#.*$/, "")}#acesso=${t}&s=${encodeURIComponent(base)}`;
  const enviado = await enviarEmail(env, email, "Confirme o seu e-mail para pedir acesso ao Torvy",
    emailHtml("Confirme o seu e-mail", `Oi, ${nome}. Recebemos o seu pedido de acesso ao Torvy, que está em fase de teste. Toque no botão para confirmar este e-mail. Depois disso, o responsável analisa e entra em contato.`, "Confirmar meu e-mail", link, "O link vale 48 horas e funciona uma vez. Se não foi você, ignore este e-mail: o pedido é apagado sozinho."),
    `Oi, ${nome}. Recebemos o seu pedido de acesso ao Torvy. Abra o link para confirmar este e-mail (vale 48 horas, uma vez só):\n${link}\n\nSe não foi você, ignore este e-mail.`);
  if (!enviado) return { erro: "Não deu para mandar o e-mail agora. Tente mais tarde.", st: 502 };
  return { ok: true };
}

export async function confirmarPedido(env, token) {
  if (!/^[\w-]{20,100}$/.test(String(token || ""))) return { erro: "Link inválido.", st: 400 };
  const kt = "pactok:" + (await sha256(token)), l = await env.DB.prepare("SELECT v, u FROM dados WHERE k = ?").bind(kt).first();
  if (!l || Number(l.u) < Date.now()) return { erro: "Esse link venceu ou já foi usado.", st: 401 };
  await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(kt).run();
  const p = (await todos(env)).find((x) => x.id === l.v);
  if (!p) return { erro: "Esse pedido não existe mais.", st: 404 };
  p.ok = true; p.conf = Date.now();
  await gravar(env, p);
  await alertar(env, "pedido-acesso:" + p.id, `Novo pedido de acesso ao Torvy: ${p.nome}, e-mail ${mascararEmail(p.email)} (confirmado)${p.num ? ", celular com final " + p.num.slice(-4) : ""}. Aprove ou recuse no app, no Cérebro > Convidar usuário.`);
  if (env.EMAIL_DONO) await enviarEmail(env, String(env.EMAIL_DONO).trim(), "Novo pedido de acesso ao Torvy",
    emailHtml("Novo pedido de acesso", `${p.nome} confirmou o e-mail e pediu acesso ao Torvy.${p.num ? " Celular com final " + p.num.slice(-4) + "." : ""}${p.msg ? " Mensagem: " + p.msg : ""} Aprove ou recuse no app, no Cérebro > Convidar usuário.`, "Abrir o Torvy", String(env.APP_URL || "https://torvy.com.br") + "#aj", "Os dados do pedido somem sozinhos em 30 dias se você não aprovar."),
    `${p.nome} pediu acesso ao Torvy. Aprove ou recuse no app, no Cérebro > Convidar usuário.`);
  return { ok: true };
}

// Só o dono: lista (só os de e-mail confirmado) e decide
export async function pedidosDoDono(env) {
  return (await todos(env)).filter((p) => p.ok).map(({ id, nome, email, num, msg, ts }) => ({ id, nome, email, num, msg, ts }));
}
export async function decidirPedido(env, corpo, base) {
  const p = (await todos(env)).find((x) => x.id === String(corpo.id || "") && x.ok);
  if (!p) return { erro: "Esse pedido não existe mais.", st: 404 };
  if (corpo.acao === "aprovar") {
    const r = await adicionarConvidado(env, { nome: p.nome, num: p.num, email: p.email }, base);
    if (r.temConta) { await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("pacesso:" + p.id).run(); return { ok: true, aviso: r.erro }; }
    if (r.erro) return { erro: r.erro, st: 400 };
    await registrarConvite(env, "autorizado", { email: p.email, nome: p.nome });
    await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("pacesso:" + p.id).run();
    return { ok: true, aviso: r.aviso, enviado: r.enviado };
  }
  if (corpo.acao === "recusar") {
    await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("pacesso:" + p.id).run(); // recusado: os dados saem na hora
    return { ok: true };
  }
  return { erro: "Ação inválida.", st: 400 };
}
