// Relatórios do Torvy: um por especialista, no mesmo padrão da marca, em Word (.docx) A4 pronto para imprimir.
// O MESMO arquivo é usado pelo app (botão "Exportar relatório" em cada página) e pelo servidor (WhatsApp e relatório
// diário no horário de cada pessoa). Sem bibliotecas: o .docx é montado aqui (XML + ZIP), então funciona no navegador
// e no Cloudflare Worker igual.
//
// montar(S, dep, { de, ate, hoje, pessoa }) -> ficha do relatório (números e leitura do especialista)
// docx(fichas, { pessoa, titulo, logo }) -> Uint8Array do arquivo .docx (uma ou várias fichas, uma por página)
// textoWhats(ficha) -> resumo curto para o WhatsApp

export const EQUIPE_REL = {
  fin: { n: "Torvy", area: "Finanças", papel: "seu assessor financeiro pessoal" },
  rot: { n: "Rafael", area: "Treino", papel: "seu personal de treino" },
  die: { n: "Marina", area: "Dieta", papel: "sua nutricionista de bolso", a: "a" },
  ag: { n: "Bruno", area: "Rotina e agenda", papel: "seu organizador de rotina" },
};
export const ORDEM_DEPS = ["fin", "rot", "die", "ag"];
export const INICIO_PADRAO = "2026-12-14"; // "relatório a partir de hoje" (pedido de 14/12/2026, Brasília)
export const CONTATO = "torvy.app@outlook.com";

// ---------- datas e números ----------
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
const dt = (s) => new Date(s + "T12:00:00Z");
const somaDias = (s, n) => { const d = dt(s); d.setUTCDate(d.getUTCDate() + n); return ymd(d); };
const dias = (de, ate) => Math.round((dt(ate) - dt(de)) / 86400000) + 1;
const dm = (s) => s.slice(8, 10) + "/" + s.slice(5, 7);
const dmy = (s) => dm(s) + "/" + s.slice(0, 4);
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const MES_C = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const hojeBr = (ms = Date.now()) => new Date(ms - 3 * 3600000).toISOString().slice(0, 10);
const brl = (v) => (Math.round((+v || 0) * 100) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/ /g, " ");
const pct = (v) => (Number.isFinite(v) ? Math.round(v * 100) + "%" : "–");
const n1 = (v) => (Math.round(v * 10) / 10).toLocaleString("pt-BR", { maximumFractionDigits: 1 });
const arr = (x) => (Array.isArray(x) ? x : []);
const TREINO = /trein|academia|muscula|corrid|corri\b|pedal|nata[cç]|crossfit|perna|bra[cç]o|cardio|exerc[ií]c|caminhad|alongament/i;

// Período: "dia" (hoje), "semana" (7 dias), "mes" (mês atual), "ontem", "tudo" (desde o início). Nunca antes do início dos relatórios.
export function periodo(tipo, hoje = hojeBr(), inicio = INICIO_PADRAO) {
  let de, ate = hoje, nome;
  if (tipo === "ontem") { de = ate = somaDias(hoje, -1); nome = "Ontem, " + dmy(de); }
  else if (tipo === "dia") { de = hoje; nome = "Hoje, " + dmy(hoje); }
  else if (tipo === "semana") { de = somaDias(hoje, -6); nome = "Últimos 7 dias"; }
  else if (tipo === "tudo") { de = inicio || "2000-01-01"; nome = "Desde " + dmy(de); }
  else { de = hoje.slice(0, 8) + "01"; nome = MESES[+hoje.slice(5, 7) - 1][0].toUpperCase() + MESES[+hoje.slice(5, 7) - 1].slice(1) + " de " + hoje.slice(0, 4); }
  if (inicio && de < inicio) de = inicio;
  if (de > ate) de = ate;
  return { de, ate, nome, tipo, txt: de === ate ? dmy(de) : `${dmy(de)} a ${dmy(ate)}` };
}

// ---------- fichas por especialista ----------
export function montar(S, dep, op = {}) {
  S = S || {};
  const hoje = op.hoje || hojeBr(), p = op.de ? { de: op.de, ate: op.ate || hoje, nome: op.nome || "", txt: (op.de === (op.ate || hoje) ? dmy(op.de) : `${dmy(op.de)} a ${dmy(op.ate || hoje)}`) } : periodo(op.tipo || "mes", hoje, op.inicio);
  const pessoa = String(op.pessoa || S.cfg?.nome || "").trim();
  const Q = EQUIPE_REL[dep] || EQUIPE_REL.fin;
  const base = { dep, quem: Q, pessoa, periodo: p, hoje, geradoEm: op.geradoEm || "", kpis: [], leitura: [], secoes: [], passos: [] };
  base.titulo = "Relatório de " + Q.area.toLowerCase();
  base.intro = `Oi${pessoa ? ", " + pessoa.split(" ")[0] : ""}! Sou ${Q.a || "o"} ${Q.n}, ${Q.papel}. Este é o seu relatório de ${Q.area.toLowerCase()} (${p.nome ? p.nome.toLowerCase() + ", " : ""}${p.txt}).`;
  const f = { fin: fichaFin, rot: fichaRot, die: fichaDie, ag: fichaAg }[dep] || fichaFin;
  f(S, base, p, hoje);
  base.vazio = !base.kpis.some((k) => k[3]);
  return base;
}

