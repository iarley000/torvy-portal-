// Regras do Torvy: as mesmas do app (app/index.html), para o WhatsApp e o app
// entenderem os mesmos comandos e mexerem nos mesmos dados.
// Datas no horário de Brasília, mesmo com o servidor em outro fuso.

export const agora = () => new Date(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
const pad = (n) => String(n).padStart(2, "0");
export const ymd = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const parseD = (s) => { const [a, b, c] = s.split("-").map(Number); return new Date(a, b - 1, c); };
const addD = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const hoje = () => ymd(agora());
export const brl = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const uid = () => Math.random().toString(36).slice(2, 10);
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const CATS = { "Alimentação": /almo|janta|mercado|ifood|lanche|restaurante|padaria|caf[eé]|pizza|comida|feira/i, "Transporte": /uber|99|gasolina|combust|[oô]nibus|metr[oô]|estacion|carro/i, "Moradia": /aluguel|luz|[aá]gua|internet|condom|energia|g[aá]s/i, "Saúde": /farm[aá]cia|rem[eé]dio|academia|m[eé]dico|dentista|consulta/i, "Lazer": /cinema|bar|show|netflix|spotify|viagem|jogo|festa/i, "Educação": /curso|livro|escola|faculdade/i, "Compras": /roupa|camis|cal[cç]a|t[eê]nis|sapato|loja|shopping|presente|celular|eletr[oô]nic|m[oó]vel|perfume|amazon|shopee|mercado livre|magalu/i };
const CATN = [...Object.keys(CATS), "Outros"];
export const guessCat = (t) => CATN.find((c) => CATS[c] && CATS[c].test(t)) || "Outros";
// Valor em reais escrito do jeito brasileiro: "1.200" = mil e duzentos, "1.250,50", "12,5", "12.50", "2 mil", "1,5 mil", "2k"
export const num = (s) => {
  s = String(s ?? "").toLowerCase().replace(/r\$\s*/, "").replace(/\s*reais?$/, "").trim();
  const mil = s.match(/^([\d.,]+)\s*(mil|k)$/); if (mil) return Math.round(num(mil[1]) * 1000 * 100) / 100;
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}([.,]\d{3})+$/.test(s)) s = s.replace(/[.,]/g, "");
  else s = s.replace(/,/g, "");
  return parseFloat(s);
};
// Um valor dentro do texto: número com milhar/centavos e "mil" opcional
const VALOR = "(?:r\\$\\s*)?(\\d[\\d.,]*(?:\\s*(?:mil|k)\\b)?)";
// Cartões: só apelido e bandeira (nunca número, validade ou código). Saldo = valor do mês − gastos do ciclo.
// Bandeiras que operam no Brasil: crédito/débito e benefícios (alimentação/refeição)
export const BANDEIRAS_CREDITO = ["Visa", "Mastercard", "Elo", "American Express", "Hipercard", "Hiper", "Diners Club", "Discover", "JCB", "Cabal", "UnionPay", "Banescard", "Sorocred", "Credsystem", "Aura"];
export const BENEFICIOS = ["Pluxee", "Alelo", "VR", "Ticket", "Flash", "Caju", "Swile", "Ben", "iFood Benefícios", "Mercado Pago Benefícios", "Up Brasil", "Verocard", "Valecard", "Green Card"];
export const BANDEIRAS = [...BANDEIRAS_CREDITO, ...BENEFICIOS];
// jeitos de falar cada bandeira (inclui o que o áudio costuma transcrever para Pluxee: "Pluxe", "Plux", "Plus")
const APELIDO_BAND = { Visa: ["visa"], Mastercard: ["mastercard", "master"], Elo: ["elo"], "American Express": ["amex", "american express"], Hipercard: ["hipercard", "hiper card"], Hiper: ["hiper"], "Diners Club": ["diners"], Discover: ["discover"], JCB: ["jcb"], Cabal: ["cabal"], UnionPay: ["unionpay", "union pay"], Banescard: ["banescard"], Sorocred: ["sorocred"], Credsystem: ["credsystem"], Aura: ["aura"],
  Pluxee: ["pluxee", "pluxe", "plux", "plus", "sodexo"], Alelo: ["alelo"], VR: ["vr"], Ticket: ["ticket"], Flash: ["flash"], Caju: ["caju"], Swile: ["swile"], Ben: ["ben"], "iFood Benefícios": ["ifood"], "Mercado Pago Benefícios": ["mercado pago"], "Up Brasil": ["up brasil"], Verocard: ["verocard"], Valecard: ["valecard"], "Green Card": ["greencard", "green card"] };
// nomes que só podem ser de cartão (valem mesmo sem a palavra "cartão")
const ALIAS_FORTE = new Set(["pluxee", "pluxe", "plux", "plus", "sodexo", "alelo", "mastercard", "hipercard", "swile", "verocard", "valecard", "banescard", "sorocred", "credsystem"]);
const PALAVRAS_BAND = new Set(Object.values(APELIDO_BAND).flat().flatMap((a) => a.split(" ")));
const VAZIAS_CARTAO = /^(cartao|cartoes|de|da|do|no|na|com|o|a|meu|minha|pelo|pela|bandeira|credito|debito|alimentacao|refeicao|beneficio|vale)$/;
export const palavrasCartao = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w && !VAZIAS_CARTAO.test(w));
export const bandeiraDe = (t) => { const w = palavrasCartao(t).join(" "); return BANDEIRAS.find((b) => APELIDO_BAND[b].filter((a) => !["plus", "master", "mercado pago", "ben"].includes(a)).some((a) => (" " + w + " ").includes(" " + a + " "))) || ""; };
export const tipoCartaoDe = (t, band) => { const x = String(t || "").toLowerCase(); return /aliment|refei|vale|benef/.test(x) || BENEFICIOS.includes(band) ? "beneficio" : /d[eé]bito/.test(x) ? "debito" : /cr[eé]dito/.test(x) ? "credito" : ""; };
const temNumeroCartao = (t) => /\d{4}/.test(String(t || "").replace(/[\s.-]/g, ""));

const CART = "cart(?:[aã]o|ao)";
export const RE_CARTAO_NOVO = new RegExp(`^(?:(?:novo|nova|cadastr(?:ar|e|ei|o)|criar?|crie|adicion(?:ar|e|ei)|add|tenho)\\s+(?:o\\s+|um\\s+|meu\\s+)?)?${CART}\\s+(.+?)\\s+(?:(?:com\\s+)?(?:limite|saldo|valor)\\s+(?:de\\s+)?|de\\s+|com\\s+|(?:que\\s+)?tem\\s+)?(?:r\\$\\s*)?(\\d[\\d.,]*)\\s*(?:reais)?(?:\\s*(?:por|ao|\\/|no|todo)\\s*m[eê]s|\\s+mensais)?(?:\\s*,?\\s*(?:e\\s+)?(?:que\\s+)?(renova|fecha|vira|recarrega|carrega|cai)\\s+(?:todo\\s+)?(?:dia\\s+)?(\\d{1,2}))?[.!]?$`, "i");
export const RE_CARTAO_AJUSTE = new RegExp(`^(?:o\\s+)?(?:saldo\\s+(?:do|no|de)\\s+(?:meu\\s+)?(?:${CART}\\s+)?|(?:meu\\s+)?${CART}\\s+)(.+?)\\s+(?:[eé]|est[aá](?:\\s+com)?|t[aá](?:\\s+com)?|ficou(?:\\s+com)?|tem|agora\\s+[eé]|=|:)\\s*(?:de\\s+)?(?:r\\$\\s*)?(\\d[\\d.,]*)\\s*(?:reais)?[.!]?$`, "i");
export const RE_CARTAO_VER = new RegExp(`^(?:(?:meus|ver|mostra(?:r)?|quais|listar?)\\s+(?:os\\s+)?(?:meus\\s+)?cart(?:[õo]es|oes)|(?:qual\\s+(?:[eé]\\s+)?(?:o\\s+)?|ver\\s+(?:o\\s+)?)?saldos?\\s+(?:do|dos|no|nos|de)\\s+(?:meus?\\s+)?cart(?:[aã]o|ao|[õo]es|oes)\\s*(.*?)|quanto\\s+(?:tem|sobrou|resta|falta)\\s+(?:no|do|de)\\s+(?:meu\\s+)?${CART}\\s+(.+?)|cart(?:[õo]es|oes))\\s*\\??$`, "i");
const DSEM = { domingo: 0, segunda: 1, "terça": 2, terca: 2, quarta: 3, quinta: 4, sexta: 5, "sábado": 6, sabado: 6 };

export const AJUDA = [
  "Oi! Sou o Torvy, um assistente automático com inteligência artificial (não sou uma pessoa). 👋 Pode escrever ou mandar áudio do seu jeito. Exemplos:",
  "",
  "💰 *Finanças*: gastei 32 no almoço · recebi 650 freela · conta luz 180 dia 10 · paguei a luz",
  "💳 *Cartões*: cartão Pluxee de alimentação 300 por mês · gastei 20 no cartão Pluxee · cartões",
  "🏢 *Empresas*: criar empresa Loja X · vendi 197 na Loja X · Loja X teve lucro de 2 mil",
  "📅 *Agenda*: marca treino de perna hoje às 15h · desmarca o dentista",
  "✅ *Rotina*: criar hábito beber água · fiz academia · tarefa pagar boleto · concluí o boleto",
  "🍽️ *Dieta*: comi 2 ovos e pão no café · minha meta é 2000 kcal · pesei 82,5",
  "📁 *Projetos*: novo projeto app de receitas · no projeto app, terminei a tela de login",
  "📝 *Notas e memória*: anota ideia de vídeo · lembre que meu cartão fecha dia 3",
  "",
  "Para ver: *resumo* · *evolução* · *agenda* · *rotina* · *dieta* · *empresas* · *contas* · *cartões* · *projetos* · *notas*",
  "Pode mandar foto de recibo também. *entrar* manda o link do app.",
  "Torvy, Rafael, Marina e Bruno são assistentes virtuais. Para falar com uma pessoa: *atendimento*.",
].join("\n");

const ORDEM_REF = ["Café da manhã", "Almoço", "Lanche", "Jantar"];
const refPelaHora = () => { const h = agora().getHours(); return h < 10 ? "Café da manhã" : h >= 11 && h < 15 ? "Almoço" : h >= 18 && h < 23 ? "Jantar" : "Lanche"; };
const DIETA_OFF = "A Dieta está desligada porque peso e refeições são dados de saúde. Para eu registrar, responda *autorizo a dieta* (ou autorize no app em Ajustes > Privacidade e seus dados).";

// Conta parcelada: parc = nº de parcelas, ini = mês da 1ª (AAAA-MM). Vale do mês ini até o da última.
const mesIdx = (x) => { const [a, b] = String(x).split("-"); return +a * 12 + (+b - 1); };
export const parcelaNum = (c, mk) => mesIdx(mk) - mesIdx(c.ini || mk) + 1;
export const parcelaOk = (c, mk) => !c.parc || (parcelaNum(c, mk) >= 1 && parcelaNum(c, mk) <= c.parc);

const ORC_EXEMPLO = JSON.stringify({ "Alimentação": 900, "Transporte": 300, "Moradia": 1500, "Saúde": 250, "Lazer": 250, "Educação": 200, "Outros": 200 });
export function estadoVazio() {
  return { v: 1, exemplo: false, metaKcal: 2200, orc: {},
    cfg: { nome: "", ini: "18:00", fim: "22:00", fds: true, curto: true }, emps: [], contas: [], receber: [], cartoes: [], mem: [], tx: [], ev: [], hab: [], tasks: [], meals: [], notes: [],
    chat: [{ w: "bot", x: AJUDA, ts: Date.now() }], u: 0 };
}

