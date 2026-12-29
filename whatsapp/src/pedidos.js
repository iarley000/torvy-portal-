// Conta criada pela própria pessoa, só com o link do app (quem recebe convite por e-mail não passa por aqui):
// 1) ela preenche nome, e-mail e senha e recebe um código de 6 números no e-mail (15 minutos, 5 tentativas);
// 2) código certo e e-mail já convidado pelo dono: a conta nasce na hora e ela entra;
// 3) código certo sem convite: a conta espera o dono liberar no Cérebro > Convidar usuário (30 dias) e a pessoa é avisada por e-mail.
//    CADASTRO_DIRETO = "sim" pula essa espera.
// A senha nunca é guardada, só o resumo (PBKDF2), e tudo fica criptografado. A resposta é igual para e-mail que já tem conta:
// quem descobre isso é só o dono do e-mail, pela mensagem que chega nele.
// No banco: cad:<resumo do pedido> (espera o código), pacesso:<id> (espera o dono) e contadores cadip:, cad1:, cad10:, cadd:, cadt:, cadtot.
// pactok: são os links do pedido de acesso antigo (até a 2.8), que ainda podem ser abertos por 48 horas.
import { fechar, abrir } from "./cripto.js";
import { sha256, tokenAleatorio, alertar, mascararEmail, emailHtml, enviarEmail, EMAIL_OK, adicionarConvidado, registrarConvite, contaDoEmail, definirAcesso, destravarTudo, convidadoBloqueado, novoResumoSenha, conferirResumo, avisarDono } from "./index.js";
import { contar, registrarAparelho, idAparelho } from "./acesso.js";

const DIA = 86400000, MAX_ABERTOS = 30, MAX_DIA = 40, CAD_MIN = 15;
const limpar = (t, n) => String(t || "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);

const resumoEmail = async (e) => (await sha256("pac|" + String(e || "").trim().toLowerCase())).slice(0, 24);
const resumoCod = async (k, cod) => (await sha256(k + "|" + cod)).slice(0, 32);
export async function limparVencidos(env) {
  await env.DB.prepare("DELETE FROM dados WHERE ((k >= 'pacesso:' AND k < 'pacesso;') OR (k >= 'pactok:' AND k < 'pactok;') OR (k >= 'pacip:' AND k < 'pacip;') OR (k >= 'cad' AND k < 'cae')) AND u < ?").bind(Date.now()).run();
}
async function lerCadastro(env, token) {
  if (!/^[\w-]{20,100}$/.test(String(token || ""))) return null;
  const k = "cad:" + (await sha256(String(token))), l = await env.DB.prepare("SELECT v, u FROM dados WHERE k = ?").bind(k).first();
  if (!l || Number(l.u) < Date.now()) return null;
  try { return { ...JSON.parse(await abrir(env, "cad", l.v)), k, u: Number(l.u) }; } catch { return null; }
}
async function guardarCadastro(env, p) {
  const { k, u, ...resto } = p;
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, await fechar(env, "cad", JSON.stringify(resto)), u).run();
}

async function todos(env) {
  await limparVencidos(env);
  const r = await env.DB.prepare("SELECT k, v, u FROM dados WHERE (k >= 'pacesso:' AND k < 'pacesso;')").all(), out = [];
  for (const l of r.results || []) { try { out.push({ id: l.k.slice(8), ...JSON.parse(await abrir(env, "pacesso", l.v)), u: Number(l.u) }); } catch {} }
  return out.sort((a, b) => b.ts - a.ts);
}
async function gravar(env, p) {
  const { id, u, ...resto } = p;
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind("pacesso:" + id, await fechar(env, "pacesso", JSON.stringify(resto)), u).run();
}

// Conta que a pessoa pode ter criado e ainda espera o dono: a senha confere? (para a tela de entrar explicar a espera)
export async function cadastroEsperando(env, email, senha) {
  const he = await resumoEmail(email), p = (await todos(env)).find((x) => x.ok && x.h && x.he === he);
  return !!p && (await conferirResumo(p, senha));
}