function fichaFin(S, R, p, hoje) {
  const noP = (x) => x && typeof x.d === "string" && x.d >= p.de && x.d <= p.ate;
  const tx = arr(S.tx).filter((x) => !x.emp && noP(x));
  const ent = tx.filter((x) => x.tipo === "entrada"), sai = tx.filter((x) => x.tipo === "saida");
  const E = ent.reduce((a, x) => a + (+x.val || 0), 0), G = sai.reduce((a, x) => a + (+x.val || 0), 0);
  const nd = dias(p.de, p.ate < hoje ? p.ate : hoje);
  const len = dias(p.de, p.ate), antDe = somaDias(p.de, -len), antAte = somaDias(p.de, -1);
  const Gant = arr(S.tx).filter((x) => !x.emp && x.tipo === "saida" && x.d >= antDe && x.d <= antAte).reduce((a, x) => a + (+x.val || 0), 0);
  R.kpis = [["Entrou", brl(E), ent.length + " entrada(s)", E > 0], ["Saiu", brl(G), sai.length + " gasto(s)", G > 0], ["Saldo", brl(E - G), E - G >= 0 ? "no azul" : "no vermelho", E || G, E - G >= 0 ? "bom" : "ruim"], ["Média por dia", brl(G / Math.max(nd, 1)), nd + " dia(s)", G > 0]];
  const cat = {}; for (const x of sai) cat[x.cat || "Outros"] = (cat[x.cat || "Outros"] || 0) + (+x.val || 0);
  const cats = Object.entries(cat).sort((a, b) => b[1] - a[1]), mesInteiro = p.de.slice(8) === "01" && p.de.slice(0, 7) === p.ate.slice(0, 7);
  const orc = S.orc || {};
  R.secoes.push({ titulo: "Para onde foi o dinheiro", tabela: { cab: ["Categoria", "Valor", "% do total", mesInteiro ? "Limite do mês" : ""].filter(Boolean), alinhar: ["l", "r", "r", "r"], linhas: cats.map(([c, v]) => [c, brl(v), pct(v / G), ...(mesInteiro ? [+orc[c] ? brl(+orc[c]) + (v > +orc[c] ? " ⚠" : "") : "–"] : [])]) }, vazio: "Nenhum gasto no período." });
  R.secoes.push({ titulo: "Maiores gastos", tabela: { cab: ["Data", "Descrição", "Categoria", "Valor"], alinhar: ["l", "l", "l", "r"], linhas: [...sai].sort((a, b) => b.val - a.val).slice(0, 8).map((x) => [dm(x.d), x.desc || x.cat, x.cat || "Outros", brl(x.val)]) }, vazio: "Nenhum gasto no período." });
  if (ent.length) R.secoes.push({ titulo: "Entradas", tabela: { cab: ["Data", "Descrição", "Valor"], alinhar: ["l", "l", "r"], linhas: ent.slice(-10).map((x) => [dm(x.d), x.desc || "Entrada", brl(x.val)]) } });
  const cartoes = arr(S.cartoes).map((c) => { const g = sai.filter((x) => x.cartao === c.id).reduce((a, x) => a + (+x.val || 0), 0); return [c.n + (c.band && c.band !== c.n ? " (" + c.band + ")" : ""), brl(g), +c.lim ? brl(+c.lim) : "–", g]; }).filter((x) => x[3] > 0);
  if (cartoes.length) R.secoes.push({ titulo: "Cartões", tabela: { cab: ["Cartão", "Gasto no período", "Limite / valor do mês"], alinhar: ["l", "r", "r"], linhas: cartoes.map((x) => x.slice(0, 3)) } });
  const mk = p.ate.slice(0, 7), idx = (k) => +k.slice(0, 4) * 12 + +k.slice(5, 7) - 1, parcOk = (c, k) => !c.parc || (idx(k) - idx(c.ini || k) >= 0 && idx(k) - idx(c.ini || k) < c.parc);
  const contas = arr(S.contas).filter((c) => parcOk(c, mk));
  if (contas.length) R.secoes.push({ titulo: "Contas do mês", tabela: { cab: ["Dia", "Conta", "Valor", "Situação"], alinhar: ["l", "l", "r", "l"], linhas: [...contas].sort((a, b) => a.dia - b.dia).map((c) => [String(c.dia), c.n + (c.parc ? ` (${idx(mk) - idx(c.ini || mk) + 1}/${c.parc})` : ""), brl(c.val), c.pagos?.[mk] ? "Paga" : (+c.dia < +hoje.slice(8) && mk === hoje.slice(0, 7) ? "Atrasada" : "Em aberto")]) } });
  const prox = [1, 2, 3].map((i) => { const d = dt(hoje.slice(0, 8) + "15"); d.setUTCMonth(d.getUTCMonth() + i); const k = ymd(d).slice(0, 7); const parc = arr(S.tx).filter((x) => x.parc && x.tipo === "saida" && x.d.startsWith(k)).reduce((a, x) => a + (+x.val || 0), 0); const fix = arr(S.contas).filter((c) => parcOk(c, k)).reduce((a, c) => a + (+c.val || 0), 0); return [MESES[+k.slice(5) - 1] + "/" + k.slice(2, 4), brl(parc), brl(fix), brl(parc + fix), parc + fix]; });
  if (prox.some((x) => x[4] > 0)) R.secoes.push({ titulo: "Já comprometido nos próximos meses", tabela: { cab: ["Mês", "Parcelas", "Contas fixas", "Total"], alinhar: ["l", "r", "r", "r"], linhas: prox.map((x) => x.slice(0, 4)) } });
  const rec = arr(S.receber).filter((r) => (r.fixo ? (r.ini || mk) <= mk : r.mes === mk) && !(r.recebidos || {})[mk]);
  if (rec.length) R.secoes.push({ titulo: "A receber este mês", tabela: { cab: ["Dia", "De quem / o quê", "Valor"], alinhar: ["l", "l", "r"], linhas: rec.map((r) => [String(r.dia), r.n, brl(r.val)]) } });
  // leitura do Torvy
  const L = R.leitura;
  if (!tx.length) L.push("Ainda não tenho lançamentos neste período. Mande cada gasto no WhatsApp na hora (ex.: \"gastei 32 no almoço\") e o próximo relatório sai completo.");
  else {
    L.push(E - G >= 0 ? `Você fechou o período com ${brl(E - G)} sobrando${E > 0 ? `: guardou ${pct((E - G) / E)} do que entrou` : ""}.` : `Saiu ${brl(G - E)} a mais do que entrou neste período${E === 0 ? " (nenhuma entrada registrada: se recebeu algo, me mande \"recebi ...\")" : ""}.`);
    if (cats.length) L.push(`${cats[0][0]} foi o maior peso: ${brl(cats[0][1])}, ${pct(cats[0][1] / G)} dos gastos.`);
    if (Gant > 0 && G > 0) L.push(G <= Gant ? `Gastou ${brl(Gant - G)} a menos que no período anterior de mesmo tamanho (${pct((Gant - G) / Gant)} menos). Muito bem.` : `Gastou ${brl(G - Gant)} a mais que no período anterior de mesmo tamanho (+${pct((G - Gant) / Gant)}).`);
    const teto = +S.cfg?.teto; if (teto && mesInteiro) { const dm0 = new Date(Date.UTC(+mk.slice(0, 4), +mk.slice(5, 7), 0)).getUTCDate(), passou = Math.min(1, nd / dm0); L.push(G > teto ? `Passou do teto do mês (${brl(teto)}) em ${brl(G - teto)}.` : `Usou ${pct(G / teto)} do teto de ${brl(teto)} com ${pct(passou)} do mês passado${G / teto > passou + 0.1 ? ": acima do ritmo, segure os próximos dias" : ": dentro do ritmo"}.`); }
    const futuro = prox[0][4]; if (futuro > 0) L.push(`Para ${prox[0][0]} já estão comprometidos ${prox[0][3]} entre parcelas e contas fixas.`);
  }
  if (cats.length && G >= 300 && cats[0][1] / G > 0.35 && !+orc[cats[0][0]]) R.passos.push(`Defina um limite para ${cats[0][0]}: mande no WhatsApp "teto de ${cats[0][0].toLowerCase()} ${Math.round(cats[0][1] * 0.9 / 10) * 10}".`);
  if (!arr(S.receber).length && !ent.length) R.passos.push("Conte o que você recebe para eu prever o fim do mês: \"vou receber 3000 de salário todo dia 5\".");
  if (!+S.cfg?.teto) R.passos.push("Combine um teto de gastos do mês: \"meu teto é 3000 por mês\".");
  R.passos.push("Registre tudo na hora pelo WhatsApp: texto, áudio ou print do comprovante.");
  R.passos = R.passos.slice(0, 3);
}