// Tudo o que mexe no estado S fica aqui dentro.
export function torvy(S) {
  for (const k of ["emps", "contas", "receber", "cartoes", "mem", "tx", "ev", "hab", "tasks", "meals", "notes", "chat", "projetos", "peso", "lembretes"]) if (!Array.isArray(S[k])) S[k] = [];
  S.orc = S.orc || {}; S.cfg = S.cfg || {};
  // Tetos de exemplo que vinham no estado novo e a pessoa nunca definiu: geravam avisos de "passou do teto" sem sentido
  if (JSON.stringify(S.orc) === ORC_EXEMPLO) S.orc = {}; S.perfil = S.perfil && typeof S.perfil === "object" ? S.perfil : {};
  const EMPS = () => S.emps, CONTAS = () => S.contas.filter((c) => parcelaOk(c, ymd(agora()).slice(0, 7))), MEM = () => S.mem;
  const saudeOk = () => !!S.consent?.saude;
  const achaEmp = (t) => { const l = t.toLowerCase(); return EMPS().find((e) => e.n.toLowerCase().split(/\s+/).filter((w) => w.length > 3 && !/^(de|da|do)$/.test(w)).some((w) => l.includes(w)) || l.includes(e.n.toLowerCase())); };
  const mesAll = () => { const t = agora(), k = t.getFullYear() + "-" + pad(t.getMonth() + 1); return S.tx.filter((x) => x.d.startsWith(k)); };
  const mesTx = () => mesAll().filter((x) => !x.emp);
  const empTot = (id) => { const m = mesAll().filter((x) => (id ? x.emp === id : x.emp)); const r = m.filter((x) => x.tipo === "entrada").reduce((a, x) => a + x.val, 0), d = m.filter((x) => x.tipo === "saida").reduce((a, x) => a + x.val, 0); return { r, d, l: r - d, m }; };
  const totais = () => { const m = mesTx(); const e = m.filter((x) => x.tipo === "entrada").reduce((a, x) => a + x.val, 0), s = m.filter((x) => x.tipo === "saida").reduce((a, x) => a + x.val, 0); return { e, s, b: e - s, m }; };
  const proxEv = (n) => { const h = hoje(); return S.ev.filter((e) => e.d >= h).sort((a, b) => (a.d + a.h).localeCompare(b.d + b.h)).slice(0, n); };
  const quando = (ds) => { const h = hoje(), a = ymd(addD(agora(), 1)); if (ds === h) return "Hoje"; if (ds === a) return "Amanhã"; const d = parseD(ds); return DIAS[d.getDay()] + ", " + d.getDate() + " de " + MESES[d.getMonth()]; };
  const kcalHoje = () => { const h = hoje(); const ms = S.meals.filter((m) => m.d === h); return { ms, k: ms.reduce((a, m) => a + (+m.kcal || 0), 0), p: ms.reduce((a, m) => a + (+m.prot || 0), 0) }; };
  const contaSt = (c) => { const t = agora(), mk = ymd(t).slice(0, 7), nd = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(), d = Math.min(c.dia, nd), dif = d - t.getDate();
    if (c.pagos?.[mk]) return { k: "ok", txt: "Paga", dif: 99 }; if (dif < 0) return { k: "late", txt: `Atrasada ${-dif} dia${dif < -1 ? "s" : ""}`, dif }; if (dif === 0) return { k: "late", txt: "Vence hoje", dif }; return { k: "", txt: dif === 1 ? "Vence amanhã" : `Vence em ${dif} dias`, dif }; };
  const pagar = (c) => { const mk = hoje().slice(0, 7); c.pagos = c.pagos || {}; if (c.pagos[mk]) { delete c.pagos[mk]; S.tx = S.tx.filter((x) => x.conta !== c.id + mk); return false; }
    c.pagos[mk] = 1; S.tx.push({ id: uid(), conta: c.id + mk, d: hoje(), desc: c.n, cat: c.emp ? "Despesas" : guessCat(c.n), val: +c.val, tipo: "saida", emp: c.emp || undefined }); return true; };
  const achaConta = (t) => { const l = t.toLowerCase().trim(); return CONTAS().find((c) => c.n.toLowerCase() === l) || CONTAS().find((c) => l.includes(c.n.toLowerCase()) || c.n.toLowerCase().includes(l)); };

  function lerData(t) {
    const n = agora(); let d = null, r = t;
    const take = (re) => { const m = r.match(re); if (m) { r = r.replace(m[0], " "); return m; } return null; };
    let m;
    if (take(/\bdepois de amanh[ãa](?![a-zà-ú])/i)) d = addD(n, 2);
    else if (take(/\bamanh[ãa](?![a-zà-ú])/i)) d = addD(n, 1);
    else if (take(/\bhoje\b/i)) d = n;
    else if ((m = take(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))) { const y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : n.getFullYear(); d = new Date(y, +m[2] - 1, +m[1]); if (!m[3] && d < addD(n, -1)) d.setFullYear(y + 1); }
    else if ((m = take(/\b(domingo|segunda|ter[çc]a|quarta|quinta|sexta|s[áa]bado)(?:-feira)?\b/i))) { const w = DSEM[m[1].toLowerCase()]; const k = (w - n.getDay() + 7) % 7 || 7; d = addD(n, k); }
    let h = null;
    if ((m = take(/\b(\d{1,2})(?:h(\d{2})|\s*h(?:oras?)?)\b|\b(\d{1,2}):(\d{2})\b/i))) { const H = +(m[1] ?? m[3]), M = +(m[2] ?? m[4] ?? 0); if (H < 24 && M < 60) h = pad(H) + ":" + pad(M); }
    r = r.replace(/(^|\s)[àa]s(?=\s|$)/gi, " ");
    return { d: d ? ymd(d) : null, h, r: r.replace(/\s+/g, " ").trim() };
  }

  function resumo() {
    const { e, s, b } = totais(), ev = proxEv(3), { k } = kcalHoje(), p = S.tasks.filter((x) => !x.ok).length;
    return `Resumo de ${MESES[agora().getMonth()]}\nEntrou ${brl(e)} · Saiu ${brl(s)}\nSaldo ${brl(b)}\n\nPróximos: ${ev.length ? ev.map((x) => quando(x.d) + " " + x.h + " " + x.t).join("; ") : "nada agendado"}\nHoje: ${saudeOk() ? k + " de " + S.metaKcal + " kcal · " : ""}${p} tarefa(s) pendente(s)`;
  }

  function interpretar(t, deIA) {
    const s = t.trim(); let m;
    if (/^(atendimento|atendente|falar com (uma )?(pessoa|humano|atendente|algu[eé]m)|suporte|humano)[.!?]?$/i.test(s)) return "Eu sou um assistente automático. Para falar com uma pessoa da equipe do Torvy, escreva para torvy.app@outlook.com (respondemos em até 1 dia útil). Seus dados continuam aqui e você pode apagar tudo quando quiser com *apagar meus dados*.";
    if (/^(oi|ol[áa]|ajuda|menu|bom dia|boa tarde|boa noite)\b/i.test(s) && s.split(/\s+/).length <= 3) return AJUDA;
    // Cartões: cadastrar, ver saldo e acertar o saldo (antes de "saldo", que vira resumo)
    if ((m = s.match(RE_CARTAO_VER))) return verCartoes(m[1] || m[2]);
    if ((m = s.match(RE_CARTAO_AJUSTE)) && S.cartoes.length) { const r = saldoInformado(m[1], num(m[2]), true); if (r) return r; }
    if ((m = s.match(RE_CARTAO_NOVO))) { const r = criarCartao({ texto: m[1], valor: num(m[2]), dia: +m[4] || 0, dica: (/limite/i.test(s) || /fecha/i.test(m[3] || "")) ? "credito" : "" }); if (r) return r; }
    if (/^(resumo|saldo|como estou|status)\b/i.test(s)) return resumo();
    if (/^(minha |meus |minhas |ver )?(agenda|compromissos|rotina|h[áa]bitos|tarefas|dieta|calorias|projetos|notas|lan[çc]amentos|extrato|gastos|lembretes|perfil)( de hoje| do m[êe]s)?\??$/i.test(s)) return consultar(s);
    if ((m = s.match(/^(?:(?:eu )?pesei|(?:meu )?peso(?: hoje| de hoje)?|estou pesando|t[ôo] pesando)\s*:?\s*(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:kg|quilos?)?\.?$/i) || s.match(/^(?:estou com|t[ôo] com)\s*(\d{2,3}(?:[.,]\d{1,2})?)\s*(?:kg|quilos?)\.?$/i))) return registrarPeso(num(m[1]));
    if (/^(minha )?(evolu[çc][ãa]o|progresso|feedback|relat[óo]rio)( da semana| do m[êe]s)?\??$/i.test(s)) return evolucao();
    if (/^(eu )?autorizo (a )?dieta|^(ligar|ativar) (a )?dieta/i.test(s)) return autorizarDieta();
    if (/^(desligar|desativar) (a )?dieta/i.test(s)) return desligarDieta();
    if (/^(empresas?|neg[óo]cios|faturamento)\b/i.test(s)) { const a = empTot(); return `Empresas em ${MESES[agora().getMonth()]}\n` + EMPS().map((e) => { const t = empTot(e.id); return `${e.n}: receita ${brl(t.r)}, lucro ${brl(t.l)}${e.meta ? ` (${Math.round((t.r / e.meta) * 100)}% da meta)` : ""}`; }).join("\n") + `\n\nTotal: lucro ${brl(a.l)}`; }
    if ((m = s.match(/^(vendi|venda|faturei|vendemos)\s+(r\$\s*)?([\d.,]+)\s*(reais)?\s*(?:de|do|da|no|na|em)?\s*(.*)$/i))) {
      const v = num(m[3]); if (!(v > 0)) return null; const e = achaEmp(m[5] || "");
      if (!e) return `De qual empresa foi essa venda? Escreva o nome, por exemplo: vendi ${m[3]} ${EMPS()[0]?.n.toLowerCase() || "curso"}`;
      S.tx.push({ id: uid(), d: hoje(), desc: "Venda" + (m[5] ? " · " + m[5] : ""), cat: "Vendas", val: v, tipo: "entrada", emp: e.id }); const t = empTot(e.id);
      return `Venda anotada em ${e.n}: + ${brl(v)}.\nNo mês: receita ${brl(t.r)}, lucro ${brl(t.l)}${e.meta ? `, ${Math.round((t.r / e.meta) * 100)}% da meta` : ""}.`;
    }
    if ((m = s.match(/^(lembr[ea]|guarde|grave|memorize)\s+(que|:)?\s*(.+)$/i))) { const x = m[3].replace(/^\s*que\s+/i, ""); MEM().push({ id: uid(), x: x[0].toUpperCase() + x.slice(1), ts: Date.now() }); return `Guardado na memória: "${x}". Vou levar isso em conta.`; }
    if (/^(mem[óo]ria|o que voc[êe] sabe|o que vc sabe)/i.test(s)) return MEM().length ? "O que eu sei sobre você:\n" + MEM().map((x) => "• " + x.x).join("\n") : 'Ainda não guardei nada. Diga "lembre que…".';
    // Apagar qualquer coisa: sempre pergunta antes, e "desfazer" devolve
    if ((m = s.match(/^(?:apagar?|apague|excluir?|exclua|remover?|remova|deletar?)\s+(?:o\s+|a\s+)?[úu]ltimo\s+(?:gasto|lan[çc]amento|registro)[.!?]?$/i))) {
      const it = S.tx[S.tx.length - 1]; return it ? pedirApagar("tx", it) : "Você ainda não tem lançamentos.";
    }
    if ((m = s.match(/^(?:apagar?|apague|excluir?|exclua|remover?|remova|deletar?)\s+(?:o\s+|a\s+)?(gasto|lan[çc]amento|entrada|conta|compromisso|evento|tarefa|h[áa]bito|refei[çc][ãa]o|nota|lembrete|projeto)\s+(?:d[aoe]\s+)?(.+?)[.!?]?$/i))) {
      return pedirApagarTexto(m[1], m[2]);
    }
    if (S.pendApagar && /^(sim|pode|pode apagar|confirmo|isso|apaga)[.!]?$/i.test(s)) {
      const p = S.pendApagar; delete S.pendApagar;
      if (Date.now() - p.ts > CONFIRMA_MS) return "O pedido para apagar expirou. Peça de novo, se ainda quiser.";
      const L = S[p.k] || [], i = L.findIndex((x) => x.id === p.id);
      if (i < 0) return "Isso já tinha sido apagado.";
      const [it] = L.splice(i, 1); tombar(p.k, it.id, true); S.desfazer = { k: p.k, it, i, ts: Date.now() };
      return `Apagado: ${descItem(p.k, it)}. Se foi engano, escreva *desfazer* nos próximos 10 minutos.`;
    }
    if (S.pendApagar && /^(n[ãa]o|cancela|cancelar|deixa|mant[eé]m)[.!]?$/i.test(s)) { delete S.pendApagar; return "Certo, não apaguei nada."; }
    if (/^desfazer[.!]?$/i.test(s)) {
      const u = S.desfazer; delete S.desfazer;
      if (!u || Date.now() - u.ts > DESFAZ_MS) return "Não tenho nada recente para desfazer.";
      const L = S[u.k] || (S[u.k] = []); if (!L.some((x) => x.id === u.it.id)) L.splice(Math.min(u.i, L.length), 0, u.it); tombar(u.k, u.it.id, false);
      return `Pronto, ${descItem(u.k, u.it)} voltou.`;
    }
    if (/^(contas|boletos|vencimentos)\b/i.test(s)) { const l = CONTAS(); return l.length ? "Contas do mês:\n" + l.map((c) => `• dia ${c.dia} ${c.n} ${brl(+c.val)}${c.parc === 1 ? " (só desta vez)" : c.parc ? ` (parcela ${parcelaNum(c, ymd(agora()).slice(0, 7))} de ${c.parc})` : ""}: ${contaSt(c).txt.toLowerCase()}`).join("\n") : "Nenhuma conta cadastrada. Ex.: conta luz 180 dia 10"; }
    if ((m = s.match(/^(?:nova\s+)?conta\s+(.+?)\s+(?:r\$\s*)?([\d.,]+)\s*(?:reais)?\s+(?:todo\s+)?dia\s+(\d{1,2})(?:\s+em\s+(\d{1,3})\s*(?:x|vezes|parcelas))?\s*$/i))) { const v = num(m[2]), d = +m[3], pc = +m[4] || 0; if (!(v > 0) || d < 1 || d > 31 || (pc && (pc < 2 || pc > 120))) return null; const e = achaEmp(m[1]); const c = { id: uid(), n: m[1][0].toUpperCase() + m[1].slice(1), val: v, dia: d, emp: e?.id, pagos: {}, ...(pc ? { parc: pc, ini: ymd(agora()).slice(0, 7) } : {}) }; S.contas.push(c); return pc ? `Conta parcelada criada: ${c.n}, ${pc}x de ${brl(v)}, todo dia ${d}. Some sozinha depois da última parcela.` : `Conta fixa criada: ${c.n}, ${brl(v)}, todo dia ${d}. Te lembro dois dias antes.`; }
    if ((m = s.match(/^paguei\s+(?:a\s+|o\s+)?(?:conta\s+)?(?:de\s+|da\s+|do\s+)?([^\d].*)$/i))) { const c = achaConta(m[1]); if (c) { if (contaSt(c).k === "ok") return `${c.n} já está paga este mês.`; pagar(c); return `${c.n} marcada como paga (${brl(+c.val)}). ${CONTAS().filter((x) => contaSt(x).k !== "ok").length} conta(s) em aberto no mês.`; } }
    // Gasto e entrada escritos de um jeito simples. Qualquer número que sobrar (outro valor, quantidade) vai para a IA.
    if ((m = s.match(new RegExp("^(gastei|paguei|comprei|gasto|gastos?\\s+de)\\s+" + VALOR + "\\s*(?:reais)?\\s*(.*)$", "i")))) {
      const v = num(m[2]); if (!(v > 0)) return null;
      const x = lerGastoTexto(m[3] || ""), desc = x.r.replace(/^(?:em|no|na|de|com|pro|pra|num|numa)\s+/i, "").replace(/[.!]+$/, "").trim();
      if (/\d/.test(desc.replace(/\bcart(?:[aã]o|ao)\b.*$/i, "")) || /\b(e|mais|tamb[eé]m)\s+(?:r\$\s*)?\d/i.test(m[3] || "")) return null;
      if (/^paguei$/i.test(m[1]) && !x.parc) { const c = desc && achaConta(desc); if (c && contaSt(c).k !== "ok") { const ant = +c.val; c.val = v; pagar(c); c.val = ant; S.tx.at(-1).val = v; S.tx.at(-1).ts = marca(); if (x.d) S.tx.at(-1).d = x.d; return `${c.n} marcada como paga (${brl(v)}). ${CONTAS().filter((y) => contaSt(y).k !== "ok").length} conta(s) em aberto no mês.`; } }
      const emp = achaEmp(desc); if (emp && !/\bcart(?:[aã]o|ao)\b/i.test(desc)) { S.tx.push({ id: uid(), d: x.d || hoje(), desc: cap(desc), cat: "Despesas", val: v, tipo: "saida", emp: emp.id, ts: marca() }); const t = empTot(emp.id); return `Despesa anotada em ${emp.n}: − ${brl(v)}.\nLucro da empresa no mês: ${brl(t.l)}.`; }
      return novoGasto({ valor: v, parcelas: x.parc, texto: desc, data: x.d, forcar: /\b(outro|outra|de novo|mais um)\b/i.test(s) });
    }
    if ((m = s.match(/^recebi\s+(?:o\s+|a\s+)?([^\d].{1,50}?)[.!]?$/i)) && S.receber.some((r) => parecido(norm(r.n), norm(m[1])))) return novaEntrada({ valor: 0, texto: m[1] });
    if ((m = s.match(new RegExp("^(?:o\\s+)?limite\\s+(?:do|no|de|da)\\s+(?:meu\\s+|minha\\s+)?(.+?)\\s+(?:[eé]|=|:|de|agora\\s+[eé]|ficou(?:\\s+em)?)\\s+" + VALOR + "\\s*(?:reais)?[.!]?$", "i")))) {
      const v = num(m[2]); if (!(v > 0)) return null; const nome = m[1].replace(/^cart(?:[aã]o|ao)\s+/i, "");
      let c = achaCartao(nome); if (c?.ambiguo) return `Qual cartão: ${c.ambiguo.map((x) => x.n).join(" ou ")}?`; if (!c) c = cartaoAuto(nome); if (!c) return null;
      c.lim = v; if (!c.tipo) c.tipo = "credito"; delete c.auto; return `Limite do ${c.n}: ${brl(v)}.\n` + linhaCartao(c);
    }
    if ((m = s.match(new RegExp("^(comprei|paguei|gastei\\s+com)\\s+([^\\d]{2,60}?)\\s+(?:por\\s+|de\\s+)?" + VALOR + "\\s*(?:reais)?\\s*(.*)$", "i"))) && !/^(?:a|o)?\s*conta\b/i.test(m[2])) {
      const v = num(m[3]); if (!(v > 0)) return null; const x = lerGastoTexto(m[4] || ""), y = lerGastoTexto(m[2]);
      if (/\d/.test(x.r.replace(/\bcart(?:[aã]o|ao)\b.*$/i, ""))) return null;
      return novoGasto({ valor: v, parcelas: x.parc || y.parc, texto: (y.r + " " + x.r).trim(), data: x.d || y.d, forcar: /\b(outro|outra|de novo|mais um)\b/i.test(s) });
    }
    if ((m = s.match(new RegExp("^(recebi|ganhei|entrou|entraram|caiu)\\s+" + VALOR + "\\s*(?:reais)?\\s*(.*)$", "i")))) {
      const v = num(m[2]); if (!(v > 0)) return null;
      const x = lerGastoTexto(m[3] || ""), desc = x.r.replace(/^(?:de|do|da|com|no|na|em)\s+/i, "").replace(/[.!]+$/, "").trim();
      if (/\d/.test(desc) || x.parc) return null;
      return novaEntrada({ valor: v, texto: desc, data: x.d, forcar: /\b(outro|outra|de novo|mais um)\b/i.test(s) });
    }
    if ((m = s.match(/^(agend[ae]r?|marc[ae]r?|marque)\s*:?\s*(.*)$/i))) {
      const x = lerData(m[2]); if (!x.r) return "Me diga o compromisso, por exemplo: agenda sexta 10h reunião";
      // escrito de um jeito solto ("às 3 da tarde"): deixa a IA entender
      if (!deIA && ((!x.h && /\d|tarde|manh[ãa]|noite|meio.dia/i.test(x.r)) || (x.h && x.h < "07:00") || /^(um|uma|o|a)\s/i.test(x.r) || !x.d && /semana|m[êe]s|dia\s/i.test(x.r))) return null;
      const ev = { id: uid(), d: x.d || hoje(), h: x.h || "09:00", t: x.r.replace(/^(de|o|a|para|pra)\s+/i, "") }; S.ev.push(ev);
      return `Agendado: ${ev.t}\n${quando(ev.d)} às ${ev.h}.${x.h ? "" : " (Sem horário, coloquei 09:00.)"}`;
    }
    if ((m = s.match(/^(tarefa|fazer|to ?do)\s*:?\s*(.+)$/i))) { const e = achaEmp(m[2]); S.tasks.push({ id: uid(), t: m[2], ok: false, emp: e?.id }); return `Tarefa criada: ${m[2]}. Você tem ${S.tasks.filter((x) => !x.ok).length} pendente(s).`; }
    if ((m = s.match(/^(comi|almocei|jantei|lanchei|tomei caf[ée]( da manh[ãa])?)\s*:?\s*(.*)$/i))) {
      if (!saudeOk()) return DIETA_OFF;
      const k = m[3].match(/(\d+)\s*kcal/i), p = m[3].match(/(\d+)\s*g\s*(de\s*)?prot/i);
      if (!k) return null;
      const v = m[1].toLowerCase(), ref = v.startsWith("almo") ? "Almoço" : v.startsWith("jant") ? "Jantar" : v.startsWith("tomei") ? "Café da manhã" : v.startsWith("lanch") ? "Lanche" : refPelaHora();
      S.meals.push({ id: uid(), d: hoje(), ref, desc: m[3].replace(k[0], "").replace(p?.[0] || "#", "").trim() || ref, kcal: +k[1], prot: p ? +p[1] : 0 });
      return `Registrado no ${ref.toLowerCase()}: ${k[1]} kcal.\nHoje: ${kcalHoje().k} de ${S.metaKcal} kcal.`;
    }
    if ((m = s.match(/^(nota|anota|anotar)\s*:?\s*(.+)$/i))) { S.notes.push({ id: uid(), t: m[2].slice(0, 40), b: m[2], u: Date.now() }); return "Nota salva em Notas."; }
    if ((m = s.match(/^(fiz|feito|marquei)\s+(.+)$/i))) { const h = S.hab.find((x) => x.n.toLowerCase().includes(m[2].toLowerCase()) || m[2].toLowerCase().includes(x.n.toLowerCase().split(" ")[0])); if (h) { h.done = h.done || {}; h.done[hoje()] = 1; return `Hábito marcado: ${h.n}.`; } }
    return null;
  }

  // O que a IA precisa saber para entender o pedido
  function contexto() {
    const n = agora(), h = hoje(), sem = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
    const prox7 = Array.from({ length: 7 }, (_, i) => { const d = addD(n, i); return sem[d.getDay()] + " " + ymd(d); }).join(", ");
    return [
      `agora: ${h} ${pad(n.getHours())}:${pad(n.getMinutes())} (${sem[n.getDay()]}); próximos dias: ${prox7}`,
      `nome: ${S.cfg.nome || "não informado"}`,
      `perfil (informado pela pessoa): ${perfilTexto() || "nada ainda"}; perguntar_perfil: ${perguntaPerfil()}`,
      `estilo de resposta: ${S.perfil.estilo === "curto" ? "bem curto" : S.perfil.estilo === "detalhado" ? "mais detalhado" : "normal"}`,
      `lembretes: ${S.lembretes.filter((x) => x.on !== false).slice(0, 20).map((x) => x.t + " " + x.h + " " + descDias(x)).join("; ") || "nenhum"}`,
      `o que você sabe do usuário: ${MEM().map((x) => x.x).join("; ") || "nada"}`,
      `empresas: ${EMPS().map((e) => e.n + (e.meta ? " (meta " + brl(e.meta) + ")" : "")).join(", ") || "nenhuma"}`,
      `contas do mês: ${CONTAS().map((c) => c.n + " " + brl(+c.val) + " dia " + c.dia + (c.parc ? " parcela " + parcelaNum(c, ymd(agora()).slice(0, 7)) + "/" + c.parc : "")).join(", ") || "nenhuma"}`,
      `próximos meses (contas fixas + parcelas): ${[1, 2, 3, 4, 5, 6].map((i) => { const d = new Date(agora()); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + i); const mk = ymd(d).slice(0, 7); const l = (S.contas || []).filter((c) => parcelaOk(c, mk)), pc = S.tx.filter((x) => x.parc && x.tipo === "saida" && x.d.startsWith(mk)).reduce((t, x) => t + (+x.val || 0), 0); return mk + " " + brl(l.reduce((t, c) => t + (+c.val || 0), 0) + pc) + (l.some((c) => c.parc > 1 && parcelaNum(c, mk) === +c.parc) ? " (última parcela de " + l.filter((c) => c.parc > 1 && parcelaNum(c, mk) === +c.parc).map((c) => c.n).join(", ") + ")" : ""); }).join("; ")}`,
      `cartões (só apelido e bandeira): ${S.cartoes.map((c) => c.n + (c.band ? " (" + c.band + ")" : "") + (c.tipo ? " " + c.tipo : "") + ": " + linhaCartao(c).replace(/^Saldo do [^:]+: /, "saldo ")).join("; ") || "nenhum"}`,
      `a receber: ${S.receber.map((r) => r.n + " " + brl(+r.val) + " dia " + r.dia + (r.fixo ? " todo mês" : " (" + r.mes + ")") + ((r.recebidos || {})[h.slice(0, 7)] ? " (já recebido este mês)" : "")).join("; ") || "nada"}`,
      `últimos lançamentos (não registre de novo): ${S.tx.filter((x) => x.d <= h).slice(-8).map((x) => x.d + " " + (x.tipo === "entrada" ? "+" : "-") + brl(+x.val) + " " + x.desc).join("; ") || "nenhum"}`,
      `saldo do mês ${brl(totais().b)} (entrou ${brl(totais().e)}, saiu ${brl(totais().s)}); teto do mês: ${S.cfg.teto ? brl(+S.cfg.teto) : "não definido"}; orçamento por categoria: ${Object.entries(S.orc).map(([c, v]) => c + " " + v).join(", ")}`,
      `próximos compromissos: ${proxEv(8).map((x) => x.d + " " + x.h + " " + x.t).join("; ") || "nenhum"}`,
      `tarefas pendentes: ${S.tasks.filter((x) => !x.ok).slice(0, 15).map((x) => x.t).join("; ") || "nenhuma"}`,
      `hábitos da rotina: ${S.hab.map((x) => x.n + (x.done?.[h] ? " (feito hoje)" : "")).join("; ") || "nenhum"}`,
      `dieta: ${saudeOk() ? "ligada; hoje " + kcalHoje().k + " de " + S.metaKcal + " kcal" : "desligada (falta autorizar dados de saúde)"}`,
      `notas: ${S.notes.slice(-8).map((x) => x.t).join("; ") || "nenhuma"}`,
      `projetos: ${S.projetos.map((x) => { const et = Array.isArray(x.etapas) ? x.etapas : [], pr = et.find((e) => !e.ok); return x.n + " (" + x.st + (et.length ? ", " + et.filter((e) => e.ok).length + "/" + et.length + " etapas" : "") + (pr ? ", próximo: " + pr.t : "") + (x.prazo ? ", prazo " + x.prazo : "") + ")"; }).join("; ") || "nenhum"}`,
      `peso: ${[...S.peso].sort((a, b) => a.d.localeCompare(b.d)).slice(-8).map((x) => x.d + " " + x.kg + "kg").join(", ") || "sem registros"}${S.cfg.metaPeso ? "; meta " + S.cfg.metaPeso + "kg" : ""}; treinos nos últimos 7 dias: ${treinosEm(7)}`,
    ].join("\n");
  }


  // ---------- perfil (só o que a pessoa conta; nada de busca externa) ----------
  const PERFIL_CAMPOS = { funcao: "profissão", objetivo: "objetivo", rotina: "rotina", acorda: "acorda", dorme: "dorme", metaFin: "meta financeira", renda: "renda mensal", diaPag: "dia do pagamento", metaSaude: "meta de saúde", estilo: "estilo" };
  function perfilTexto() {
    const P = S.perfil; return Object.entries(PERFIL_CAMPOS).filter(([k]) => P[k] != null && P[k] !== "" && (k !== "metaSaude" || saudeOk()))
      .map(([k, n]) => n + ": " + (k === "renda" ? brl(+P[k]) : P[k])).join("; ");
  }
  function perguntaPerfil() {
    const P = S.perfil; if (P.pulou || (P.perg || 0) >= 8) return "não";
    const falta = [!S.cfg.nome && "como quer ser chamado", !S.cfg.relZap && "a que horas quer receber o relatório diário no WhatsApp e de qual período (ontem, semana ou mês); ex.: 7h com o resumo de ontem", !P.funcao && "o que faz (profissão ou função)", !P.objetivo && "o que mais quer organizar com o Torvy", !P.rotina && "como é a rotina (que horas acorda, trabalha e dorme)", !P.metaFin && "uma meta financeira", P.renda == null && !P.semRenda && "a renda mensal, se quiser contar (opcional)"].filter(Boolean);
    return falta.length ? "sim, a próxima pergunta é: " + falta[0] : "não";
  }
  // ---------- lembretes ----------
  const NOMES_DIA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
  function diasDe(rep, data) {
    rep = String(rep || "").toLowerCase();
    if (!rep || /^(uma vez|única|unica|n[ãa]o)/.test(rep)) return [];
    if (/di[áa]ri|todo dia|todos os dias|sempre|cada dia/.test(rep)) return [0, 1, 2, 3, 4, 5, 6];
    if (/[úu]te|seg\w* a sex/.test(rep)) return [1, 2, 3, 4, 5];
    if (/fim de semana|fins de semana/.test(rep)) return [0, 6];
    const d = []; [[/dom/, 0], [/seg/, 1], [/ter/, 2], [/qua/, 3], [/qui/, 4], [/sex/, 5], [/s[áa]b/, 6]].forEach(([re, i]) => { if (re.test(rep)) d.push(i); });
    if (d.length) return d;
    if (/seman/.test(rep)) return [new Date((data || hoje()) + "T12:00:00").getDay()];
    return [0, 1, 2, 3, 4, 5, 6];
  }
  const descDias = (x) => (x.dias?.length ? (x.dias.length === 7 ? "todo dia" : x.dias.join(",") === "1,2,3,4,5" ? "dias úteis" : x.dias.map((i) => NOMES_DIA[i]).join(", ")) : x.d ? "em " + x.d.slice(8, 10) + "/" + x.d.slice(5, 7) : "uma vez");
  const TIPO_LEM = (c, t) => { c = String(c || "").toLowerCase(); const x = c + " " + String(t || "").toLowerCase();
    return /rem[ée]dio|medic|comprimido|insulina|rem\b/.test(x) ? "remedio" : /suplement|creatina|whey|vitamina|[ôo]mega/.test(x) ? "suplemento" : /[áa]gua/.test(x) ? "agua" : /almo[çc]|jantar|janta|caf[ée] da manh|lanche|refei[çc]|comer/.test(x) ? "refeicao" : "outro"; };
  function criarLembrete(a) {
    const t = cap(a.texto).slice(0, 140), h = horaOk(a.hora); if (!t || !h) return null;
    if (S.lembretes.length >= 40) return "Você já tem 40 lembretes. Apague alguns antes (escreva *lembretes* para ver).";
    const dias = diasDe(a.repetir, a.data); let d = null;
    if (!dias.length) { d = dataOk(a.data); const n = agora(); if (!a.data && h <= pad(n.getHours()) + ":" + pad(n.getMinutes())) d = ymd(addD(n, 1)); }
    const igual = S.lembretes.find((x) => x.t.toLowerCase() === t.toLowerCase() && x.h === h && x.d === d && (x.dias || []).join() === dias.join());
    if (igual) return `Esse lembrete já existe: ${t}, ${h}.`;
    const tipo = TIPO_LEM(a.categoria, t);
    if (tipo === "remedio" && !saudeOk()) return 'Lembrete de remédio é dado de saúde pela LGPD, então preciso da sua autorização antes. Responda *autorizo a dieta* (vale para dieta, peso e remédios) ou ligue em Ajustes > Privacidade.';
    S.lembretes.push({ id: uid(), t, h, d, dias, tipo, on: true, ts: Date.now() });
    return `⏰ Lembrete criado: ${t}, ${h} ${descDias({ d, dias })}.` + (tipo === "remedio" ? " Vou só lembrar no horário que você pediu; dose e uso, sempre com o seu médico." : "");
  }
  function apagarLembrete(t) {
    const l = S.lembretes.filter((x) => parecido(x.t, t)); if (!l.length) return `Não achei lembrete de "${t}". Escreva *lembretes* para ver a lista.`;
    S.lembretes = S.lembretes.filter((x) => !l.includes(x)); S.lemApag = [...(S.lemApag || []), ...l.map((x) => x.id)].slice(-100); return `Lembrete apagado: ${l.map((x) => x.t + " " + x.h).join(", ")}.`;
  }
  // ---------- evolução (peso, dieta, treinos, finanças) ----------
  const kg = (v) => (Math.round(v * 10) / 10).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + " kg";
  const dmy = (d) => d.slice(8, 10) + "/" + d.slice(5, 7);
  const mudou = (dif) => (Math.abs(dif) < 0.05 ? "manteve o peso" : dif < 0 ? "perdeu " + kg(-dif) : "ganhou " + kg(dif));
  const ehTreino = (n) => /trein|academia|muscula|corrid|corri|pedal|nata|crossfit|perna|caminh/i.test(n);
  function treinosEm(dias) {
    const ini = ymd(addD(agora(), -(dias - 1))); let n = 0;
    for (const h of S.hab) if (ehTreino(h.n)) for (const d of Object.keys(h.done || {})) if (d >= ini && h.done[d]) n++;
    return n;
  }
  function kcalMedia(dias) {
    const ini = ymd(addD(agora(), -(dias - 1))), por = {};
    for (const m of S.meals) if (m.d >= ini) por[m.d] = (por[m.d] || 0) + (+m.kcal || 0);
    const v = Object.values(por); return v.length ? { media: Math.round(v.reduce((a, x) => a + x, 0) / v.length), dias: v.length } : null;
  }
  function evolucao() {
    const linhas = [], P = [...S.peso].sort((a, b) => a.d.localeCompare(b.d) || a.ts - b.ts);
    if (P.length) {
      const ult = P.at(-1), pri = P[0], dif = ult.kg - pri.kg;
      linhas.push(`⚖️ Peso: ${kg(ult.kg)} (${dmy(ult.d)}).` + (P.length > 1 ? ` Desde ${dmy(pri.d)} você ${mudou(dif)}.` : ""));
      const ini7 = ymd(addD(agora(), -7)), ant = [...P].reverse().find((x) => x.d <= ini7);
      if (ant && ant !== ult && ant !== pri) linhas.push(`Na última semana: ${mudou(ult.kg - ant.kg)}.`);
      if (S.cfg.metaPeso) { const falta = ult.kg - S.cfg.metaPeso; linhas.push(Math.abs(falta) < 0.05 ? `🎯 Você chegou à meta de ${kg(S.cfg.metaPeso)}!` : `🎯 Meta ${kg(S.cfg.metaPeso)}: faltam ${kg(Math.abs(falta))}.`); }
    } else linhas.push('⚖️ Peso: nenhum registro ainda. Mande, por exemplo, "pesei 82,5".');
    const k = kcalMedia(7); if (k) linhas.push(`🍽️ Dieta (7 dias): média de ${k.media} kcal por dia registrado, meta de ${S.metaKcal}.`);
    linhas.push(`💪 Treinos nos últimos 7 dias: ${treinosEm(7)}.`);
    linhas.push(`💰 Saldo do mês: ${brl(totais().b)}.`);
    return "Sua evolução\n" + linhas.join("\n");
  }
  function registrarPeso(v, d) {
    if (!saudeOk()) return DIETA_OFF;
    if (!(v >= 25 && v <= 350)) return "Esse peso parece estranho. Mande só o número em kg, por exemplo: pesei 82,5";
    const dia = dataOk(d); S.peso = S.peso.filter((x) => x.d !== dia); S.peso.push({ d: dia, kg: Math.round(v * 10) / 10, ts: Date.now() });
    const P = [...S.peso].sort((a, b) => a.d.localeCompare(b.d)), pri = P[0], dif = v - pri.kg;
    let r = `Peso registrado: ${kg(v)}.`;
    if (P.length > 1 && pri.d !== dia) r += ` Desde ${dmy(pri.d)} você ${mudou(dif)}.`;
    if (S.cfg.metaPeso) { const falta = v - S.cfg.metaPeso; r += Math.abs(falta) < 0.05 ? " Meta alcançada! 🎉" : ` Faltam ${kg(Math.abs(falta))} para a meta.`; }
    return r;
  }

  // ---------- ações estruturadas que a IA devolve ----------
  const cap = (x) => { x = String(x || "").trim(); return x ? x[0].toUpperCase() + x.slice(1) : x; };
  const dataOk = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || "") ? d : hoje());
  const horaOk = (h) => { const m = String(h || "").match(/^(\d{1,2}):(\d{2})$/); return m && +m[1] < 24 && +m[2] < 60 ? pad(+m[1]) + ":" + m[2] : null; };
  // ---------- conselho a cada gasto: teto da categoria, teto do mês, ritmo e saldo ----------
  function conselhoGasto(cat) {
    const n = agora(), dias = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate(), passou = n.getDate() / dias, falta = dias - n.getDate();
    const T = totais(), teto = +S.cfg.teto || Object.values(S.orc || {}).reduce((a, x) => a + (+x || 0), 0);
    const lim = +S.orc[cat] || 0, g = T.m.filter((x) => x.tipo === "saida" && x.cat === cat).reduce((a, x) => a + x.val, 0);
    const l = [];
    if (lim && g > lim) l.push(`⚠️ Passou o teto de ${cat} em ${brl(g - lim)}. Para fechar o mês no azul, segure ${cat} nos próximos ${falta} dias.`);
    else if (lim && g >= lim * 0.8) l.push(`Atenção: já usou ${Math.round((g / lim) * 100)}% do teto de ${cat} e faltam ${falta} dias. Sobram ${brl(lim - g)}.`);
    if (teto && T.s > teto) l.push(`⚠️ O total do mês (${brl(T.s)}) passou do seu teto de ${brl(teto)}.`);
    else if (teto && T.s >= teto * 0.9) l.push(`Atenção: ${Math.round((T.s / teto) * 100)}% do teto do mês já foi.`);
    else if (teto && T.s / teto < passou - 0.15 && n.getDate() >= 7) l.push(`Muito bem: você está gastando abaixo do ritmo do mês (${Math.round((T.s / teto) * 100)}% do teto com ${Math.round(passou * 100)}% do mês). Siga assim.`);
    if (T.e > 0) l.push(`Saldo do mês: ${brl(T.b)}.`);
    return l.length ? "\n" + l.join("\n") : "";
  }
  // ---------- cartões (apelido + bandeira; abate cada gasto do valor do mês) ----------
  // carimbo sempre crescente: gasto e acerto de saldo no mesmo milissegundo ficam na ordem certa
  const marca = () => (S.ultTs = Math.max(Date.now(), (+S.ultTs || 0) + 1));
  const diasMes = (y, mm) => new Date(y, mm + 1, 0).getDate();
  // ciclo atual: do dia que renova (ou fecha) até a véspera do próximo
  function cicloCartao(c, ref = agora()) {
    const R = Math.min(Math.max(Math.round(+c.dia) || 1, 1), 31), y = ref.getFullYear(), mm = ref.getMonth();
    const ini = ref.getDate() >= Math.min(R, diasMes(y, mm)) ? new Date(y, mm, Math.min(R, diasMes(y, mm))) : new Date(y, mm - 1, Math.min(R, diasMes(y, mm - 1)));
    const prox = new Date(ini.getFullYear(), ini.getMonth() + 1, Math.min(R, diasMes(ini.getFullYear(), ini.getMonth() + 1)));
    return { ini: ymd(ini), prox: ymd(prox) };
  }
  function saldoCartao(c) {
    const { ini, prox } = cicloCartao(c), l = S.tx.filter((x) => x.cartao === c.id && x.tipo === "saida" && x.d >= ini && x.d < prox);
    const gasto = l.reduce((a, x) => a + (+x.val || 0), 0), base = c.base && c.base.ini === ini ? c.base : null;
    const depois = base ? l.filter((x) => (x.ts || 0) > base.ts).reduce((a, x) => a + (+x.val || 0), 0) : gasto;
    const lim = +c.lim || 0, tem = base || lim > 0;
    return { ini, prox, gasto, lim, tem, resta: tem ? Math.round(((base ? +base.v : lim) - depois) * 100) / 100 : 0, n: l.length };
  }
  const renova = (c, s) => `${c.tipo === "credito" ? "Fecha" : "Renova"} em ${s.prox.slice(8, 10)}/${s.prox.slice(5, 7)}`;
  function linhaCartao(c) {
    const s = saldoCartao(c);
    if (!s.tem) return `${c.n}: ${brl(s.gasto)} gastos neste ciclo. ${renova(c, s)}.`;
    if (s.resta < 0) return `⚠️ ${c.n}: passou ${brl(-s.resta)} do valor${s.lim ? ` de ${brl(s.lim)}` : ""}. ${renova(c, s)}.`;
    return `Saldo do ${c.n}: ${brl(s.resta)}${s.lim ? ` de ${brl(s.lim)}` : ""}${s.lim && s.resta <= s.lim * 0.2 ? " (está acabando)" : ""}. ${renova(c, s)}.`;
  }
  // acha o cartão citado no texto. Sem a palavra "cartão", só vale o apelido inteiro (ex.: "almoço no pluxee")
  function cartaoNoTexto(t) {
    const comCartao = /\bcart(?:[aã]o|ao)\b/i.test(t), tw = new Set(palavrasCartao(t));
    if (!S.cartoes.length) return comCartao ? { falta: true, resto: tirarCartao(t), nome: palavrasCartao(t).slice(0, 3).join(" ") } : null;
    const pts = S.cartoes.map((c) => {
      const nw = palavrasCartao(c.n), fraco = !comCartao && !ALIAS_FORTE.has(nw.join(" ")) && BANDEIRAS.some((b) => APELIDO_BAND[b].includes(nw.join(" "))); // "no elo da praça" não é o cartão Elo
      const nome = !fraco && nw.length > 0 && nw.every((w) => tw.has(w));
      const band = (APELIDO_BAND[c.band] || []).some((a) => a.split(" ").every((w) => tw.has(w)));
      const forte = !comCartao && !nome && (APELIDO_BAND[c.band] || []).some((a) => ALIAS_FORTE.has(a) && tw.has(a)); // "almoço no pluxee" sem dizer "cartão"
      const parte = !nome && comCartao && nw.some((w) => tw.has(w) && !PALAVRAS_BAND.has(w)); // "cartão Nubank" acha "Nubank Mastercard"
      return { c, p: (nome ? 10 + nw.length : parte ? 5 : 0) + (band && (comCartao || nome || forte) ? 1 : 0) };
    }).filter((x) => x.p > 0).sort((a, b) => b.p - a.p);
    if (!pts.length) return comCartao ? { falta: true, resto: tirarCartao(t), nome: palavrasCartao(t).slice(0, 3).join(" ") } : null;
    if (pts.length > 1 && pts[0].p === pts[1].p) return { ambiguo: pts.filter((x) => x.p === pts[0].p).map((x) => x.c) };
    return { c: pts[0].c, resto: tirarCartao(t, pts[0].c) };
  }
  // tira "no cartão Pluxee" / "com o BB Visa" da descrição e deixa o resto ("mercado")
  function tirarCartao(t, c) {
    const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const toks = c ? [...new Set([...palavrasCartao(c.n), ...String(c.n).toLowerCase().split(/\s+/).filter((w) => w.length > 1 && !/^(de|do|da)$/.test(w)), ...(APELIDO_BAND[c.band] || []).flatMap((a) => a.split(" "))])].map(esc) : [];
    const prep = "(?:\\b(?:no|na|com|pelo|pela|usando|via|em)\\s+(?:o\\s+|a\\s+|meu\\s+|minha\\s+)?)?";
    const tipo = "(?:\\s+(?:de|do|da)\\s+(?:alimenta[cç][aã]o|refei[cç][aã]o|cr[eé]dito|d[eé]bito|benef[ií]cio))?(?:\\s+(?:de|do|da|bandeira))*";
    let r = String(t);
    if (/\bcart(?:[aã]o|ao)\b/i.test(r)) r = r.replace(new RegExp(prep + "\\bcart(?:[aã]o|ao)\\b" + tipo + (toks.length ? "(?:\\s+(?:(?:de|do|da)\\s+)?(?:" + toks.join("|") + ")(?![\\wà-ú]))*" : "(?:\\s+\\S+){0,2}\\s*$"), "i"), " ");
    else if (toks.length) r = r.replace(new RegExp(prep + "\\b(?:" + toks.join("|") + ")(?:\\s+(?:" + toks.join("|") + "))*\\b", "i"), " ");
    return r.replace(/\s+/g, " ").replace(/^(?:em|no|na|de|com|pro|pra)\s+/i, "").trim();
  }
  const achaCartao = (n) => { if (!n) return null; const r = cartaoNoTexto(/cart/i.test(n) ? n : "cartão " + n); return r?.c || (r?.ambiguo ? r : null); };
  // ---------- gasto único para WhatsApp, app e IA: um caminho só, os mesmos dados ----------
  const mesesPt = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  const r2 = (v) => Math.round((+v || 0) * 100) / 100;
  const maisMeses = (ds, n) => { const [y, m, d] = ds.split("-").map(Number), t = new Date(y, m - 1 + n, 1); return ymd(new Date(t.getFullYear(), t.getMonth(), Math.min(d, diasMes(t.getFullYear(), t.getMonth())))); };
  const mesCurto = (ds) => mesesPt[+ds.slice(5, 7) - 1] + "/" + ds.slice(2, 4);
  const quandoGasto = (ds) => { const h = hoje(); if (ds === h) return ""; if (ds === ymd(addD(agora(), -1))) return " (ontem)"; return ` (${ds.slice(8, 10)}/${ds.slice(5, 7)})`; };
  // nome do cartão como a pessoa falou: "no cartão Visa de João" -> "Visa de João"
  const PARA_CARTAO = /^(em|no|na|nos|nas|para|pra|pro|hoje|ontem|anteontem|e|com|que|foi|por|parcelad[oa]|parcelas?|vezes|dia|semana|reais|real)$/i;
  function nomeCartaoFalado(t) {
    const m = String(t || "").match(/\bcart(?:[aã]o|ao)\s+(.+)$/i); if (!m) return "";
    const w = m[1].replace(/[.,;!?]+/g, " ").split(/\s+/).filter(Boolean), out = [];
    let i = 0; while (i < w.length && /^(de|do|da)$/i.test(w[i]) && /^(cr[eé]dito|d[eé]bito|alimenta[cç][aã]o|refei[cç][aã]o|benef[ií]cio)$/i.test(w[i + 1] || "")) i += 2;
    for (; i < w.length && out.length < 5; i++) {
      if (PARA_CARTAO.test(w[i]) || /\d/.test(w[i])) break;
      if (/^(de|do|da)$/i.test(w[i]) && (!w[i + 1] || PARA_CARTAO.test(w[i + 1]) || /\d/.test(w[i + 1]))) break;
      out.push(w[i]);
    }
    const n = out.join(" ").replace(/\s+(de|do|da)$/i, "");
    return n ? n.split(" ").map((x, j) => (j && /^(de|do|da)$/i.test(x) ? x.toLowerCase() : x[0].toUpperCase() + x.slice(1))).join(" ") : "";
  }
  // Cartão citado e ainda não guardado: guarda sozinho, só com o nome e a bandeira que a pessoa falou
  function cartaoAuto(nome, bandeira) {
    let n = cap(String(nome || "").trim()).slice(0, 40); if (!n || temNumeroCartao(n)) return null;
    const so = BANDEIRAS.find((b) => APELIDO_BAND[b].includes(palavrasCartao(n).join(" ")));
    if (so) n = so; else if (!palavrasCartao(n).length) n = /d[eé]bito/i.test(n) ? "Cartão de débito" : /aliment|refei|benef|vale/i.test(n) ? "Cartão de alimentação" : "Cartão de crédito";
    const ja = S.cartoes.find((c) => norm(c.n) === norm(n)); if (ja) return ja;
    const band = BANDEIRAS.find((b) => norm(b) === norm(bandeira)) || bandeiraDe(n) || so || "";
    const c = { id: uid(), n, band, tipo: tipoCartaoDe(n, band), lim: 0, dia: 1, auto: true }; S.cartoes.push(c); return c;
  }
  // Mesmo gasto mandado duas vezes (print + texto, áudio repetido): não duplica
  function repetido(tipo, val, d, desc, cartaoId) {
    const agoraMs = Date.now();
    return S.tx.find((x) => x.tipo === tipo && Math.abs((+x.val || 0) - val) < 0.01 && x.d === d && agoraMs - (+x.ts || 0) < 20 * 60000 &&
      !((cartaoId || x.cartao) && x.cartao !== cartaoId) && // um no cartão e outro não, ou cartões diferentes = compras diferentes
      ((cartaoId && x.cartao === cartaoId) || parecido(norm(String(x.desc || "").replace(/\s*\(\d+\/\d+\)$/, "")), norm(desc)) || !desc));
  }
  // o: { valor (total), valorParcela, parcelas, parcelaAtual, texto, categoria, cartao, bandeira, data, forcar }
  function novoGasto(o) {
    let desc = String(o.texto || "").trim(), cartao = null, novoCartao = false;
    const pedidoCartao = String(o.cartao || "").trim();
    if (pedidoCartao) {
      const r = achaCartao(pedidoCartao);
      if (r?.ambiguo) return `Qual cartão: ${r.ambiguo.map((x) => x.n).join(" ou ")}? Não anotei; repita dizendo o cartão.`;
      cartao = r || null;
      if (!cartao) { cartao = cartaoAuto(/cart/i.test(pedidoCartao) ? nomeCartaoFalado(pedidoCartao) || pedidoCartao.replace(/^.*?cart(?:[aã]o|ao)\s*/i, "") : pedidoCartao, o.bandeira); novoCartao = !!cartao; }
      if (cartao) desc = tirarCartao(desc, cartao) || desc;
    } else if (/\bcart(?:[aã]o|ao)\b/i.test(desc)) {
      const ct = cartaoNoTexto(desc);
      if (ct?.ambiguo) return `Qual cartão: ${ct.ambiguo.map((c) => c.n).join(" ou ")}? Ex.: gastei ${brl(+o.valor || +o.valorParcela || 0).replace("R$ ", "")} no cartão ${ct.ambiguo[0].n}`;
      if (ct?.c) { cartao = ct.c; desc = ct.resto; }
      else { const nome = nomeCartaoFalado(desc); cartao = cartaoAuto(nome || "cartão de crédito"); novoCartao = !!cartao; desc = desc.replace(new RegExp("\\s*(?:no|na|com|pelo|pela)?\\s*(?:o\\s+|meu\\s+)?cart(?:[aã]o|ao)\\s*" + (nome ? nome.split(" ").map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+") : "(?:de\\s+(?:cr[eé]dito|d[eé]bito))?"), "i"), " ").trim(); }
    } else if (S.cartoes.length) {
      // sem a palavra "cartão": só o apelido inteiro de um cartão já guardado ("almoço no pluxee")
      const ct = cartaoNoTexto(desc);
      if (ct?.c) { cartao = ct.c; desc = ct.resto; }
    }
    desc = desc.replace(/\b(?:outro|outra|de novo|mais um|mais uma)\b/gi, " ").replace(/\s+/g, " ").trim();
    for (let i = 0; i < 3; i++) desc = desc.replace(/^(?:em|no|na|de|do|da|com|pro|pra|pelo|pela)\s+/i, "").replace(/^(?:um|uma|uns|umas|o|a|os|as)\s+(?=\S)/i, "").replace(/\s+(?:no|na|com|pelo|pela|de|do|da|o|a|e)$/i, "").trim();
    if (/^(?:em|no|na|de|do|da|com|pro|pra|pelo|pela|o|a|os|as|um|uma|e)?$/i.test(desc)) desc = "";
    desc = cap(desc);
    const n = Math.round(+o.parcelas || 0), parc = n >= 2 && n <= 72 ? n : 0, k = parc ? Math.min(Math.max(Math.round(+o.parcelaAtual || 1), 1), parc) : 1;
    let vp = r2(o.valorParcela), total = r2(o.valor);
    if (parc) { if (!(vp > 0) && total > 0) vp = r2(total / parc); if (!(total > 0)) total = r2(vp * parc); }
    const v1 = parc ? vp : total; if (!(v1 > 0)) return `Faltou o valor${desc ? ` de "${desc}"` : ""}. Mande de novo com o valor, ex.: gastei 30 no almoço.`;
    const d = dataOk(o.data), g = guessCat(desc), cat = CATS_OK.includes(o.categoria) && o.categoria !== "Outros" ? o.categoria : g !== "Outros" ? g : cartao?.tipo === "beneficio" ? "Alimentação" : CATS_OK.includes(o.categoria) ? o.categoria : "Outros";
    if (!o.forcar) { const rep = repetido("saida", v1, d, desc, cartao?.id); if (rep && novoCartao) S.cartoes = S.cartoes.filter((c) => c !== cartao); if (rep) return `Esse gasto já estava anotado: ${rep.desc}, ${brl(+rep.val)}${quandoGasto(rep.d)}. Não repeti. Se foi outro, mande de novo com "outro".`; }
    const nome = desc || (cartao ? "Compra no " + cartao.n : "Gasto");
    if (!parc) {
      S.tx.push({ id: uid(), d, desc: nome, cat, val: v1, tipo: "saida", ...(cartao ? { cartao: cartao.id } : {}), ts: marca() });
    } else {
      const grp = uid();
      for (let i = k; i <= parc; i++) {
        const val = i === parc && k === 1 ? r2(total - vp * (parc - 1)) : vp;
        S.tx.push({ id: uid(), d: maisMeses(d, i - k), desc: `${nome} (${i}/${parc})`, cat, val, tipo: "saida", parc: { i, n: parc, g: grp }, ...(cartao ? { cartao: cartao.id } : {}), ts: marca() });
      }
    }
    let r = parc
      ? `Anotado: ${nome}, ${brl(total)} em ${parc}x de ${brl(vp)} (${cat})${quandoGasto(d)}${cartao ? `, no cartão ${cartao.n}` : ""}.\nParcelas ${k === 1 ? "" : `${k} a ${parc} `}em ${mesCurto(d)}${parc - k >= 1 ? ` até ${mesCurto(maisMeses(d, parc - k))}` : ""}. Este mês: ${brl(vp)}.`
      : `Anotado: − ${brl(v1)} em ${cat} (${nome})${quandoGasto(d)}${cartao ? `, no cartão ${cartao.n}` : ""}.`;
    if (novoCartao) r += `\nCartão novo guardado: ${cartao.n}${cartao.band && norm(cartao.band) !== norm(cartao.n) ? ` (${cartao.band})` : ""}. Se quiser controlar o limite: "limite do ${cartao.n} é 2000".`;
    else if (cartao) r += "\n" + linhaCartao(cartao);
    if (!cartao) r += conselhoGasto(cat);
    return r;
  }
  // Entrada: se bate com algo "a receber" do mês, marca como recebido em vez de duplicar
  function novaEntrada(o) {
    let v = r2(o.valor); const desc = cap(String(o.texto || "").trim()) || "Entrada", d = dataOk(o.data);
    const mk = d.slice(0, 7), rc = S.receber.find((r) => (r.fixo ? (r.ini || mk) <= mk : r.mes === mk) && !(r.recebidos || {})[mk] && desc !== "Entrada" && parecido(norm(r.n), norm(desc)));
    if (!(v > 0) && rc) v = r2(rc.val);
    if (!(v > 0) && desc !== "Entrada") { const ja = S.receber.find((r) => parecido(norm(r.n), norm(desc)) && (r.recebidos || {})[mk]); if (ja) return `${ja.n} já está marcado como recebido este mês.`; }
    if (!(v > 0)) return `Faltou o valor${o.texto ? ` de "${o.texto}"` : ""}. Ex.: recebi 300 de freela.`;
    if (!o.forcar) { const rep = repetido("entrada", v, d, desc); if (rep) return `Essa entrada já estava anotada: ${rep.desc}, ${brl(+rep.val)}. Não repeti. Se foi outra, mande de novo com "outra".`; }
    if (rc) { rc.recebidos = rc.recebidos || {}; rc.recebidos[mk] = 1; S.tx.push({ id: uid(), rec: rc.id + mk, d, desc: rc.n, cat: "Outros", val: v, tipo: "entrada", ts: marca() }); return `Recebido: ${rc.n}, + ${brl(v)}${quandoGasto(d)}. Saldo do mês: ${brl(totais().b)}.`; }
    S.tx.push({ id: uid(), d, desc, cat: "Outros", val: v, tipo: "entrada", ts: marca() });
    return `Anotado: + ${brl(v)} (${desc})${quandoGasto(d)}. Saldo do mês: ${brl(totais().b)}.`;
  }
  function novoReceber(a) {
    const t = cap(String(a.texto || "").trim()).slice(0, 60), v = r2(a.valor), dia = Math.round(+a.dia || 0) || agora().getDate();
    if (!t || !(v > 0) || dia < 1 || dia > 31) return `Para guardar o que vai entrar, diga o quê, quanto e o dia. Ex.: vou receber 3000 de salário todo dia 5.`;
    const mk = hoje().slice(0, 7), fixo = !/^(uma vez|este m[eê]s|s[óo] este|mes que vem|m[eê]s que vem|pr[óo]ximo m[eê]s)/i.test(String(a.repetir || "todo mês")), mes = /que vem|pr[óo]ximo/i.test(String(a.repetir || "")) ? maisMeses(hoje(), 1).slice(0, 7) : mk;
    const ja = S.receber.find((r) => norm(r.n) === norm(t)); if (ja) { ja.val = v; ja.dia = dia; return `Atualizado em A receber: ${ja.n}, ${brl(v)}, dia ${dia}.`; }
    S.receber.push({ id: uid(), n: t, val: v, dia, ...(fixo ? { fixo: true, ini: mk } : { mes }), recebidos: {} });
    return `Anotado em A receber: ${t}, ${brl(v)}, ${fixo ? "todo dia " + dia : "dia " + dia + " (uma vez)"}. Quando cair, mande "recebi ${t.toLowerCase()}".`;
  }
  // "gastei 30 no uber ontem", "comprei tênis 300 em 3x", "gastei 1.200 dia 12": tira data e parcelas do texto
  function lerGastoTexto(t) {
    let r = " " + t + " ", d = null, parc = 0, m; const n = agora();
    const take = (re) => { const x = r.match(re); if (x) r = r.replace(x[0], " "); return x; };
    if (take(/\s(?:de\s+)?anteontem(?=\s)/i)) d = ymd(addD(n, -2));
    else if (take(/\s(?:de\s+)?ontem(?=\s)/i)) d = ymd(addD(n, -1));
    else if (take(/\s(?:de\s+)?hoje(?=\s)/i)) d = hoje();
    else if ((m = take(/\s(?:no\s+dia\s+|dia\s+|em\s+)?(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s)/i))) { const y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : n.getFullYear(); let x = new Date(y, +m[2] - 1, +m[1]); if (!m[3] && x > addD(n, 1)) x = new Date(y - 1, +m[2] - 1, +m[1]); if (+m[1] >= 1 && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12) d = ymd(x); }
    else if ((m = take(/\s(?:no\s+)?dia\s+(\d{1,2})(?=\s)/i)) && +m[1] >= 1 && +m[1] <= 31) { let x = new Date(n.getFullYear(), n.getMonth(), Math.min(+m[1], diasMes(n.getFullYear(), n.getMonth()))); if (x > n) x = new Date(n.getFullYear(), n.getMonth() - 1, Math.min(+m[1], diasMes(n.getFullYear(), n.getMonth() - 1))); d = ymd(x); }
    if ((m = take(/\s(?:(?:parcelad[oa]|dividid[oa])\s+)?(?:em|de|no)?\s*(\d{1,2})\s*(?:x|vezes|parcelas?)(?:\s+(?:sem|s\/)\s+juros)?(?=\s)/i)) || (m = take(/\s(?:parcelad[oa]|dividid[oa])\s+em\s+(\d{1,2})(?=\s)/i))) parc = +m[1];
    return { d, parc, r: r.replace(/\s+/g, " ").trim() };
  }
  function criarCartao(a) {
    let bruto = String(a.texto || "").trim();
    if (temNumeroCartao(bruto)) return "Por segurança, não guardo número de cartão. Use só a bandeira ou um apelido, como Pluxee, Mastercard ou BB Visa.";
    let band = BANDEIRAS.find((b) => norm(b) === norm(a.bandeira)) || bandeiraDe(bruto), tipo = ["beneficio", "credito", "debito"].includes(a.categoria) ? a.categoria : tipoCartaoDe(bruto + " " + (a.categoria || ""), band) || a.dica || "";
    let n = cap(bruto.replace(/^(?:de|do|da)\s+(?:alimenta[cç][aã]o|refei[cç][aã]o|cr[eé]dito|d[eé]bito|benef[ií]cio)\s+/i, "").replace(/\s+(?:de|do|da)\s+(?:alimenta[cç][aã]o|refei[cç][aã]o|cr[eé]dito|d[eé]bito|benef[ií]cio)$/i, "").replace(/^(?:da\s+)?bandeira\s+/i, "").replace(/\s+(?:da\s+)?bandeira\s+/i, " ").trim()).slice(0, 40);
    const so = BANDEIRAS.find((b) => APELIDO_BAND[b].includes(palavrasCartao(n).join(" ")));
    if (so) { n = so; if (!band) band = so; if (!tipo) tipo = BENEFICIOS.includes(so) ? "beneficio" : ""; } // "cartão plus" = Pluxee; só a bandeira vira o nome certo
    if (!n || /\b(dia|fecha|vence|renova|vira)$/i.test(n) || /^(fecha|vence|renova|vira)\b/i.test(n)) return null; const v = +a.valor || 0, dia = Math.round(+a.dia || 0);
    const ja = S.cartoes.find((c) => norm(c.n) === norm(n));
    if (ja) { if (v > 0) ja.lim = v; if (dia >= 1 && dia <= 31) ja.dia = dia; if (band) ja.band = band; if (tipo) ja.tipo = tipo; return `Cartão ${ja.n} atualizado.\n` + linhaCartao(ja); }
    if (S.cartoes.length >= 20) return "Você já tem 20 cartões. Apague algum antes.";
    const c = { id: uid(), n, band, tipo, lim: v > 0 ? v : 0, dia: dia >= 1 && dia <= 31 ? dia : 1 }; S.cartoes.push(c);
    return `💳 Cartão cadastrado: ${c.n}${band && norm(band) !== norm(n) ? ` (${band})` : ""}${v > 0 ? (c.tipo === "credito" ? `, limite de ${brl(v)}` : `, ${brl(v)} por mês`) : ""}, ${c.tipo === "credito" ? "a fatura fecha" : "renova"} todo dia ${c.dia}.\nAgora é só mandar: gastei 20 no cartão ${c.n}.`;
  }
  function saldoInformado(nome, v, quieto) {
    const c = achaCartao(nome); if (c?.ambiguo) return `Qual cartão: ${c.ambiguo.map((x) => x.n).join(" ou ")}?`;
    if (!c) return quieto ? null : `Não achei o cartão "${nome}". Escreva *cartões* para ver a lista.`; if (!(v >= 0)) return null;
    c.base = { ini: cicloCartao(c).ini, v, ts: marca() }; return `Certo, acertei o saldo do ${c.n}.\n` + linhaCartao(c);
  }
  function verCartoes(nome) {
    nome = String(nome || "").trim();
    if (nome) { const c = achaCartao(nome); if (c?.ambiguo) return c.ambiguo.map(linhaCartao).join("\n"); if (c) { const s = saldoCartao(c), l = S.tx.filter((x) => x.cartao === c.id && x.d >= s.ini && x.d < s.prox).slice(-5).reverse(); return linhaCartao(c) + (l.length ? "\nÚltimos gastos:\n" + l.map((x) => `• ${x.d.slice(8, 10)}/${x.d.slice(5, 7)} ${x.desc} ${brl(+x.val)}`).join("\n") : ""); } }
    return S.cartoes.length ? "💳 Seus cartões:\n" + S.cartoes.map((c) => "• " + linhaCartao(c)).join("\n") : 'Nenhum cartão cadastrado. Ex.: cartão Pluxee de alimentação 300 por mês (só o apelido, nunca o número).';
  }
  // ---------- apagar com confirmação ----------
  const CONFIRMA_MS = 2 * 60000, DESFAZ_MS = 10 * 60000;
  const AREA = { gasto: "tx", lancamento: "tx", entrada: "tx", conta: "contas", compromisso: "ev", evento: "ev", agenda: "ev", tarefa: "tasks", habito: "hab", rotina: "hab", treino: "hab", refeicao: "meals", dieta: "meals", nota: "notes", memoria: "mem", lembrete: "lembretes", projeto: "projetos", peso: "peso", empresa: "emps", cartao: "cartoes", cartoes: "cartoes" };
  const nomeItem = (k, x) => String(k === "tx" ? x.desc || x.cat : k === "peso" ? x.kg + " kg" : x.t || x.n || x.desc || x.x || "").trim();
  function descItem(k, x) {
    const n = nomeItem(k, x);
    if (k === "tx") return `"${n}" de ${brl(+x.val)} (${String(x.d).split("-").reverse().join("/")})`;
    if (k === "contas") return `a conta "${n}" (${brl(+x.val)})`;
    if (k === "cartoes") return `o cartão "${n}"${x.lim ? ` (${brl(+x.lim)} por mês)` : ""}`;
    if (k === "ev") return `"${n}" (${String(x.d).split("-").reverse().join("/")} às ${x.h})`;
    if (k === "peso") return `o peso de ${n} em ${String(x.d).split("-").reverse().join("/")}`;
    return `"${n}"`;
  }
  function tombar(k, id, apagou) {
    const campo = k === "lembretes" ? "lemApag" : k === "projetos" ? "projApagados" : null; if (!campo) return;
    const l = S[campo] || []; S[campo] = apagou ? [...l, id].slice(-100) : l.filter((x) => x !== id);
  }
  function pedirApagar(k, it) {
    S.pendApagar = { k, id: it.id, ts: Date.now() };
    return `Deseja mesmo apagar ${descItem(k, it)}? Responda *sim* em até 2 minutos para apagar, ou *não* para manter.`;
  }
  function pedirApagarTexto(area, texto, data) {
    const k = AREA[norm(area).replace(/[^a-z]/g, "")] || "tx", L = S[k] || [];
    const cand = [...L].reverse().filter((x) => (!texto || parecido(norm(nomeItem(k, x)), norm(texto))) && (!data || x.d === data));
    if (!cand.length && texto) { // não achou na área pedida: procura nas outras antes de desistir
      for (const k2 of [...new Set(Object.values(AREA))]) {
        if (k2 === k) continue;
        const x = [...(S[k2] || [])].reverse().find((y) => parecido(norm(nomeItem(k2, y)), norm(texto)) && (!data || y.d === data));
        if (x) return pedirApagar(k2, x);
      }
    }
    if (!cand.length) {
      const ult = [...L].reverse().slice(0, 3).map((x) => nomeItem(k, x)).filter(Boolean);
      return `Não achei ${texto ? `"${texto}"` : "isso"} no Torvy, então nada foi apagado.` + (ult.length ? ` Os últimos que tenho aqui são: ${ult.join(", ")}.` : "");
    }
    return pedirApagar(k, cand[0]);
  }
  // Editar: muda só os campos informados
  function editar(a) {
    const k = AREA[norm(a.campo || "").replace(/[^a-z]/g, "")]; if (!k) return null;
    const x = [...(S[k] || [])].reverse().find((y) => parecido(norm(nomeItem(k, y)), norm(a.texto || ""))); if (!x) return `Não achei "${a.texto}" para alterar.`;
    const ant = descItem(k, x);
    if (a.valor > 0) { if (k === "peso") x.kg = +a.valor; else if (k === "cartoes") x.lim = +a.valor; else x.val = +a.valor; }
    if (a.data && /^\d{4}-\d{2}-\d{2}$/.test(a.data)) x.d = a.data;
    if (a.hora && /^\d{2}:\d{2}$/.test(a.hora)) x.h = a.hora;
    if (a.dia >= 1 && a.dia <= 31 && (k === "contas" || k === "cartoes")) x.dia = Math.round(a.dia);
    if (a.categoria && k === "tx") x.cat = a.categoria;
    if (a.kcal > 0 && k === "meals") x.kcal = +a.kcal;
    if (a.titulo) { const t = cap(String(a.titulo).slice(0, 80)); if (k === "tx") x.desc = t; else if ("n" in x) x.n = t; else x.t = t; }
    return `Alterado: ${ant} agora é ${descItem(k, x)}.`;
  }
  const parecido = (a, b) => { a = String(a || "").toLowerCase().trim(); b = String(b || "").toLowerCase().trim(); return !!a && !!b && (a === b || a.includes(b) || b.includes(a)); };
  const empPorNome = (n) => EMPS().find((e) => parecido(e.n, n)) || (n ? achaEmp(n) : null);
  const CATS_OK = [...CATN];
  const catOk = (c, desc) => CATS_OK.find((x) => x.toLowerCase() === String(c || "").toLowerCase()) || guessCat(desc || "");
  const listar = (titulo, itens, vazio) => (itens.length ? titulo + "\n" + itens.map((x) => "• " + x).join("\n") : vazio);

  function consultar(o) {
    o = String(o || "").toLowerCase(); const h = hoje();
    if (/peso|evolu|progresso|feedback|relat[óo]rio|desempenho/.test(o)) return evolucao();
    if (/lembrete/.test(o)) { const g = new Map(); for (const x of [...S.lembretes].sort((a, b) => a.h.localeCompare(b.h))) { const k = [x.t, descDias(x), x.on === false].join("|"); if (!g.has(k)) g.set(k, []); g.get(k).push(x); }
      return listar("Seus lembretes:", [...g.values()].map((l) => `${l.map((x) => x.h).join(", ")} ${l[0].t} (${descDias(l[0])})${l[0].on === false ? " · desligado" : ""}`), 'Nenhum lembrete. Ex.: "me lembra de beber água às 10h todo dia".'); }
    if (/perfil/.test(o)) return perfilTexto() ? "Seu perfil:\n" + perfilTexto().split("; ").map((x) => "• " + x).join("\n") + "\n\nPara mudar, é só me contar. Para apagar, use Ajustes > Seu perfil no app." : "Ainda não sei nada do seu perfil. Me conte o que você faz e o que quer organizar.";
    if (/agenda|compromisso/.test(o)) return listar("Próximos compromissos:", proxEv(10).map((x) => `${quando(x.d)} ${x.h}: ${x.t}`), "Nada agendado.");
    if (/tarefa/.test(o)) return listar("Tarefas pendentes:", S.tasks.filter((x) => !x.ok).map((x) => x.t), "Nenhuma tarefa pendente. 🎉");
    if (/h[áa]bito|rotina/.test(o)) return listar("Rotina de hoje:", S.hab.map((x) => (x.done?.[h] ? "✅ " : "⬜ ") + x.n), "Nenhum hábito criado. Ex.: criar hábito beber 2 litros de água") + (S.tasks.filter((x) => !x.ok).length ? `\n\n${S.tasks.filter((x) => !x.ok).length} tarefa(s) pendente(s). Escreva *tarefas* para ver.` : "");
    if (/dieta|caloria|kcal|refei/.test(o)) { if (!saudeOk()) return DIETA_OFF; const { ms, k, p } = kcalHoje(); return listar(`Dieta de hoje: ${k} de ${S.metaKcal} kcal${p ? `, ${p} g de proteína` : ""}`, [...ms].sort((x, y) => ORDEM_REF.indexOf(x.ref) - ORDEM_REF.indexOf(y.ref)).map((m) => `${m.ref}: ${m.desc} (${m.kcal} kcal)`), `Nada registrado hoje. Meta: ${S.metaKcal} kcal.`); }
    if (/empresa|neg[óo]cio/.test(o)) return interpretar("empresas");
    if (/conta/.test(o)) return interpretar("contas");
    if (/mem[óo]ria/.test(o)) return interpretar("memória");
    if (/projeto/.test(o)) {
      const nome = o.replace(/projetos?/g, "").trim(), pj = nome ? S.projetos.find((x) => parecido(x.n, nome)) : null;
      if (pj) { const et = Array.isArray(pj.etapas) ? pj.etapas : [], feitas = et.filter((x) => x.ok).length, prox = et.find((x) => !x.ok);
        return `Projeto ${pj.n} (${pj.st}${et.length ? `, ${feitas} de ${et.length} etapas` : ""}${pj.prazo ? ", prazo " + pj.prazo.split("-").reverse().join("/") : ""})\n` +
          (prox ? `Próximo passo: ${prox.t}\n` : "") + (et.length ? et.slice(-15).map((x) => `${x.ok ? "✅" : "⬜"} ${x.t}`).join("\n") + "\n" : "") +
          (pj.notas.length ? "Anotações:\n" + pj.notas.slice(-8).map((x) => `• ${x.d.slice(8, 10)}/${x.d.slice(5, 7)}: ${x.x}`).join("\n") : "Sem anotações ainda."); }
      return listar("Seus projetos:", S.projetos.map((x) => `${x.n} (${x.st}${x.notas.length ? ", " + x.notas.length + " anotação(ões)" : ""})`), "Nenhum projeto ainda. Ex.: novo projeto app de receitas");
    }
    if (/nota/.test(o)) return listar("Suas notas:", S.notes.slice(-10).map((x) => x.t), "Nenhuma nota ainda.");
    if (/cart[aãõo]/.test(o)) return verCartoes(o.replace(/^.*?cart(?:[aã]o|ao|[õo]es|oes)\s*/, ""));
    if (/gasto|financ|extrato/.test(o)) { const m = mesTx().slice(-10).reverse(); return listar("Últimos lançamentos do mês:", m.map((x) => `${x.tipo === "entrada" ? "+" : "−"} ${brl(x.val)} ${x.desc}`), "Nenhum lançamento no mês.") + "\n\n" + resumo().split("\n").slice(1, 3).join("\n"); }
    return resumo();
  }

  // Aplica as ações e devolve uma linha de confirmação para cada uma
  function aplicar(acoes) { return aplicarPorDep(acoes).map((x) => x.txt); }
  // Cada ação vai para o departamento dono dela; a resposta sai separada por responsável
  function aplicarPorDep(acoes) {
    const out = [];
    for (const a of (Array.isArray(acoes) ? acoes : []).slice(0, 15)) {
      const dep = depDaAcao(a);
      try { const r = aplicarUma(a); if (r) out.push({ dep, txt: r }); } catch (e) { out.push({ dep, txt: "Não consegui fazer uma das partes. Pode repetir só ela?" }); }
    }
    return out;
  }
  function aplicarUma(a) {
    const t = String(a.texto || "").trim(), v = +a.valor || 0, d = dataOk(a.data);
    switch (a.tipo) {
      case "gasto": case "receita": {
        const emp = a.empresa ? empPorNome(a.empresa) : null;
        if (a.empresa && !emp) return `Não achei a empresa "${a.empresa}". Crie primeiro: criar empresa ${a.empresa}`;
        if (!emp) return a.tipo === "gasto"
          ? novoGasto({ valor: v, valorParcela: +a.valor_parcela || 0, parcelas: a.parcelas, parcelaAtual: a.parcela_atual, texto: t, categoria: catOk(a.categoria, t), cartao: a.cartao, bandeira: a.bandeira, data: a.data, forcar: !!a.outro })
          : novaEntrada({ valor: v, texto: t, data: a.data, forcar: !!a.outro });
        if (!(v > 0)) return `Faltou o valor${t ? ` de "${t}"` : ""}.`;
        const entrada = a.tipo === "receita";
        S.tx.push({ id: uid(), d, desc: cap(t) || (entrada ? "Entrada" : "Gasto"), cat: entrada ? "Vendas" : "Despesas", val: v, tipo: entrada ? "entrada" : "saida", emp: emp.id, ts: marca() });
        const x = empTot(emp.id); return `${entrada ? "Entrada" : "Despesa"} anotada em ${emp.n}: ${entrada ? "+" : "−"} ${brl(v)}. Lucro no mês: ${brl(x.l)}.`;
      }
      case "a_receber": return novoReceber(a);
      case "criar_empresa": {
        if (!t) return null; if (empPorNome(t)) return `A empresa ${empPorNome(t).n} já existe.`;
        EMPS().push({ id: uid(), n: cap(t), meta: v > 0 ? v : 0 }); return `Empresa criada: ${cap(t)}${v > 0 ? `, meta de ${brl(v)} por mês` : ""}.`;
      }
      case "meta_empresa": { const e = empPorNome(a.empresa || t); if (!e || !(v > 0)) return null; e.meta = v; return `Meta de ${e.n}: ${brl(v)} por mês.`; }
      case "agendar": {
        if (!t) return null; const hh = horaOk(a.hora);
        const ev = { id: uid(), d, h: hh || "09:00", t: cap(t) }; S.ev.push(ev);
        return `Agendado: ${ev.t}, ${quando(ev.d).toLowerCase()} às ${ev.h}.${hh ? "" : " (Sem horário, coloquei 09:00.)"}`;
      }
      case "desmarcar": {
        const cand = S.ev.filter((e) => parecido(e.t, t) && (!a.data || e.d === a.data)).sort((x, y) => (x.d + x.h).localeCompare(y.d + y.h));
        if (!cand.length) return `Não achei "${t}" na agenda.`;
        return pedirApagar("ev", cand[0]);
      }
      case "tarefa": { if (!t) return null; const e = a.empresa ? empPorNome(a.empresa) : achaEmp(t); S.tasks.push({ id: uid(), t: cap(t), ok: false, emp: e?.id }); return `Tarefa criada: ${cap(t)}.`; }
      case "concluir_tarefa": { const x = S.tasks.find((k) => !k.ok && parecido(k.t, t)); if (!x) return `Não achei a tarefa "${t}".`; x.ok = true; return `Tarefa concluída: ${x.t}. ✅`; }
      case "refeicao": {
        if (!saudeOk()) return DIETA_OFF;
        const k = Math.round(+a.kcal || 0); if (!(k > 0)) return t ? `Faltou a estimativa de calorias de "${cap(t)}". Mande de novo com as kcal, ex.: comi ${t.toLowerCase()} 500 kcal.` : null;
        const ref = ["Café da manhã", "Almoço", "Jantar", "Lanche"].find((r) => r.toLowerCase() === String(a.refeicao || "").toLowerCase()) || refPelaHora();
        S.meals.push({ id: uid(), d, ref, desc: cap(t) || ref, kcal: k, prot: Math.round(+a.proteina || 0) });
        return `Registrado no ${ref.toLowerCase()}: ${cap(t) || ref}, ${k} kcal. Hoje: ${kcalHoje().k} de ${S.metaKcal} kcal.`;
      }
      case "criar_habito": { if (!t) return null; if (S.hab.some((x) => parecido(x.n, t))) return `O hábito "${t}" já existe.`; S.hab.push({ id: uid(), n: cap(t), done: {} }); return `Hábito criado na rotina: ${cap(t)}.`; }
      case "habito_feito": {
        let x = S.hab.find((k) => parecido(k.n, t)); let novo = false;
        if (!x) { if (!t) return null; x = { id: uid(), n: cap(t), done: {} }; S.hab.push(x); novo = true; }
        x.done = x.done || {}; x.done[d] = 1; return `${novo ? "Criei o hábito e marquei" : "Marquei"}: ${x.n} ✅`;
      }
      case "nota": {
        if (!t) return null; const tit = String(a.titulo || "").trim();
        const ja = tit && S.notes.find((x) => x.t.toLowerCase() === tit.toLowerCase().slice(0, 60));
        if (ja) { ja.b = t; ja.u = Date.now(); return `Nota "${ja.t}" atualizada em Notas.`; }
        S.notes.push({ id: uid(), t: (tit || cap(t)).slice(0, 60), b: t, u: Date.now() }); return tit ? `Nota "${tit.slice(0, 60)}" salva em Notas.` : "Nota salva em Notas.";
      }
      case "memoria": { if (!t) return null; MEM().push({ id: uid(), x: cap(t), ts: Date.now() }); return `Guardado na memória: "${cap(t)}".`; }
      case "conta_criar": {
        // data do vencimento (dívida avulsa, boleto único): dia e mês saem dela
        const dv = /^\d{4}-\d{2}-\d{2}$/.test(String(a.data || "")) ? String(a.data) : "";
        const dia = (dv ? +dv.slice(8, 10) : Math.round(+a.dia || 0)) || agora().getDate(); if (!t || dia < 1 || dia > 31) return null; if (!(v > 0)) return `Faltou o valor da conta "${cap(t)}". Ex.: conta ${t.toLowerCase()} 150 dia ${dia}.`;
        const pc = Math.round(+a.parcelas || 0), parc = pc >= 1 && pc <= 120 ? pc : 0;
        const hojeYmd = ymd(agora()), ini = dv ? dv.slice(0, 7) : dia < +hojeYmd.slice(8, 10) && parc === 1 ? maisMeses(hojeYmd.slice(0, 8) + "01", 1).slice(0, 7) : hojeYmd.slice(0, 7);
        const e = a.empresa ? empPorNome(a.empresa) : null; S.contas.push({ id: uid(), n: cap(t), val: v, dia, emp: e?.id, pagos: {}, ...(parc ? { parc, ini } : {}) });
        if (parc === 1) return `Conta a pagar anotada: ${cap(t)}, ${brl(v)}, vence ${String(dia).padStart(2, "0")}/${ini.slice(5, 7)}. É só desta vez (não repete). Quando pagar, me diga "paguei ${t.toLowerCase()}".`;
        return parc ? `Conta parcelada criada: ${cap(t)}, ${parc}x de ${brl(v)}, todo dia ${dia}. Some sozinha depois da última parcela.` : `Conta fixa criada: ${cap(t)}, ${brl(v)}, todo dia ${dia}.`;
      }
      case "conta_paga": { const c = achaConta(t); if (!c) return `Não achei a conta "${t}".`; if (contaSt(c).k === "ok") return `${c.n} já está paga este mês.`; pagar(c); return `${c.n} marcada como paga (${brl(+c.val)}).`; }
      case "meta_kcal": { if (!(v >= 800 && v <= 6000)) return null; S.metaKcal = Math.round(v); return `Meta da dieta: ${S.metaKcal} kcal por dia.`; }
      case "orcamento": { if (!(v > 0)) return null; if (/^(total|geral|teto|m[eê]s|tudo)$/i.test(norm(a.categoria || t))) { S.cfg.teto = v; return `Teto de gastos do mês: ${brl(v)}. Te aviso quando chegar perto.`; } const c = catOk(a.categoria, t); S.orc[c] = v; return `Orçamento de ${c}: ${brl(v)} por mês.`; }
      case "nome": { if (!t) return null; S.cfg.nome = cap(t).slice(0, 40); return `Prazer, ${S.cfg.nome}! Vou te chamar assim.`; }
      case "horario_avisos": { const i = horaOk(a.hora), f = horaOk(a.hora_fim); if (!i && !f) return null; if (i) S.cfg.ini = i; if (f) S.cfg.fim = f; return `Avisos das ${S.cfg.ini} às ${S.cfg.fim}.`; }
      case "criar_projeto": {
        if (!t) return null; let pj = S.projetos.find((x) => parecido(x.n, t));
        const nota = String(a.nota || "").trim();
        if (pj) { if (nota) pj.notas.push({ d: hoje(), x: cap(nota), ts: Date.now() }); pj.st = "ativo"; return `Projeto ${pj.n} já existe${nota ? "; anotei o andamento" : ""}.`; }
        pj = { id: uid(), n: cap(t), st: "ativo", ini: hoje(), notas: nota ? [{ d: hoje(), x: cap(nota), ts: Date.now() }] : [] }; S.projetos.push(pj);
        return `Projeto criado: ${pj.n}.${nota ? " Anotei o andamento." : ""}`;
      }
      case "projeto_nota": {
        const nome = a.projeto || ""; let pj = S.projetos.find((x) => parecido(x.n, nome));
        if (!pj) { if (!nome) return "De qual projeto? Ex.: no projeto X, terminei a tela de login"; pj = { id: uid(), n: cap(nome), st: "ativo", ini: hoje(), notas: [] }; S.projetos.push(pj); }
        if (!t) return null; pj.notas.push({ d: hoje(), x: cap(t), ts: Date.now() }); return `Anotado no projeto ${pj.n}: ${cap(t)}`;
      }
      case "projeto_etapa": case "projeto_etapa_ok": case "projeto_prazo": {
        const nome = a.projeto || ""; let pj = S.projetos.find((x) => parecido(x.n, nome));
        if (!pj) { if (!nome || a.tipo !== "projeto_etapa") return nome ? `Não achei o projeto "${nome}".` : "De qual projeto?"; pj = { id: uid(), n: cap(nome), st: "ativo", ini: hoje(), notas: [] }; S.projetos.push(pj); }
        pj.etapas = Array.isArray(pj.etapas) ? pj.etapas : [];
        if (a.tipo === "projeto_prazo") { if (!/^\d{4}-\d{2}-\d{2}$/.test(String(a.data || ""))) return null; pj.prazo = a.data; return `Prazo de ${pj.n}: ${a.data.split("-").reverse().join("/")}.`; }
        if (!t) return null;
        if (a.tipo === "projeto_etapa") { if (pj.etapas.some((e) => !e.ok && parecido(e.t, t))) return null; pj.etapas.push({ id: uid(), t: cap(t).slice(0, 200), ok: false, ts: Date.now() }); pj.etapas = pj.etapas.slice(-60); return `Etapa em ${pj.n}: ${cap(t)}`; }
        const e = pj.etapas.find((x) => !x.ok && parecido(x.t, t)); if (!e) return `Não achei a etapa "${t}" em ${pj.n}.`;
        e.ok = true; e.feito = Date.now(); const prox = pj.etapas.find((x) => !x.ok);
        return `Etapa concluída em ${pj.n}: ${e.t} ✅${prox ? ` Próxima: ${prox.t}.` : " Todas as etapas feitas."}`;
      }
      case "projeto_status": {
        const pj = S.projetos.find((x) => parecido(x.n, a.projeto || t)); if (!pj) return `Não achei o projeto "${a.projeto || t}".`;
        const st = /conclu|termin|finaliz/i.test(a.status || "") ? "concluído" : /paus|parad/i.test(a.status || "") ? "pausado" : "ativo";
        pj.st = st; return `Projeto ${pj.n}: ${st}.`;
      }
      case "peso": return registrarPeso(v, a.data);
      case "meta_peso": { if (!(v >= 25 && v <= 350)) return null; S.cfg.metaPeso = Math.round(v * 10) / 10; return `Meta de peso: ${kg(S.cfg.metaPeso)}.`; }
      case "consultar": return consultar(t);
      case "cartao_criar": return criarCartao({ texto: t || a.cartao, valor: v, dia: a.dia, bandeira: a.bandeira, categoria: norm(a.categoria).replace(/[^a-z]/g, "") });
      case "cartao_saldo": return saldoInformado(a.cartao || t, v);
      case "lembrete": return criarLembrete(a);
      case "apagar_lembrete": { const l = S.lembretes.find((x) => parecido(x.t, t)); return l ? pedirApagar("lembretes", l) : `Não achei lembrete de "${t}". Escreva *lembretes* para ver a lista.`; }
      case "apagar": return pedirApagarTexto(a.campo || "gasto", t, a.data);
      case "editar": return editar(a);
      case "perfil": {
        const c = String(a.campo || "").trim(); const P = S.perfil;
        if (c === "pular") { P.pulou = Date.now(); return null; }
        if (c === "nome") { if (!t) return null; S.cfg.nome = cap(t).slice(0, 40); return null; }
        if (c === "renda") { if (v > 0) { P.renda = Math.round(v * 100) / 100; delete P.semRenda; } else P.semRenda = true; return null; }
        if (c === "relatorio") { const h = String(t || "").match(/(\d{1,2})(?:[:h](\d{2}))?/); if (!h || +h[1] > 23) return null; const hh = String(+h[1]).padStart(2, "0") + ":" + String(+(h[2] || 0)).padStart(2, "0"), tipo = /seman/i.test(t) ? "semana" : /m[eê]s/i.test(t) ? "mes" : /hoje|(?<!to)do dia/i.test(t) ? "dia" : +h[1] < 12 ? "ontem" : "dia"; S.cfg.relZap = { h: hh, tipo, on: true }; return `📊 Relatório diário combinado: todo dia às ${hh}.`; }
        if (c === "diaPag") { const d = Math.round(v || +t); if (d >= 1 && d <= 31) P.diaPag = d; return null; }
        if (c === "metaSaude" && !saudeOk()) return null;
        if (!PERFIL_CAMPOS[c] || !t) return null;
        P[c] = String(t).slice(0, 200); P.ok = P.ok || Date.now(); return null;
      }
      default: return null;
    }
  }

  // Autorização da Dieta pelo WhatsApp (dado de saúde: só com o "sim" da pessoa)
  function autorizarDieta() { S.consent = S.consent || { v: 0, ts: 0 }; S.consent.saude = true; S.consent.saudeTs = Date.now(); return "Dieta ligada. ✅ Agora posso registrar suas refeições e calorias. Para desligar, escreva *desligar dieta* (ou use Ajustes no app)."; }
  function desligarDieta() { S.consent = S.consent || { v: 0, ts: 0 }; S.consent.saude = false; S.consent.saudeTs = Date.now(); return "Dieta desligada. Não vou mais registrar refeições."; }

  return { interpretar, resumo, contexto, aplicar, aplicarPorDep, consultar, autorizarDieta, desligarDieta, evolucao };
}

// ---------- equipe do Torvy: cada departamento tem um responsável e cuida só dos próprios dados ----------
// Quem grava o quê está em whatsapp/EQUIPE.md. Toda gravação passa por aplicar() aqui, no servidor, com a versão
// do banco conferida (gravar() em index.js): WhatsApp e app usam o mesmo caminho, então não há dois jeitos de anotar.
export const EQUIPE = {
  fin: { n: "Torvy", area: "Finanças", papel: "seu assessor financeiro pessoal" },
  rot: { n: "Rafael", area: "Treino", papel: "seu personal de treino" },
  die: { n: "Marina", area: "Dieta", papel: "sua nutricionista de bolso" },
  ag: { n: "Bruno", area: "Rotina e agenda", papel: "seu organizador de rotina" },
};
const DEP_ACAO = { gasto: "fin", receita: "fin", a_receber: "fin", criar_empresa: "fin", meta_empresa: "fin", conta_criar: "fin", conta_paga: "fin", orcamento: "fin", cartao_criar: "fin", cartao_saldo: "fin",
  peso: "rot", meta_peso: "rot",
  refeicao: "die", meta_kcal: "die",
  criar_habito: "ag", habito_feito: "ag", agendar: "ag", desmarcar: "ag", tarefa: "ag", concluir_tarefa: "ag", criar_projeto: "ag", projeto_nota: "ag", projeto_status: "ag", projeto_etapa: "ag", projeto_etapa_ok: "ag", projeto_prazo: "ag", lembrete: "ag", apagar_lembrete: "ag" };
const DEP_AREA = { cartao: "fin", gasto: "fin", lancamento: "fin", entrada: "fin", conta: "fin", contas: "fin", treino: "rot", peso: "rot", refeicao: "die", dieta: "die", habito: "ag", rotina: "ag", compromisso: "ag", agenda: "ag", tarefa: "ag", projeto: "ag", lembrete: "ag" };
const TREINO = /trein|academia|muscula|corrid|corri\b|pedal|nata[cç]|crossfit|perna|bra[cç]o|cardio|exerc[ií]c|caminhad|alongament/i;
// Departamento de uma ação (null = assunto geral, responde o Torvy como equipe)
export function depDaAcao(a) {
  if (!a || typeof a !== "object") return null;
  if (a.tipo === "nota") return /dieta|card[aá]pio|refei/i.test(a.titulo || "") ? "die" : /treino/i.test(a.titulo || "") ? "rot" : /rotina|plano|projeto/i.test(a.titulo || "") ? "ag" : null;
  if ((a.tipo === "criar_habito" || a.tipo === "habito_feito") && TREINO.test(String(a.texto || ""))) return "rot";
  if (a.tipo === "lembrete" && /refei|almo|jantar|[aá]gua|suplement|creatina|whey/i.test(String(a.categoria || "") + " " + String(a.texto || ""))) return "die";
  if (a.tipo === "consultar") { const o = String(a.texto || "").toLowerCase(); return /cart|conta|gasto|financ|extrato|empresa|receb/.test(o) ? "fin" : /dieta|caloria|refei/.test(o) ? "die" : /peso|evolu|treino/.test(o) ? "rot" : /agenda|tarefa|rotina|h[aá]bito|projeto|lembrete|nota/.test(o) ? "ag" : null; }
  return DEP_ACAO[a.tipo] || DEP_AREA[String(a.categoria || a.campo || "").toLowerCase()] || null;
}
const DEP_TEXTO = [
  ["fin", /\b(gast|pagu?ei|paguei|comprei|recebi|sal[aá]rio|dinheiro|saldo|(?<!(?:me|te|nos) )contas?\b|boleto|pix|cart[aã]o|or[cç]amento|empresa|faturei|vendi|investi|reais|r\$|extrato|fatura|parcela|banco|nubank|ita[uú]|bradesco|santander|inter\b|c6|picpay|mercado ?pago|ofx|receber)/i],
  ["rot", /\b(treino|treinar|treinei|academia|muscula[cç]|corrida|correr|peso|pesei|exerc[ií]cio|perna|bra[cç]o|cardio|personal)/i],
  ["die", /\b(dieta|caloria|kcal|prote[ií]na|refei[cç]|comi\b|almocei|jantei|lanchei|caf[eé] da manh[ãa]|carboidrato|card[aá]pio|nutri)/i],
  ["ag", /\b(agenda|reuni[aã]o|compromisso|marcar|desmarc|amanh[aã] [àa]s|tarefa|projeto|prazo|lembr|h[aá]bito|rotina)/i],
];
// Quem responde: pela maioria das ações; sem ações, pelo assunto do texto. null = o Torvy responde como equipe.
export function departamento(texto, acoes = []) {
  const n = {};
  for (const a of acoes || []) { const d = depDaAcao(a); if (d) n[d] = (n[d] || 0) + 1; }
  const top = Object.entries(n).sort((a, b) => b[1] - a[1]);
  if (top.length && (top.length === 1 || top[0][1] > top[1][1])) return top[0][0];
  if (top.length > 1) return null; // vários assuntos na mesma mensagem: responde o Torvy
  for (const [d, re] of DEP_TEXTO) if (re.test(String(texto || ""))) return d;
  return null;
}
export const assinatura = (d) => (d && EQUIPE[d] ? `*${EQUIPE[d].n} (IA) · ${EQUIPE[d].area}*\n` : "");