export async function cadastrar(env, corpo, ipHash) {
  if (corpo.site) return { pedido: tokenAleatorio(), por: [], minutos: CAD_MIN }; // campo escondido: só robô preenche
  if (!env.RESEND_API_KEY) return { erro: "O cadastro ainda não está aberto. Fale com o responsável pelo Torvy.", st: 400 };
  const nome = limpar(corpo.nome, 40), email = String(corpo.email || "").trim().toLowerCase(), senha = String(corpo.senha || "");
  if (nome.length < 2) return { erro: "Escreva o seu nome.", st: 400 };
  if (!EMAIL_OK.test(email) || email.length > 254) return { erro: "E-mail inválido.", st: 400 };
  if (senha.length < 8 || senha.length > 128) return { erro: "A senha precisa ter pelo menos 8 caracteres.", st: 400 };
  if (!corpo.aceite) return { erro: "Para criar a conta, marque que tem 18 anos ou mais e leu a Política de privacidade.", st: 400 };
  const he = await resumoEmail(email), agora = Date.now(), hc = he.slice(0, 24);
  await limparVencidos(env);
  // Voltou, corrigiu o nome ou a senha e enviou de novo antes de 1 minuto: vale o mesmo código, com os dados novos
  const ant = await lerCadastro(env, corpo.pedido);
  if (ant && ant.he === he && agora - ant.ts < 60000) {
    await guardarCadastro(env, { ...ant, nome, ...(await novoResumoSenha(senha)) });
    return { pedido: String(corpo.pedido), por: ["e-mail " + mascararEmail(email)], minutos: Math.max(1, Math.round((ant.u - agora) / 60000)), mesmo: true };
  }
  if ((await contar(env, "cadip:" + ipHash.slice(3, 27), DIA)) > 12) return { erro: "Muitos cadastros desta internet hoje. Tente amanhã ou use outra rede.", st: 429 };
  if ((await contar(env, "cad1:" + hc, 60000)) > 1) return { erro: "Acabei de mandar um código para esse e-mail. Espere 1 minuto para pedir outro.", st: 429 };
  if ((await contar(env, "cad10:" + hc, 10 * 60000)) > 3 || (await contar(env, "cadd:" + hc, DIA)) > 8) return { erro: "Muitos códigos para esse e-mail. Espere um pouco e tente de novo.", st: 429 };
  // Teto do dia: cadastro em massa não pode gastar o limite de e-mails que as outras contas usam para entrar
  if ((await contar(env, "cadtot", DIA)) > MAX_DIA) {
    await alertar(env, "cadastro-cheio", "Mais de " + MAX_DIA + " cadastros pelo link do app em 24 horas. Os novos esperam até amanhã, para não gastar o limite de e-mails do Torvy.");
    return { erro: "Muitos cadastros hoje. Tente de novo amanhã.", st: 429 };
  }
  if ((await todos(env)).filter((p) => p.ok && p.he !== he).length >= MAX_ABERTOS) return { erro: "Muitas contas esperando liberação agora. Tente de novo em alguns dias.", st: 429 };
  const c = await contaDoEmail(env, email), ja = !!c && !c.pendente && !c.fora;
  const t = tokenAleatorio(), k = "cad:" + (await sha256(t)), cod = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
  await guardarCadastro(env, { k, u: agora + CAD_MIN * 60000, nome, email, he, ts: agora, ja, cod: await resumoCod(k, cod), ...(await novoResumoSenha(senha)) });
  const site = String(env.APP_URL || "https://torvy.com.br/").replace(/#.*$/, "");
  const enviado = ja
    ? await enviarEmail(env, email, "Você já tem conta no Torvy",
      emailHtml("Você já tem conta no Torvy", "Alguém tentou criar uma conta com este e-mail, mas ela já existe. Se foi você, entre com o seu e-mail e a sua senha. Não lembra a senha? Toque em \"Esqueci a senha\" na tela de entrar.", "Abrir o Torvy", site, "Se não foi você, ignore este e-mail: nada mudou na sua conta."),
      `Você já tem conta no Torvy. Entre com o seu e-mail e a sua senha em ${site} ou toque em "Esqueci a senha". Se não foi você, ignore este e-mail: nada mudou na sua conta.`)
    : await enviarEmail(env, email, "Seu código do Torvy: " + cod,
      emailHtml("Seu código: " + cod, `Oi, ${nome}. Digite o código ${cod} na tela do Torvy para confirmar este e-mail e criar a sua conta. Ele vale ${CAD_MIN} minutos.`, "Abrir o Torvy", site, "Se não foi você, ignore este e-mail: sem o código, nenhuma conta é criada. Não passe o código para ninguém."),
      `Oi, ${nome}. Seu código para criar a conta no Torvy: ${cod}\nVale ${CAD_MIN} minutos. Se não foi você, ignore este e-mail e não passe o código para ninguém.`);
  if (!enviado) { // não saiu: apaga e libera tentar de novo na hora
    await env.DB.prepare("DELETE FROM dados WHERE k IN (?, ?, ?)").bind(k, "cad1:" + hc, "cad10:" + hc).run();
    return { erro: "O código não saiu: o envio de e-mails está com problema. O responsável já foi avisado. Tente de novo em alguns minutos.", st: 502 };
  }
  return { pedido: t, por: ["e-mail " + mascararEmail(email)], minutos: CAD_MIN };
}

// Confere o código. Devolve {chave, usuario} (conta pronta: a rota cria a sessão), {espera} ou {erro}.
export async function confirmarCadastro(env, corpo, req, base) {
  const p = await lerCadastro(env, corpo.pedido);
  if (!p) return { erro: "Esse código venceu. Volte e peça outro.", st: 401 };
  if ((await contar(env, "cadt:" + p.k.slice(4, 36), CAD_MIN * 60000)) > 5) {
    await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(p.k).run();
    return { erro: "Muitas tentativas. Volte e peça outro código.", st: 401 };
  }
  const cod = String(corpo.codigo || "").replace(/\D/g, "");
  if (p.ja || cod.length !== 6 || (await resumoCod(p.k, cod)) !== p.cod) return { erro: "Esse código não confere. Use o do e-mail mais recente.", st: 400 };
  // apaga num comando só: dois toques ao mesmo tempo não criam a conta duas vezes
  if ((await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(p.k).run()).meta?.changes !== 1) return { erro: "Esse código já foi usado.", st: 401 };
  const c = await contaDoEmail(env, p.email), disp = await idAparelho(corpo.aparelho);
  if (c?.pendente || env.CADASTRO_DIRETO === "sim") {
    const r = await criarConta(env, p, base);
    if (r.erro) return r;
    await registrarConvite(env, c?.pendente ? "aceito" : "cadastro", { email: p.email, nome: p.nome });
    if (!c?.pendente) await avisarDono(env, "Conta nova no Torvy", `${p.nome} (${mascararEmail(p.email)}) criou uma conta pelo link do app e já pode usar.`);
    return r;
  }
  if (c && !c.fora) return { erro: "Esse e-mail já tem conta. Volte e entre com ele.", st: 401 };
  // sem convite: guarda pronta e espera o dono
  const igual = (await todos(env)).find((x) => x.he === p.he), agora = Date.now();
  await gravar(env, { id: igual?.id || tokenAleatorio().slice(0, 16), nome: p.nome, email: p.email, num: "", msg: "", he: p.he, ts: igual?.ok ? igual.ts : agora, ok: true,
    s: p.s, h: p.h, it: p.it, disp, ua: String(req.headers.get("User-Agent") || "").slice(0, 300), pais: String(req.headers.get("CF-IPCountry") || "").slice(0, 2), u: agora + 30 * DIA });
  await destravarTudo(env, p.email);
  if (!igual?.ok) await avisarDono(env, "Conta nova esperando você liberar", `${p.nome} (${mascararEmail(p.email)}) criou uma conta pelo link do app e confirmou o e-mail. Libere ou recuse no Cérebro > Convidar usuário.`);
  return { espera: true, email: mascararEmail(p.email) };
}

// Transforma um cadastro confirmado em conta de verdade, com a senha que a pessoa escolheu
async function criarConta(env, p, base) {
  const c = await contaDoEmail(env, p.email);
  if (c && !c.pendente && !c.fora) return { erro: "Esse e-mail já tem conta no Torvy.", temConta: true, st: 409 };
  let chave = c?.pendente ? c.chave : "";
  if (!chave) { const r = await adicionarConvidado(env, { nome: p.nome, email: p.email }, base, { semEmail: true }); if (r.erro) return { erro: r.erro, st: 400 }; chave = r.chave; }
  if (await convidadoBloqueado(env, chave)) return { erro: "Seu acesso de teste foi pausado pelo dono do Torvy.", st: 403 };
  const r = await definirAcesso(env, chave, { email: p.email }, { s: p.s, h: p.h, it: p.it });
  if (r.erro) return { erro: r.erro, st: 400 };
  await env.DB.prepare("DELETE FROM dados WHERE k = ? OR ((k >= 'mailtok:' AND k < 'mailtok;') AND v LIKE ?)").bind("convmail:" + chave, chave + "|%").run(); // convite que sobrou não vale mais
  await destravarTudo(env, r.usuario, p.email);
  return { chave, usuario: r.usuario };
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
  return (await todos(env)).filter((p) => p.ok).map(({ id, nome, email, num, msg, ts, h }) => ({ id, nome, email, num, msg, ts, conta: !!h }));
}
export async function decidirPedido(env, corpo, base) {
  const p = (await todos(env)).find((x) => x.id === String(corpo.id || "") && x.ok);
  if (!p) return { erro: "Esse pedido não existe mais.", st: 404 };
  if (corpo.acao === "aprovar" && p.h) { // conta criada pela pessoa: já tem senha e e-mail confirmado, é só liberar
    const r = await criarConta(env, p, base), apagar = () => env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("pacesso:" + p.id).run();
    if (r.temConta) { await apagar(); return { ok: true, aviso: r.erro + " A pessoa entra com ele ou usa Esqueci a senha." }; }
    if (r.erro) return { erro: r.erro, st: r.st || 400 };
    await apagar();
    // o aparelho em que ela confirmou o código já fica conhecido: a primeira entrada não pede outro código
    if (p.disp) await registrarAparelho(env, r.chave, p.disp, new Request("https://torvy.com.br/", { headers: { "User-Agent": p.ua || "", "CF-IPCountry": p.pais || "" } }));
    await registrarConvite(env, "autorizado", { email: p.email, nome: p.nome });
    const site = String(env.APP_URL || "https://torvy.com.br/").replace(/#.*$/, "");
    const enviado = await enviarEmail(env, p.email, "Sua conta no Torvy foi liberada",
      emailHtml("Sua conta foi liberada", `Oi, ${p.nome}. Está tudo pronto: entre com o seu e-mail e a senha que você criou.`, "Entrar no Torvy", site, "Não lembra a senha? Toque em \"Esqueci a senha\" na tela de entrar."),
      `Oi, ${p.nome}. Sua conta no Torvy foi liberada. Entre com o seu e-mail e a senha que você criou: ${site}`);
    return { ok: true, enviado, aviso: enviado ? "Conta liberada. A pessoa foi avisada por e-mail." : "Conta liberada, mas o e-mail de aviso não saiu. Avise a pessoa: ela já pode entrar." };
  }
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