function fichaRot(S, R, p, hoje) {
  const habT = arr(S.hab).filter((h) => TREINO.test(h.n || ""));
  const sessoes = []; for (const h of habT) for (const [d, v] of Object.entries(h.done || {})) if (v && d >= p.de && d <= p.ate) sessoes.push([d, h.n]);
  sessoes.sort((a, b) => a[0].localeCompare(b[0]));
  const nd = dias(p.de, p.ate < hoje ? p.ate : hoje), porSem = sessoes.length / Math.max(nd / 7, 1 / 7) ;
  const P = arr(S.peso).filter((x) => x && x.d).sort((a, b) => a.d.localeCompare(b.d)), noP = P.filter((x) => x.d >= p.de && x.d <= p.ate), ult = P.filter((x) => x.d <= p.ate).at(-1);
  const dif = noP.length > 1 ? noP.at(-1).kg - noP[0].kg : null, meta = +S.cfg?.metaPeso || 0;
  R.kpis = [["Treinos", String(sessoes.length), nd >= 7 ? n1(Math.min(porSem, 99)) + " por semana" : "no período", sessoes.length > 0], ["Dias treinados", String(new Set(sessoes.map((x) => x[0])).size), "de " + nd + " dia(s)", sessoes.length > 0], ["Peso atual", ult ? n1(ult.kg) + " kg" : "–", ult ? "em " + dm(ult.d) : "sem registro", !!ult], ["Variação", dif === null ? "–" : (dif > 0 ? "+" : "") + n1(dif) + " kg", meta && ult ? "meta " + n1(meta) + " kg" : "no período", dif !== null]];
  R.secoes.push({ titulo: "Treinos registrados", tabela: { cab: ["Data", "Treino"], alinhar: ["l", "l"], linhas: sessoes.slice(-15).map(([d, n]) => [dm(d), n]) }, vazio: "Nenhum treino registrado no período." });
  if (noP.length) R.secoes.push({ titulo: "Peso", tabela: { cab: ["Data", "Peso"], alinhar: ["l", "r"], linhas: noP.slice(-12).map((x) => [dm(x.d), n1(x.kg) + " kg"]) } });
  const plano = arr(S.notes).filter((x) => /treino/i.test(x.t || "")).at(-1);
  if (plano) R.secoes.push({ titulo: "Seu plano de treino", texto: String(plano.b || "").slice(0, 1500) });
  const L = R.leitura;
  if (!sessoes.length && !noP.length) L.push("Ainda não tenho treinos ou peso neste período. Mande \"treinei perna\" ou \"pesei 82,5\" no WhatsApp e eu acompanho a sua evolução.");
  else {
    if (sessoes.length) L.push(nd >= 7 ? (porSem >= 3 ? `Constância boa: ${n1(porSem)} treinos por semana. É isso que traz resultado.` : `Foram ${n1(porSem)} treinos por semana. O ideal para evoluir é pelo menos 3.`) : `Você treinou ${sessoes.length} vez(es) no período.`);
    if (dif !== null) L.push(Math.abs(dif) < 0.05 ? "O peso se manteve no período." : `O peso ${dif < 0 ? "caiu" : "subiu"} ${n1(Math.abs(dif))} kg no período.`);
    if (meta && ult) L.push(Math.abs(ult.kg - meta) < 0.05 ? "Você chegou à meta de peso. Parabéns!" : `Faltam ${n1(Math.abs(ult.kg - meta))} kg para a meta de ${n1(meta)} kg.`);
  }
  if (!plano) R.passos.push("Peça seu plano de treino no WhatsApp: \"monte um treino de 4 dias para hipertrofia\".");
  if (!P.length) R.passos.push("Registre o peso uma vez por semana, sempre no mesmo horário: \"pesei 82,5\".");
  R.passos.push("Depois de cada treino, mande \"treinei\" com o grupo muscular para manter a contagem certa.");
  R.passos = R.passos.slice(0, 3);
}

