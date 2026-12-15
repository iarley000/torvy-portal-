// Relatório mensal de finanças por e-mail: todo dia 2, às 20h de Brasília, com o mês anterior
// comparado ao mês de antes dele. Vai para o e-mail da conta e para o e-mail alternativo de Ajustes.
// Só lê os dados da pessoa; nada sai para fora além do e-mail que ela mesma cadastrou.
// Mesmo padrão da marca dos relatórios em Word (relatorios/torvy-relatorio.js): faixa escura com a logo oficial,
// o especialista se apresenta, assinatura do titular e rodapé da LGPD. O e-mail leva o relatório completo do mês em .docx.
import { montar, docx, ORDEM_DEPS, INICIO_PADRAO, CONTATO, deBase64 } from "../../relatorios/torvy-relatorio.js";
import { LOGO_PNG_B64 } from "../../relatorios/logo.js";
const b64 = (u8) => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s); };
// Relatório completo do mês (os 4 especialistas) em Word, para anexar
export function anexoMes(S, ano, mes, ateDia = 0) {
  const de = mesKey(ano, mes) + "-01", fimMes = new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate(), ate = mesKey(ano, mes) + "-" + pad(ateDia || fimMes);
  const inicio = S.cfg?.relInicio || INICIO_PADRAO, nome = MESES[mes][0].toUpperCase() + MESES[mes].slice(1) + " de " + ano;
  const op = { de: de < inicio ? (inicio > ate ? ate : inicio) : de, ate, nome, hoje: ate, geradoEm: new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 16).replace(/(\d+)-(\d+)-(\d+)T/, "$3/$2/$1 às ") };
  const fichas = ORDEM_DEPS.map((d) => montar(S, d, op)).filter((f, i) => i === 0 || !f.vazio);
  const arq = docx(fichas, { logo: deBase64(LOGO_PNG_B64), titulo: "Relatório mensal · " + nome + " · Torvy" });
  return { filename: `Torvy-relatorio-mensal-${mesKey(ano, mes)}.docx`, content: b64(arq) };
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const pad = (n) => String(n).padStart(2, "0");
const brl = (v) => (Math.round((+v || 0) * 100) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (v) => Math.round(v * 100) + "%";
const esc = (x) => String(x ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const EMAIL_OK = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[a-z]{2,}$/i;
const mesKey = (ano, mes) => { const d = new Date(Date.UTC(ano, mes, 1)); return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1); };
const mesNome = (mk) => MESES[+mk.slice(5, 7) - 1];
// Agora em Brasília (UTC-3, sem horário de verão desde 2019)
export const brasilia = (ms = Date.now()) => { const d = new Date(ms - 3 * 3600000); return { ano: d.getUTCFullYear(), mes: d.getUTCMonth(), dia: d.getUTCDate(), h: d.getUTCHours(), m: d.getUTCMinutes() }; };

// Números do mês (ano, mes 0-11). ateDia: só até esse dia (relatório parcial do teste), e o mês anterior no mesmo período.
export function dadosRelatorio(S, ano, mes, ateDia = 0) {
  const mk = mesKey(ano, mes), ak = mesKey(ano, mes - 1), tx = (Array.isArray(S.tx) ? S.tx : []).filter((x) => !x.emp && x && typeof x.d === "string");
  const doMes = (k) => tx.filter((x) => x.d.startsWith(k) && (!ateDia || +x.d.slice(8, 10) <= ateDia));
  const soma = (l, t) => l.filter((x) => x.tipo === t).reduce((a, x) => a + (+x.val || 0), 0);
  const porCat = (l) => { const o = {}; for (const x of l) if (x.tipo === "saida") o[x.cat || "Outros"] = (o[x.cat || "Outros"] || 0) + (+x.val || 0); return o; };
  const L = doMes(mk), A = doMes(ak), gasto = soma(L, "saida"), entrada = soma(L, "entrada"), gastoAnt = soma(A, "saida"), entradaAnt = soma(A, "entrada");
  const cat = porCat(L), catAnt = porCat(A), orc = S.orc || {};
  const cats = [...new Set([...Object.keys(cat), ...Object.keys(catAnt)])].map((c) => ({ c, v: cat[c] || 0, ant: catAnt[c] || 0, lim: +orc[c] || 0 })).filter((x) => x.v || x.ant).sort((a, b) => b.v - a.v || b.ant - a.ant);
  const cartoes = (Array.isArray(S.cartoes) ? S.cartoes : []).map((c) => ({ n: c.n, band: c.band, lim: +c.lim || 0, v: L.filter((x) => x.cartao === c.id && x.tipo === "saida").reduce((a, x) => a + (+x.val || 0), 0), ant: A.filter((x) => x.cartao === c.id && x.tipo === "saida").reduce((a, x) => a + (+x.val || 0), 0) })).filter((c) => c.v || c.ant);
  const top = L.filter((x) => x.tipo === "saida").sort((a, b) => b.val - a.val).slice(0, 5).map((x) => ({ d: x.d, desc: x.desc || x.cat, cat: x.cat, v: +x.val }));
  const dias = ateDia || new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate();
  const prox = mesKey(ano, mes + 1), idx = (k) => +k.slice(0, 4) * 12 + (+k.slice(5, 7) - 1);
  const contasProx = (Array.isArray(S.contas) ? S.contas : []).filter((c) => !c.parc || (idx(prox) - idx(c.ini || prox) >= 0 && idx(prox) - idx(c.ini || prox) < c.parc)).reduce((a, c) => a + (+c.val || 0), 0);
  const variacoes = cats.filter((x) => x.ant > 0 || x.v > 0).map((x) => ({ ...x, dif: x.v - x.ant }));
  const subiu = [...variacoes].sort((a, b) => b.dif - a.dif)[0], caiu = [...variacoes].sort((a, b) => a.dif - b.dif)[0];
  return {
    mk, ak, nome: mesNome(mk), nomeAnt: mesNome(ak), ano: +mk.slice(0, 4), parcial: !!ateDia, ateDia, dias,
    gasto, entrada, saldo: entrada - gasto, gastoAnt, entradaAnt, saldoAnt: entradaAnt - gastoAnt,
    taxa: entrada > 0 ? (entrada - gasto) / entrada : null, mediaDia: gasto / dias, n: L.filter((x) => x.tipo === "saida").length,
    cats, cartoes, top, teto: +(S.cfg?.teto) || 0, contasProx, nomeProx: mesNome(prox),
    subiu: subiu && subiu.dif > 0 ? subiu : null, caiu: caiu && caiu.dif < 0 ? caiu : null,
    melhor: gastoAnt > 0 ? gasto < gastoAnt : null, vazio: !L.length && !A.length,
  };
}

// Frase principal: elogia quando o mês foi melhor, sem julgar quando foi pior
export function manchete(D, nomePessoa) { const t = manchete0(D, nomePessoa); return t.replace(/^(🎉 )?([a-zà-ú])/, (m, e, l) => (e || "") + l.toUpperCase()); }
function manchete0(D, nomePessoa) {
  const quem = nomePessoa ? nomePessoa + ", " : "";
  if (D.melhor === true) { const eco = D.gastoAnt - D.gasto; return `🎉 ${quem}você gastou ${brl(eco)} a menos que em ${D.nomeAnt}${D.parcial ? " no mesmo período" : ""} (${pct(eco / D.gastoAnt)} menos). Mês melhor, parabéns!`; }
  if (D.melhor === false) { const a = D.gasto - D.gastoAnt; return `${quem}você gastou ${brl(a)} a mais que em ${D.nomeAnt}${D.parcial ? " no mesmo período" : ""}. Dá para virar o jogo: veja abaixo onde o dinheiro foi.`; }
  if (D.saldo > 0) return `${quem}você fechou ${D.parcial ? "o período" : D.nome} com ${brl(D.saldo)} sobrando. Muito bem!`;
  return `${quem}aqui está o resumo de ${D.nome}.`;
}
function dica(D) {
  if (D.subiu && D.subiu.dif >= 20) return `${D.subiu.c} foi o que mais subiu (+${brl(D.subiu.dif)}). Defina um limite para ${D.subiu.c} no app e o Torvy avisa quando chegar perto.`;
  const passou = D.cats.find((x) => x.lim && x.v > x.lim);
  if (passou) return `${passou.c} passou do limite em ${brl(passou.v - passou.lim)}. Vale rever esse limite ou cortar um pouco em ${D.nomeProx}.`;
  if (D.taxa !== null && D.taxa >= 0.2) return `Você guardou ${pct(D.taxa)} do que entrou. A meta clássica é 20%: você já está lá. Que tal separar esse valor logo no dia do pagamento?`;
  if (D.taxa !== null && D.taxa > 0) return `Você guardou ${pct(D.taxa)} do que entrou. Tente chegar a 20% em ${D.nomeProx}: corte primeiro o que mais pesou.`;
  if (D.contasProx > 0) return `Em ${D.nomeProx} já tem ${brl(D.contasProx)} em contas fixas e parcelas. Deixe esse valor reservado.`;
  return "Registre todo gasto na hora (WhatsApp ou app): quanto mais completo, melhor o relatório do mês que vem.";
}
const seta = (v, ant) => { if (!ant && !v) return ""; if (!ant) return "novo"; const p = (v - ant) / ant; if (Math.abs(p) < 0.01) return "="; return (p < 0 ? "▼ " : "▲ ") + Math.abs(Math.round(p * 100)) + "%"; };
const corSeta = (v, ant) => (!ant || v === ant ? "#888888" : v < ant ? "#127a3a" : "#b3261e");

export function relatorioHtml(D, { nomePessoa = "", link = "https://torvy.com.br", teste = false } = {}) {
  const titulo = D.parcial ? `Seu relatório de ${D.nome} até o dia ${D.ateDia}` : `Seu relatório de ${D.nome} de ${D.ano}`;
  const card = (rotulo, valor, sub, cor) => `<td width="33%" style="padding:6px" valign="top"><div style="background:#f6f6f6;border-radius:14px;padding:14px 12px"><div style="font-size:12px;color:#666666;margin:0 0 4px">${rotulo}</div><div style="font-size:18px;font-weight:700;color:#111111;white-space:nowrap">${valor}</div>${sub ? `<div style="font-size:12px;color:${cor || "#888888"};margin-top:4px">${sub}</div>` : ""}</div></td>`;
  const max = Math.max(1, ...D.cats.map((x) => Math.max(x.v, x.ant)));
  const linhaCat = (x) => `<tr><td style="padding:8px 0;font-size:14px;color:#111111" width="34%">${esc(x.c)}</td><td style="padding:8px 8px" width="40%"><div style="background:#eeeeee;border-radius:6px;height:8px;overflow:hidden"><div style="background:${x.lim && x.v > x.lim ? "#b3261e" : "#111111"};height:8px;width:${Math.max(2, Math.round((x.v / max) * 100))}%"></div></div>${x.lim ? `<div style="font-size:11px;color:#888888;margin-top:3px">limite ${brl(x.lim)}</div>` : ""}</td><td style="padding:8px 0;font-size:14px;text-align:right;white-space:nowrap" width="26%"><b>${brl(x.v)}</b><br><span style="font-size:12px;color:${corSeta(x.v, x.ant)}">${seta(x.v, x.ant)}</span></td></tr>`;
  const sec = (t) => `<h2 style="font-size:16px;margin:26px 0 8px;color:#111111">${t}</h2>`;
  const partes = [
    `<p style="font-size:15px;line-height:1.6;margin:0 0 16px;color:#333333">${esc(manchete(D, nomePessoa))}</p>`,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 -6px"><tr>${card("Gastou", brl(D.gasto), D.gastoAnt ? seta(D.gasto, D.gastoAnt) + " vs " + D.nomeAnt : "", corSeta(D.gasto, D.gastoAnt))}${card("Entrou", brl(D.entrada), D.entradaAnt ? "era " + brl(D.entradaAnt) : "")}${card(D.saldo >= 0 ? "Economia" : "Faltou", brl(Math.abs(D.saldo)), D.taxa !== null && D.saldo > 0 ? pct(D.taxa) + " do que entrou" : "", D.saldo >= 0 ? "#127a3a" : "#b3261e")}</tr></table>`,
    `<p style="font-size:13px;color:#666666;margin:10px 0 0">${D.n} gasto(s) · média de ${brl(D.mediaDia)} por dia${D.teto ? ` · teto do mês ${brl(D.teto)} (${D.gasto > D.teto ? "passou " + brl(D.gasto - D.teto) : "sobrou " + brl(D.teto - D.gasto)})` : ""}</p>`,
  ];
  if (D.cats.length) partes.push(sec("Por categoria") + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${D.cats.map(linhaCat).join("")}</table>`);
  if (D.cartoes.length) partes.push(sec("Por cartão") + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${D.cartoes.map((c) => `<tr><td style="padding:7px 0;font-size:14px;border-bottom:1px solid #f0f0f0">💳 ${esc(c.n)}${c.band && c.band !== c.n ? ` <span style="font-size:11px;border:1px solid #111111;border-radius:5px;padding:0 5px">${esc(c.band)}</span>` : ""}</td><td style="padding:7px 0;font-size:14px;text-align:right;border-bottom:1px solid #f0f0f0;white-space:nowrap"><b>${brl(c.v)}</b>${c.lim ? `<span style="color:#888888"> de ${brl(c.lim)}</span>` : ""} <span style="font-size:12px;color:${corSeta(c.v, c.ant)}">${seta(c.v, c.ant)}</span></td></tr>`).join("")}</table>`);
  if (D.top.length) partes.push(sec("Maiores gastos") + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${D.top.map((x) => `<tr><td style="padding:6px 0;font-size:14px;border-bottom:1px solid #f0f0f0">${esc(x.desc)} <span style="color:#888888;font-size:12px">· ${x.d.slice(8, 10)}/${x.d.slice(5, 7)} · ${esc(x.cat)}</span></td><td style="padding:6px 0;font-size:14px;text-align:right;border-bottom:1px solid #f0f0f0;white-space:nowrap">${brl(x.v)}</td></tr>`).join("")}</table>`);
  const comp = [D.caiu ? `✅ ${esc(D.caiu.c)} caiu ${brl(-D.caiu.dif)}` : "", D.subiu ? `⚠️ ${esc(D.subiu.c)} subiu ${brl(D.subiu.dif)}` : "", D.contasProx ? `📅 ${esc(D.nomeProx[0].toUpperCase() + D.nomeProx.slice(1))} já tem ${brl(D.contasProx)} em contas fixas e parcelas` : ""].filter(Boolean);
  if (comp.length) partes.push(sec(`Comparado com ${D.nomeAnt}`) + `<p style="font-size:14px;line-height:1.8;margin:0;color:#333333">${comp.join("<br>")}</p>`);
  partes.push(`<div style="background:#111111;color:#ffffff;border-radius:14px;padding:16px 18px;margin:26px 0 0"><div style="font-size:12px;color:#bbbbbb;margin:0 0 4px">Dica para ${esc(D.parcial ? "o resto do mês" : D.nomeProx)}</div><div style="font-size:14.5px;line-height:1.55">${esc(dica(D))}</div></div>`);
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(titulo)}</title></head>
<body style="margin:0;padding:0;background:#f2f2f2;font-family:Arial,Helvetica,sans-serif;color:#111111">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(manchete(D, nomePessoa)).slice(0, 120)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f2f2;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e6e6e6">
<tr><td style="background:#111111;padding:22px 28px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td><img src="https://torvy.com.br/relatorios/logo-branco.png" width="150" height="45" alt="torvy.AI" style="display:block;border:0;width:150px;height:45px"></td>
<td align="right" style="font-size:12px;letter-spacing:.12em;font-weight:700;color:#ffffff">${teste ? "TESTE · " : ""}FINANÇAS<br><span style="font-weight:400;letter-spacing:0;color:#bbbbbb">Relatório mensal</span></td></tr></table></td></tr>
<tr><td style="padding:28px 28px 8px">
<h1 style="font-size:22px;line-height:1.3;margin:0 0 6px;color:#111111">${esc(titulo)}</h1>
<p style="font-size:14px;line-height:1.55;margin:0 0 16px;color:#666666">Oi${nomePessoa ? ", " + esc(nomePessoa.split(" ")[0]) : ""}! Sou o Torvy, seu assessor financeiro pessoal. Este é o seu relatório de ${esc(D.nome)}. O relatório completo, com os quatro especialistas e pronto para imprimir, vai em anexo (Word).</p>
${partes.join("\n")}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 0"><tr><td style="background:#111111;border-radius:12px"><a href="${esc(link)}" style="display:inline-block;padding:14px 24px;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px">Abrir o Torvy</a></td></tr></table>
</td></tr>
<tr><td style="padding:22px 28px 26px"><hr style="border:0;border-top:1px solid #eeeeee;margin:0 0 16px">
<p style="font-size:13px;color:#111111;margin:0 0 14px"><b>${esc(nomePessoa || "Titular dos dados")}</b><br><span style="color:#888888;font-size:12px">Titular dos dados · relatório gerado automaticamente pelo Torvy</span></p>
<p style="font-size:11.5px;line-height:1.6;color:#888888;margin:0"><b style="color:#111111">torvy.AI</b> · Para quem não tem tempo para perder tempo.<br>Você recebe este relatório todo dia 2, às 20h. Para parar ou trocar o e-mail, use Ajustes &gt; Relatórios no app.<br>Documento pessoal e confidencial, feito só com o que você registrou no Torvy; não é orientação financeira. Dados tratados conforme a LGPD (Lei 13.709/2018), sem venda nem compartilhamento com terceiros. Acesso, correção, exportação ou exclusão: Ajustes &gt; Privacidade no app ou ${CONTATO}.</p>
</td></tr></table></td></tr></table></body></html>`;
}

export function relatorioTexto(D, nomePessoa = "") {
  const l = [D.parcial ? `Seu relatório de ${D.nome} até o dia ${D.ateDia}` : `Seu relatório de ${D.nome} de ${D.ano}`, "", manchete(D, nomePessoa), "",
    `Gastou: ${brl(D.gasto)}${D.gastoAnt ? ` (${D.nomeAnt}: ${brl(D.gastoAnt)})` : ""}`, `Entrou: ${brl(D.entrada)}`, `${D.saldo >= 0 ? "Economia" : "Faltou"}: ${brl(Math.abs(D.saldo))}${D.taxa !== null && D.saldo > 0 ? ` (${pct(D.taxa)} do que entrou)` : ""}`];
  if (D.cats.length) l.push("", "Por categoria:", ...D.cats.map((x) => `- ${x.c}: ${brl(x.v)} (${seta(x.v, x.ant) || "-"})`));
  if (D.cartoes.length) l.push("", "Por cartão:", ...D.cartoes.map((c) => `- ${c.n}: ${brl(c.v)}${c.lim ? ` de ${brl(c.lim)}` : ""}`));
  if (D.top.length) l.push("", "Maiores gastos:", ...D.top.map((x) => `- ${x.desc}: ${brl(x.v)}`));
  l.push("", "Dica: " + dica(D), "", "Para parar ou trocar o e-mail: Ajustes > Relatório mensal no app.");
  return l.join("\n");
}

const cap1 = (x) => x[0].toUpperCase() + x.slice(1);
const assunto = (D) => (D.melhor ? `🎉 ${cap1(D.nome)}: você gastou ${brl(D.gastoAnt - D.gasto)} a menos que em ${D.nomeAnt}` : `Seu relatório de ${D.nome}: você gastou ${brl(D.gasto)}` + (D.saldo > 0 ? ` e guardou ${brl(D.saldo)}` : ""));
// Para quem vai: e-mail da conta e e-mail alternativo de Ajustes (sem repetir)
export async function destinosRelatorio(env, k, S, emailDaConta) {
  const conta = k === "estado" ? "dono" : k.slice(7);
  const l = [String(S.cfg?.emailAlt || "").trim().toLowerCase(), await emailDaConta(env, conta).catch(() => "")].map((x) => String(x || "").trim().toLowerCase()).filter((x) => EMAIL_OK.test(x));
  return [...new Set(l)];
}

// Roda a cada volta do agendador: dia 2 a partir das 20h (e dias 3 e 4, se o agendador estava parado), uma vez por mês por conta.
export async function rodarRelatorios(env, { lerEstado, enviarEmail, emailDaConta, agoraMs = Date.now(), link }) {
  if (!env.RESEND_API_KEY) return [];
  const b = brasilia(agoraMs);
  if (!((b.dia === 2 && b.h >= 20) || b.dia === 3 || b.dia === 4)) return [];
  const ref = new Date(Date.UTC(b.ano, b.mes - 1, 1)), ano = ref.getUTCFullYear(), mes = ref.getUTCMonth(), mk = mesKey(ano, mes), feitos = [];
  const r = await env.DB.prepare("SELECT k FROM dados WHERE k = 'estado' OR (k >= 'estado:' AND k < 'estado;')").all();
  for (const { k } of r.results || []) {
    const marca = "relmes:" + k + ":" + mk;
    if (await env.DB.prepare("SELECT k FROM dados WHERE k = ?").bind(marca).first()) continue;
    const { S } = await lerEstado(env, k);
    if (S.cfg?.relMensal === false) continue;
    const para = await destinosRelatorio(env, k, S, emailDaConta); if (!para.length) continue;
    const D = dadosRelatorio(S, ano, mes); if (D.vazio) continue;
    // marca antes de mandar: duas voltas do agendador ao mesmo tempo não mandam dois e-mails
    const ins = await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, 'enviando', ?) ON CONFLICT(k) DO NOTHING").bind(marca, agoraMs).run();
    if (!ins?.meta?.changes) continue;
    const nome = S.cfg?.nome || "", oks = [];
    let anexo = null; try { anexo = anexoMes(S, ano, mes); } catch (e) { console.error("anexo do relatório", e); }
    for (const e of para) oks.push(await enviarEmail(env, e, assunto(D), relatorioHtml(D, { nomePessoa: nome, link }), relatorioTexto(D, nome), anexo ? [anexo] : undefined));
    await env.DB.prepare("UPDATE dados SET v = ?, u = ? WHERE k = ?").bind(oks.some(Boolean) ? "ok" : "erro", agoraMs, marca).run();
    feitos.push({ k, mk, enviados: oks.filter(Boolean).length });
  }
  return feitos;
}

// Botão "enviar teste agora": mês atual até hoje, comparado com o mesmo período do mês anterior
export async function relatorioTeste(env, k, S, { enviarEmail, emailDaConta, agoraMs = Date.now(), link }) {
  if (!env.RESEND_API_KEY) return { erro: "O envio de e-mail ainda não está ligado (falta RESEND_API_KEY no Cloudflare)." };
  const para = await destinosRelatorio(env, k, S, emailDaConta);
  if (!para.length) return { erro: "Coloque um e-mail em Ajustes > Relatório mensal (e-mail alternativo) e salve antes do teste." };
  const ult = await env.DB.prepare("SELECT u FROM dados WHERE k = ?").bind("relteste:" + k).first();
  if (ult && agoraMs - Number(ult.u) < 60000) return { erro: "Espere um minuto para mandar outro teste.", st: 400 };
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO UPDATE SET u = excluded.u").bind("relteste:" + k, agoraMs).run();
  const b = brasilia(agoraMs), D = dadosRelatorio(S, b.ano, b.mes, b.dia), nome = S.cfg?.nome || "";
  let anexo = null; try { anexo = anexoMes(S, b.ano, b.mes, b.dia); } catch (e) { console.error("anexo do relatório", e); }
  const oks = []; for (const e of para) oks.push(await enviarEmail(env, e, `[Teste] Seu relatório de ${D.nome} até hoje`, relatorioHtml(D, { nomePessoa: nome, link, teste: true }), relatorioTexto(D, nome), anexo ? [anexo] : undefined));
  const mascara = (e) => e.replace(/^(.)[^@]*(@.*)$/, "$1***$2");
  return oks.some(Boolean) ? { ok: true, para: para.filter((_, i) => oks[i]).map(mascara) } : { erro: "Não deu para mandar o e-mail agora. Confira a RESEND_API_KEY e o domínio no Resend.", st: 502 };
}