function fichaDie(S, R, p, hoje) {
  if (!S.consent?.saude) {
    R.kpis = [["Dieta", "Desligada", "falta autorizar", false]];
    R.leitura.push("A dieta está desligada porque refeições e peso são dados de saúde (LGPD). Para ligar, mande \"autorizo a dieta\" no WhatsApp.");
    R.passos.push("Mande \"autorizo a dieta\" no WhatsApp para eu registrar suas refeições.");
    return;
  }
  const meals = arr(S.meals).filter((m) => m && m.d >= p.de && m.d <= p.ate), meta = +S.metaKcal || 0;
  const porDia = {}; for (const m of meals) { const o = porDia[m.d] || (porDia[m.d] = { k: 0, p: 0, n: 0 }); o.k += +m.kcal || 0; o.p += +m.prot || 0; o.n++; }
  const ds = Object.entries(porDia).sort((a, b) => a[0].localeCompare(b[0])), nd = ds.length;
  const mk = nd ? ds.reduce((a, [, o]) => a + o.k, 0) / nd : 0, mp = nd ? ds.reduce((a, [, o]) => a + o.p, 0) / nd : 0;
  const dentro = meta ? ds.filter(([, o]) => o.k <= meta * 1.1 && o.k >= meta * 0.7).length : 0;
  R.kpis = [["Média por dia", nd ? Math.round(mk) + " kcal" : "–", meta ? "meta " + meta + " kcal" : "sem meta", nd > 0], ["Proteína média", nd ? Math.round(mp) + " g" : "–", "por dia registrado", nd > 0], ["Dias registrados", String(nd), "de " + dias(p.de, p.ate < hoje ? p.ate : hoje), nd > 0], ["Dentro da meta", meta && nd ? dentro + " dia(s)" : "–", meta && nd ? pct(dentro / nd) + " dos dias" : "", nd > 0]];
  R.secoes.push({ titulo: "Dia a dia", tabela: { cab: ["Data", "Refeições", "Calorias", "Proteína"], alinhar: ["l", "r", "r", "r"], linhas: ds.slice(-15).map(([d, o]) => [dm(d), String(o.n), Math.round(o.k) + " kcal" + (meta && o.k > meta * 1.1 ? " ⚠" : ""), Math.round(o.p) + " g"]) }, vazio: "Nenhuma refeição registrada no período." });
  const ult = [...meals].sort((a, b) => (a.d + (a.ref || "")).localeCompare(b.d + (b.ref || ""))).slice(-10);
  if (ult.length) R.secoes.push({ titulo: "Últimas refeições", tabela: { cab: ["Data", "Refeição", "O que comeu", "kcal"], alinhar: ["l", "l", "l", "r"], linhas: ult.map((m) => [dm(m.d), m.ref || "", m.desc || "", String(Math.round(+m.kcal || 0))]) } });
  const plano = arr(S.notes).filter((x) => /dieta|card[aá]pio/i.test(x.t || "")).at(-1);
  if (plano) R.secoes.push({ titulo: "Seu plano de dieta", texto: String(plano.b || "").slice(0, 1500) });
  const L = R.leitura;
  if (!nd) L.push("Ainda não tenho refeições neste período. Mande no WhatsApp o que comeu (texto, áudio ou foto do prato) e eu calculo as calorias.");
  else {
    if (meta && mk < meta * 0.7) L.push(`Média de ${Math.round(mk)} kcal por dia, bem abaixo da meta de ${meta}. Se faltou registrar alguma refeição, mande no WhatsApp; se não, coma o suficiente para não perder massa magra.`);
    else if (meta) L.push(mk <= meta * 1.05 ? `Média de ${Math.round(mk)} kcal por dia, dentro da meta de ${meta}. Continue assim.` : `Média de ${Math.round(mk)} kcal por dia, ${Math.round(mk - meta)} acima da meta de ${meta}. Ajuste a próxima refeição, sem culpa.`);
    L.push(mp >= 90 ? `Proteína em bom nível: ${Math.round(mp)} g por dia.` : `Proteína em ${Math.round(mp)} g por dia: dá para subir com ovo, frango, iogurte ou feijão em todas as refeições principais.`);
    if (nd < dias(p.de, p.ate < hoje ? p.ate : hoje)) L.push(`Registrou ${nd} de ${dias(p.de, p.ate < hoje ? p.ate : hoje)} dias. Quanto mais completo, mais certeira fica a análise.`);
  }
  if (!plano) R.passos.push("Peça seu cardápio no WhatsApp: \"monte uma dieta com o que tenho em casa\".");
  R.passos.push("Mande a foto do prato no WhatsApp: eu estimo as calorias e a proteína.");
  R.passos = R.passos.slice(0, 3);
  R.aviso = "Acompanhamento de bem-estar, não é orientação médica. Para metas de saúde, procure um nutricionista.";
}

function fichaAg(S, R, p, hoje) {
  const hab = arr(S.hab).filter((h) => !TREINO.test(h.n || "")), nd = dias(p.de, p.ate < hoje ? p.ate : hoje);
  const linhasHab = hab.map((h) => { const n = Object.entries(h.done || {}).filter(([d, v]) => v && d >= p.de && d <= p.ate).length; return [h.n, n + " de " + nd, pct(n / nd), n / nd]; });
  const cumpr = linhasHab.length ? linhasHab.reduce((a, x) => a + x[3], 0) / linhasHab.length : null;
  const ev = arr(S.ev).filter((e) => e && e.d >= p.de && e.d <= p.ate).sort((a, b) => (a.d + a.h).localeCompare(b.d + b.h));
  const prox = arr(S.ev).filter((e) => e && e.d > p.ate && e.d <= somaDias(p.ate, 7)).sort((a, b) => (a.d + a.h).localeCompare(b.d + b.h));
  const pend = arr(S.tasks).filter((t) => !t.ok), feitas = arr(S.tasks).filter((t) => t.ok);
  const pj = arr(S.projetos).filter((x) => x.st !== "concluído");
  R.kpis = [["Hábitos cumpridos", cumpr === null ? "–" : pct(cumpr), linhasHab.length + " hábito(s)", cumpr !== null], ["Compromissos", String(ev.length), "no período", ev.length > 0], ["Tarefas", String(pend.length) + " abertas", feitas.length + " concluída(s)", pend.length + feitas.length > 0], ["Projetos ativos", String(pj.length), arr(S.lembretes).filter((x) => x.on !== false).length + " lembrete(s) ligados", pj.length > 0]];
  if (linhasHab.length) R.secoes.push({ titulo: "Hábitos", tabela: { cab: ["Hábito", "Dias feitos", "Cumprimento"], alinhar: ["l", "r", "r"], linhas: linhasHab.map((x) => x.slice(0, 3)) } });
  R.secoes.push({ titulo: "Agenda do período", tabela: { cab: ["Data", "Hora", "Compromisso"], alinhar: ["l", "l", "l"], linhas: ev.slice(-12).map((e) => [dm(e.d), e.h || "", e.t || ""]) }, vazio: "Nenhum compromisso no período." });
  if (prox.length) R.secoes.push({ titulo: "Próximos 7 dias", tabela: { cab: ["Data", "Hora", "Compromisso"], alinhar: ["l", "l", "l"], linhas: prox.slice(0, 10).map((e) => [dm(e.d), e.h || "", e.t || ""]) } });
  if (pend.length) R.secoes.push({ titulo: "Tarefas em aberto", lista: pend.slice(0, 12).map((t) => t.t) });
  if (pj.length) R.secoes.push({ titulo: "Projetos", tabela: { cab: ["Projeto", "Etapas", "Próximo passo", "Prazo"], alinhar: ["l", "r", "l", "l"], linhas: pj.slice(0, 8).map((x) => { const et = arr(x.etapas); return [x.n + (x.st === "pausado" ? " (pausado)" : ""), et.length ? et.filter((e) => e.ok).length + "/" + et.length : "–", et.find((e) => !e.ok)?.t || "–", x.prazo ? dm(x.prazo) : "–"]; }) } });
  const L = R.leitura;
  if (!linhasHab.length && !ev.length && !pend.length && !pj.length) L.push("Sua rotina ainda está vazia. Mande no WhatsApp: \"agenda amanhã 15h dentista\", \"tarefa ligar pro banco\" ou \"me lembra de beber água às 10h todo dia\".");
  else {
    if (cumpr !== null) L.push(cumpr >= 0.8 ? `Rotina firme: ${pct(cumpr)} dos hábitos cumpridos.` : cumpr >= 0.5 ? `Você cumpriu ${pct(cumpr)} dos hábitos. Foque em um por vez até virar automático.` : `Só ${pct(cumpr)} dos hábitos foram cumpridos. Talvez sejam muitos de uma vez: fique com os 2 mais importantes.`);
    if (pend.length) L.push(`${pend.length} tarefa(s) em aberto. Escolha as 3 mais importantes para hoje.`);
    if (prox.length) L.push(`Nos próximos 7 dias você tem ${prox.length} compromisso(s); o primeiro é ${prox[0].t} em ${dm(prox[0].d)} às ${prox[0].h}.`);
    const atras = pj.filter((x) => x.prazo && x.prazo < hoje); if (atras.length) L.push(`Prazo vencido em: ${atras.map((x) => x.n).join(", ")}. Vale renegociar a data ou cortar escopo.`);
  }
  if (!arr(S.lembretes).length) R.passos.push("Crie um lembrete fixo: \"me lembra de revisar a agenda todo dia às 8h\".");
  if (pend.length > 5) R.passos.push("Limpe a lista: conclua ou apague o que não vai mais fazer.");
  R.passos.push("No domingo, peça no WhatsApp: \"revisão da semana\".");
  R.passos = R.passos.slice(0, 3);
}

// ---------- resumo para o WhatsApp ----------
export function textoWhats(R) {
  const k = R.kpis.filter((x) => x[3]).slice(0, 3).map((x) => `- ${x[0]}: ${x[1]}${x[2] ? " (" + x[2] + ")" : ""}`).join("\n");
  return `*${R.quem.n} · ${R.quem.area}*\n${R.intro}\n${k ? k + "\n" : ""}${R.leitura[0] ? "\n" + R.leitura[0] : ""}${R.passos[0] ? "\n*Próximo passo:* " + R.passos[0] : ""}`.trim();
}
export const nomeArquivo = (fichas, hoje = hojeBr()) => `Torvy-relatorio-${fichas.length === 1 ? fichas[0].quem.area.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z]+/g, "-") : "completo"}-${hoje}.docx`;

// ---------- Word (.docx) ----------
const X = (t) => String(t ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
const COR = { tinta: "111111", cinza: "6B6B6B", claro: "F3F3F3", linha: "D9D9D9", bom: "1E7F4F", ruim: "B3261E", branco: "FFFFFF" };
const run = (t, o = {}) => `<w:r><w:rPr>${o.b ? "<w:b/>" : ""}${o.i ? "<w:i/>" : ""}${o.caps ? "<w:caps/>" : ""}<w:color w:val="${o.cor || COR.tinta}"/><w:sz w:val="${o.sz || 20}"/>${o.esp ? `<w:spacing w:val="${o.esp}"/>` : ""}</w:rPr><w:t xml:space="preserve">${X(t)}</w:t></w:r>`;
const par = (runs, o = {}) => `<w:p><w:pPr>${o.estilo ? `<w:pStyle w:val="${o.estilo}"/>` : ""}${o.keep ? "<w:keepNext/>" : ""}${o.quebra ? "<w:pageBreakBefore/>" : ""}<w:spacing w:before="${o.antes ?? 0}" w:after="${o.depois ?? 120}" w:line="${o.linha || 276}" w:lineRule="auto"/>${o.borda ? `<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="4" w:color="${COR.tinta}"/></w:pBdr>` : ""}${o.alinhar ? `<w:jc w:val="${o.alinhar}"/>` : ""}${o.ind ? `<w:ind w:left="${o.ind}" w:hanging="220"/>` : ""}</w:pPr>${runs}</w:p>`;
const LARG = 9638; // largura útil A4 com margens de 2 cm (twips)
const cel = (conteudo, w, o = {}) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${o.fundo ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fundo}"/>` : ""}${o.vAlinhar ? `<w:vAlign w:val="${o.vAlinhar}"/>` : ""}<w:tcMar><w:top w:w="${o.mt ?? 80}" w:type="dxa"/><w:left w:w="${o.ml ?? 120}" w:type="dxa"/><w:bottom w:w="${o.mb ?? 80}" w:type="dxa"/><w:right w:w="${o.mr ?? 120}" w:type="dxa"/></w:tcMar></w:tcPr>${conteudo || par("", { depois: 0 })}</w:tc>`;
const tabela = (linhas, ws, o = {}) => `<w:tbl><w:tblPr><w:tblW w:w="${ws.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>${o.bordas === false ? '<w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/>' : `<w:top w:val="single" w:sz="8" w:color="${COR.tinta}"/><w:left w:val="nil"/><w:bottom w:val="single" w:sz="4" w:color="${COR.linha}"/><w:right w:val="nil"/><w:insideH w:val="single" w:sz="4" w:color="${COR.linha}"/><w:insideV w:val="nil"/>`}</w:tblBorders><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${ws.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>${linhas.join("")}</w:tbl>`;
const linhaTab = (cels, cab) => `<w:tr>${cab ? '<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>' : "<w:trPr><w:cantSplit/></w:trPr>"}${cels.join("")}</w:tr>`;
const imagem = (rid, wPx, hPx, nome, id) => { const cx = Math.round(wPx * 9525), cy = Math.round(hPx * 9525);
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="${nome}" descr="Logo do Torvy"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${nome}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`; };

function corpoFicha(R, i, o) {
  const out = [];
  // faixa escura com a logo e o título
  const logo = o.logo ? imagem("rLogo", 150, 45, "Torvy", 100 + i) : run("torvy.AI", { b: true, cor: COR.branco, sz: 36 });
  out.push(tabela([linhaTab([
    cel(par(logo, { depois: 0 }), 4200, { fundo: COR.tinta, ml: 300, mt: 260, mb: 260, vAlinhar: "center" }),
    cel(par(run(R.quem.area.toUpperCase(), { b: true, cor: COR.branco, sz: 26, esp: 30 }), { alinhar: "right", depois: 40 }) + par(run(R.periodo.nome ? R.periodo.nome + " · " + R.periodo.txt : R.periodo.txt, { cor: "BDBDBD", sz: 18 }), { alinhar: "right", depois: 0 }), LARG - 4200, { fundo: COR.tinta, mr: 300, mt: 260, mb: 260, vAlinhar: "center" }),
  ])], [4200, LARG - 4200], { bordas: false }).replace("<w:tbl>", "<w:tbl>"));
  out.push(par("", { depois: 120 }));
  out.push(par(run(R.titulo, { b: true, sz: 40 }), { depois: 60, keep: true, ...(i ? {} : {}) }));
  out.push(par(run(R.intro, { sz: 21, cor: COR.cinza }), { depois: 240 }));
  // números principais
  if (R.kpis.length) {
    const w = Math.floor(LARG / R.kpis.length), ws = R.kpis.map((_, j) => (j === R.kpis.length - 1 ? LARG - w * (R.kpis.length - 1) : w));
    out.push(tabela([linhaTab(R.kpis.map((k, j) => cel(
      par(run(k[0].toUpperCase(), { sz: 15, cor: COR.cinza, b: true, esp: 10 }), { depois: 40 }) +
      par(run(k[1], { b: true, sz: 30, cor: k[4] === "bom" ? COR.bom : k[4] === "ruim" ? COR.ruim : COR.tinta }), { depois: 20 }) +
      par(run(k[2] || "", { sz: 15, cor: COR.cinza }), { depois: 0 }), ws[j], { fundo: COR.claro, mt: 160, mb: 160, ml: 160, mr: 100 })))], ws, { bordas: false }));
    out.push(par("", { depois: 160 }));
  }
  // leitura do especialista
  out.push(par(run(`Leitura ${R.quem.a === "a" ? "da" : "do"} ${R.quem.n}`, { b: true, sz: 24 }), { borda: true, depois: 120, keep: true, antes: 120 }));
  for (const l of R.leitura.length ? R.leitura : ["Sem dados suficientes neste período."]) out.push(par(run("•  ", { b: true }) + run(l, { sz: 20 }), { ind: 220, depois: 80 }));
  // seções
  for (const s of R.secoes) {
    out.push(par(run(s.titulo, { b: true, sz: 22 }), { borda: true, antes: 240, depois: 100, keep: true }));
    if (s.tabela && s.tabela.linhas.length) {
      const nc = s.tabela.cab.length, larg = nc === 2 ? [LARG * 0.6, LARG * 0.4] : nc === 3 ? [LARG * 0.22, LARG * 0.5, LARG * 0.28] : nc === 4 ? [LARG * 0.16, LARG * 0.44, LARG * 0.2, LARG * 0.2] : Array(nc).fill(LARG / nc);
      const ws = larg.map((x) => Math.floor(x)); ws[ws.length - 1] += LARG - ws.reduce((a, b) => a + b, 0);
      const al = (j) => ((s.tabela.alinhar || [])[j] === "r" ? "right" : "left");
      out.push(tabela([
        linhaTab(s.tabela.cab.map((c, j) => cel(par(run(c.toUpperCase(), { b: true, sz: 15, cor: COR.cinza, esp: 10 }), { alinhar: al(j), depois: 0 }), ws[j], { ml: j ? 120 : 60, mr: 60 })), true),
        ...s.tabela.linhas.map((l) => linhaTab(l.map((c, j) => cel(par(run(c, { sz: 19, b: j === 0 && nc > 2 && /^\d/.test(String(c)) === false }), { alinhar: al(j), depois: 0 }), ws[j], { ml: j ? 120 : 60, mr: 60 })))),
      ], ws));
    } else if (s.lista && s.lista.length) for (const l of s.lista) out.push(par(run("•  ", { b: true }) + run(l, { sz: 20 }), { ind: 220, depois: 60 }));
    else if (s.texto) for (const l of String(s.texto).split(/\n+/).filter(Boolean).slice(0, 40)) out.push(par(run(l.replace(/^\s*[-*•]\s*/, "•  ").replace(/\*/g, ""), { sz: 19 }), { depois: 60 }));
    else out.push(par(run(s.vazio || "Sem dados no período.", { sz: 19, cor: COR.cinza, i: true }), { depois: 60 }));
  }
  if (R.passos.length) {
    out.push(par(run("Próximos passos", { b: true, sz: 22 }), { borda: true, antes: 240, depois: 100, keep: true }));
    R.passos.forEach((x, j) => out.push(par(run(`${j + 1}.  `, { b: true }) + run(x, { sz: 20 }), { ind: 260, depois: 80 })));
  }
  if (R.aviso) out.push(par(run(R.aviso, { sz: 16, cor: COR.cinza, i: true }), { antes: 160, depois: 0 }));
  return out.join("");
}

function assinatura(o) {
  // Esquerda: a pessoa dona dos dados (o relatório é dela). Direita: a assinatura do responsável pelo Torvy.
  const nome = String(o.pessoa || "").trim(), resp = String(o.responsavel || "Iarley Assis").trim();
  const linha = par(run(" ", { sz: 20 }), { depois: 360 }) + par(run("______________________________________", { cor: COR.cinza }), { depois: 40 });
  return par("", { antes: 360, depois: 0 }) + tabela([linhaTab([
    cel(linha + (nome ? par(run(nome, { b: true, sz: 20 }), { depois: 0 }) : "") + par(run("Titular dos dados", { sz: 16, cor: COR.cinza }), { depois: 0 }), 5200, { ml: 0 }),
    cel(par(run(" ", { sz: 20 }), { depois: 360, alinhar: "right" }) + par(run("______________________________________", { cor: COR.cinza }), { alinhar: "right", depois: 40 }) + par(run(resp, { b: true, sz: 20 }), { alinhar: "right", depois: 0 }) + par(run("Responsável pelo Torvy · relatório gerado automaticamente", { sz: 16, cor: COR.cinza }), { alinhar: "right", depois: 0 }) + par(run((o.geradoEm ? o.geradoEm + " · " : "") + CONTATO, { sz: 16, cor: COR.cinza }), { alinhar: "right", depois: 0 }), LARG - 5200, { mr: 0 }),
  ])], [5200, LARG - 5200], { bordas: false });
}
const RODAPE_LGPD = (resp) => `Documento pessoal e confidencial. Dados tratados pelo Torvy conforme a LGPD (Lei 13.709/2018), usados só para gerar este relatório ao titular, sem venda nem compartilhamento com terceiros. Você pode pedir acesso, correção, exportação ou exclusão a qualquer momento no app (Ajustes > Privacidade) ou em ${CONTATO}.${resp ? " Controlador: " + resp + "." : ""}`;

export function docx(fichas, o = {}) {
  fichas = Array.isArray(fichas) ? fichas : [fichas];
  const corpo = fichas.map((R, i) => (i ? par("", { quebra: true, depois: 0 }) : "") + corpoFicha(R, i, o)).join("") + assinatura({ pessoa: o.pessoa ?? fichas[0]?.pessoa, geradoEm: o.geradoEm || fichas[0]?.geradoEm, responsavel: o.responsavel });
  const ns = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${ns}><w:body>${corpo}<w:sectPr><w:footerReference w:type="default" r:id="rRodape"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1134" w:bottom="1300" w:left="1134" w:header="567" w:footer="500" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const campo = (instr) => `<w:r><w:rPr><w:color w:val="${COR.cinza}"/><w:sz w:val="14"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:color w:val="${COR.cinza}"/><w:sz w:val="14"/></w:rPr><w:instrText xml:space="preserve"> ${instr} </w:instrText></w:r><w:r><w:rPr><w:color w:val="${COR.cinza}"/><w:sz w:val="14"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:color w:val="${COR.cinza}"/><w:sz w:val="14"/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:color w:val="${COR.cinza}"/><w:sz w:val="14"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r>`;
  const rodape = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${ns}>${par(run(RODAPE_LGPD(o.responsavel), { sz: 14, cor: COR.cinza }), { depois: 40, linha: 240 })}${par(run("torvy.AI · Para quem não tem tempo para perder tempo · Página ", { sz: 14, cor: COR.cinza }) + campo("PAGE") + run(" de ", { sz: 14, cor: COR.cinza }) + campo("NUMPAGES"), { depois: 0, linha: 240 })}</w:ftr>`;
  const estilos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="20"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`;
  const titulo = o.titulo || (fichas.length === 1 ? fichas[0].titulo : "Relatório completo") + " · Torvy";
  const agoraIso = new Date().toISOString().slice(0, 19) + "Z";
  const arquivos = [
    ["[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`],
    ["_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`],
    ["word/_rels/document.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rEstilos" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rRodape" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>${o.logo ? '<Relationship Id="rLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/>' : ""}</Relationships>`],
    ["word/document.xml", doc], ["word/styles.xml", estilos], ["word/footer1.xml", rodape],
    ["docProps/core.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${X(titulo)}</dc:title><dc:creator>Torvy</dc:creator><dc:language>pt-BR</dc:language><dcterms:created xsi:type="dcterms:W3CDTF">${agoraIso}</dcterms:created></cp:coreProperties>`],
    ["docProps/app.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Torvy</Application></Properties>`],
  ];
  if (o.logo) arquivos.push(["word/media/logo.png", o.logo]);
  return zip(arquivos);
}

// ---------- ZIP sem compressão (o Word abre normalmente) ----------
const TAB_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TAB_CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function zip(arquivos) {
  const enc = new TextEncoder(), partes = [], central = []; let pos = 0;
  for (const [nome, dados] of arquivos) {
    const n = enc.encode(nome), d = typeof dados === "string" ? enc.encode(dados) : dados, c = crc32(d);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true); h.setUint16(28, 0, true);
    partes.push(new Uint8Array(h.buffer), n, d);
    const ce = new DataView(new ArrayBuffer(46)); ce.setUint32(0, 0x02014b50, true); ce.setUint16(4, 20, true); ce.setUint16(6, 20, true); ce.setUint16(8, 0x0800, true); ce.setUint16(10, 0, true); ce.setUint16(12, 0, true); ce.setUint16(14, 0x21, true); ce.setUint32(16, c, true); ce.setUint32(20, d.length, true); ce.setUint32(24, d.length, true); ce.setUint16(28, n.length, true); ce.setUint32(42, pos, true);
    central.push(new Uint8Array(ce.buffer), n);
    pos += 30 + n.length + d.length;
  }
  const tamC = central.reduce((a, x) => a + x.length, 0), fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true); fim.setUint16(8, arquivos.length, true); fim.setUint16(10, arquivos.length, true); fim.setUint32(12, tamC, true); fim.setUint32(16, pos, true);
  const tudo = [...partes, ...central, new Uint8Array(fim.buffer)], out = new Uint8Array(tudo.reduce((a, x) => a + x.length, 0)); let o = 0;
  for (const x of tudo) { out.set(x, o); o += x.length; }
  return out;
}
export const deBase64 = (t) => { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
