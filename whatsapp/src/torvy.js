// Regras do Torvy: as mesmas do app (app/index.html), para o servidor e o app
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
// iguais às do index.html (o teste t_cat.mjs confere)
const CATS = {'Alimentação':/almo[cç]|janta|jantar|mercado|supermerc|atacad|assa[ií]|carrefour|ifood|rappi|delivery|lanche|restaurante|padaria|caf[eé]|pizza|comida|feira|a[cç]ougue|hortifruti|sacol[aã]o|burger|mc ?donald|bk\b|subway|sushi|churras|marmita|refei[cç]|p[aã]o\b|bebida|cerveja|pluxee|sodexo|alelo|vr\b|ticket/i,'Transporte':/uber|\b99\b|99pop|taxi|t[aá]xi|gasolina|combust|etanol|posto|shell|ipiranga|petrobras|[oô]nibus|metr[oô]|estacion|ped[aá]gio|sem parar|carro|moto|mec[aâ]nic|oficina|ipva|seguro auto|autos\b|autope[cç]/i,'Moradia':/aluguel|luz|[aá]gua\b|internet|condom|energia|g[aá]s\b|iptu|enel|cemig|sabesp|vivo fibra|claro net|reforma|m[oó]veis|enxova/i,'Saúde':/farm[aá]cia|drogaria|drogasil|raia|pague menos|rem[eé]dio|academia|smart ?fit|m[eé]dico|dentista|consulta|exame|plano de sa[uú]de|unimed|hospital|psic[oó]log/i,'Beleza':/sal[aã]o|cabel|barbear|manicure|unha|est[eé]tic|perfum|maquiag|botic[aá]rio|\bnatura\b|sephora/i,'Compras':/amazon|shopee|shein|mercado livre|magalu|magazine|americanas|aliexpress|roupa|t[eê]nis|sapato|loja|presente|eletr[oô]n/i,'Assinaturas':/netflix|spotify|prime video|amazon prime|disney|hbo|max\b|youtube premium|deezer|icloud|google one|globoplay|assinatura|chatgpt|claude/i,'Lazer':/cinema|\bbar\b|show|viagem|hotel|airbnb|passagem|jogo|festa|ingresso|parque|balada/i,'Educação':/curso|livro|escola|faculdade|mensalidade|udemy|alura|apostila/i};
const CATN = [...Object.keys(CATS), "Outros"];
// "Mercado Livre" e "Mercado Pago" não são supermercado
export const guessCat = (t) => { const x = String(t || "").replace(/mercado ?pago/ig, " "); return /mercado ?livre|netshoes/i.test(x) ? "Compras" : CATN.find((c) => CATS[c] && CATS[c].test(x)) || "Outros"; };
const num = (s) => { s = String(s).replace(/r\$\s*/i, "").trim(); if (/,\d{1,2}$/.test(s) || /^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "").replace(",", "."); else s = s.replace(/,/g, ""); return parseFloat(s); };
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
  "Oi! Sou o Torvy. 👋 Pode escrever ou mandar áudio do seu jeito. Exemplos:",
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
].join("\n");

const ORDEM_REF = ["Café da manhã", "Almoço", "Lanche", "Jantar"];
const refPelaHora = () => { const h = agora().getHours(); return h < 10 ? "Café da manhã" : h >= 11 && h < 15 ? "Almoço" : h >= 18 && h < 23 ? "Jantar" : "Lanche"; };
const DIETA_OFF = "A Dieta está desligada porque peso e refeições são dados de saúde. Para eu registrar, responda *autorizo a dieta* (ou autorize no app em Ajustes > Privacidade e seus dados).";

// Conta parcelada: parc = nº de parcelas, ini = mês da 1ª (AAAA-MM). Vale do mês ini até o da última.
const mesIdx = (x) => { const [a, b] = String(x).split("-"); return +a * 12 + (+b - 1); };
export const parcelaNum = (c, mk) => mesIdx(mk) - mesIdx(c.ini || mk) + 1;
// Conta fixa com ini (começa num mês à frente) só vale a partir desse mês.
export const parcelaOk = (c, mk) => parcelaNum(c, mk) >= 1 && (!c.parc || parcelaNum(c, mk) <= c.parc);
// Vencimentos (mesmas regras do index.html). cri = dia do cadastro; duv = mês (AAAA-MM) em que o app ainda precisa confirmar a data; parc 1 = só uma vez.
export const diaIso = (dia, mk) => { const [a, m] = mk.split("-").map(Number); return mk + "-" + pad(Math.min(Math.max(+dia || 1, 1), new Date(a, m, 0).getDate())); };
export const maisDias = (d, n) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const diasEntre = (a, b) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5);
export const dma = (d) => d.slice(8, 10) + "/" + d.slice(5, 7) + "/" + d.slice(2, 4);
const emDias = (v, n) => (n === 0 ? v + " hoje" : n === 1 ? v + " amanhã" : `Em dia, ${v.toLowerCase()} em ${n} dias`);
// Mês anterior que ficou sem pagar (conta de uma vez: até pagar; as outras: só o mês passado). Sem cri não dá para saber: não cobra.
export function contaAtr(c, h = hoje()) {
  if (!c.cri) return ""; const mk = h.slice(0, 7), pk = +c.parc === 1 && c.ini && c.ini < mk ? c.ini : mkMais(mk, -1), n = mesIdx(pk) - mesIdx(c.ini || pk);
  return n >= 0 && (!c.parc || n < c.parc) && !c.pagos?.[pk] && (+c.parc === 1 || diaIso(c.dia, pk) >= c.cri) ? pk : "";
}
const mesDaConta = (c, h) => contaAtr(c, h) || (c.ini && c.ini > h.slice(0, 7) ? c.ini : h.slice(0, 7)); // qual vencimento um "paguei" quita
export function contaSit(c, h = hoje()) {
  const mk = h.slice(0, 7), at = contaAtr(c, h), late = (n) => ({ k: "late", txt: `Atrasada ${-n} dia${n < -1 ? "s" : ""}`, dif: n });
  if (at) return late(diasEntre(h, diaIso(c.dia, at)));
  if (c.ini && c.ini > mk) { if (c.pagos?.[c.ini]) return { k: "ok", txt: "Paga", dif: 99 }; const d = diaIso(c.dia, c.ini), n = diasEntre(h, d); return { k: "fut", txt: n <= 7 ? emDias("Vence", n) : "Em dia, vence em " + dma(d), dif: 98 }; }
  if (c.pagos?.[mk]) return { k: "ok", txt: "Paga", dif: 99 };
  const dif = diasEntre(h, diaIso(c.dia, mk));
  if (c.duv === mk || (!c.cri && dif < 0)) return { k: "conf", txt: "Falta confirmar a data", dif: 98 };
  return dif < 0 ? late(dif) : dif === 0 ? { k: "late", txt: "Vence hoje", dif } : { k: "", txt: emDias("Vence", dif), dif };
}
// A receber: { fixo, ini } todo mês ou { mes } uma vez. Entrada lançada à mão com nome e valor parecidos conta como recebida.
export function recFeito(S, r, mk) {
  if (r.recebidos?.[mk] || (!r.fixo && Object.keys(r.recebidos || {}).length)) return true;
  const w = norm(r.n).split(" ").filter((x) => x.length > 2);
  return (S.tx || []).some((x) => x.tipo === "entrada" && !x.rec && !x.emp && String(x.d).startsWith(mk) && Math.abs(x.val - r.val) <= r.val * 0.15 && w.some((p) => norm(x.desc).includes(p)));
}
export function recSit(S, r, h = hoje()) {
  const mk = h.slice(0, 7), prox = r.fixo ? r.ini : r.mes;
  if (prox && prox > mk) { const d = diaIso(r.dia, prox), n = diasEntre(h, d); return { k: "fut", txt: n <= 7 ? emDias("Cai", n) : "Em dia, cai em " + dma(d), dif: 98 }; }
  if (recFeito(S, r, r.fixo ? mk : r.mes || mk)) return { k: "ok", txt: "Recebido", dif: 99 };
  const dif = diasEntre(h, diaIso(r.dia, r.fixo ? mk : r.mes || mk));
  if (r.duv === mk || (!r.cri && dif < 0)) return { k: "conf", txt: "Falta confirmar a data", dif: 98 };
  return dif < 0 ? { k: "late", txt: `Atrasado ${-dif} dia${dif < -1 ? "s" : ""}`, dif } : { k: dif ? "" : "late", txt: emDias("Cai", dif), dif };
}
// Acha pelo nome: igual > contém > todas as palavras, sem depender de acento ou ordem. Metade das palavras não basta ("reunião com João" não é "Reunião com Pedro").
const VAZIAS = /^(a|o|as|os|um|uma|de|da|do|das|dos|em|no|na|nos|nas|com|para|pra|pro|por|ao|e|meu|minha|meus|minhas|que|conta|lembrete|compromisso|tarefa|meta|habito|projeto)$/;
const pals = (t) => { const w = norm(t).replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(Boolean), f = w.filter((x) => !VAZIAS.test(x)); return f.length ? f : w; };
const mesmaPal = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));
export function notaNome(nome, t) {
  const a = pals(nome), b = pals(t); if (!a.length || !b.length) return 0;
  const A = a.join(" "), B = b.join(" "); if (A === B) return 100;
  if ((" " + A + " ").includes(" " + B + " ") || (" " + B + " ").includes(" " + A + " ")) return 80;
  if (b.every((x) => a.some((y) => mesmaPal(x, y)))) return 60;
  return a.every((x) => b.some((y) => mesmaPal(x, y))) ? 50 : 0;
}
const pontua = (L, nome, t) => (L || []).map((it, i) => ({ it, i, p: notaNome(nome(it), t) })).filter((x) => x.p).sort((x, y) => y.p - x.p || y.i - x.i);
const acha = (L, nome, t) => pontua(L, nome, t)[0]?.it;
const AREAS_META = ["pessoal", "dinheiro", "saude", "estudo", "trabalho"];
const areaMeta = (t) => { const x = norm(t); return /\b(guardar|juntar|economizar|divida|dinheiro|reais|poupar|investir|quitar|reserva|comprar)\b|r\$/.test(x) ? "dinheiro" : /\b(peso|emagrecer|kg|quilos?|treinar|treino|correr|saude|dormir|academia)\b/.test(x) ? "saude" : /\b(estudar|curso|ler|livros?|prova|faculdade|ingles|concurso)\b/.test(x) ? "estudo" : /\b(trabalho|emprego|empresa|clientes?|vender|vendas|promocao)\b/.test(x) ? "trabalho" : "pessoal"; };
export const antesTxt = (n) => (n % 1440 === 0 ? `${n / 1440} dia${n > 1440 ? "s" : ""}` : n % 60 === 0 ? `${n / 60} hora${n > 60 ? "s" : ""}` : `${n} minuto${n > 1 ? "s" : ""}`);
const repTxt = (c) => (+c.parc === 1 ? "uma vez" : c.parc ? `${c.parc}x` : "todo mês");
// Fatura do cartão, mês a mês (mesmas regras do index.html). Compra no crédito cai na fatura do mês seguinte, ou na de x.fat quando
// veio de uma fatura importada. S.parcelas [{pk,cartao,n,val,p,t,fat}]: a parcela p de t está na fatura "fat"; as outras caem nas seguintes. rep = todo mês.
export const mkMais = (mk, n) => { const i = mesIdx(mk) + n; return Math.floor(i / 12) + "-" + String(i % 12 + 1).padStart(2, "0"); };
export function faturasMes(S, mk) {
  const cartoes = Array.isArray(S.cartoes) ? S.cartoes : [], G = {};
  const g = (id) => { const c = cartoes.find((x) => x.id === id), k = c ? c.id : ""; return G[k] || (G[k] = { id: k, n: c ? c.n : "cartão", dia: +c?.venc || 0, val: 0, itens: 0, ult: [] }); };
  const credito = (x) => x.tipo === "saida" && (x.pag === "credito" || (!!x.cartao && cartoes.find((c) => c.id === x.cartao)?.tipo === "credito"));
  for (const x of Array.isArray(S.tx) ? S.tx : []) if (x && !x.emp && x.d && credito(x) && (x.fat || mkMais(String(x.d).slice(0, 7), 1)) === mk) { const f = g(x.cartao); f.val += +x.val || 0; f.itens++; if (x.pt && x.pt[0] === x.pt[1]) f.ult.push(x.desc); }
  for (const q of Array.isArray(S.parcelas) ? S.parcelas : []) { const i = mesIdx(mk) - mesIdx(q.fat); if (i >= 1 && (q.rep || i <= q.t - q.p)) { const f = g(q.cartao); f.val += +q.val || 0; f.itens++; if (!q.rep && q.p + i === q.t) f.ult.push(q.n); } }
  return Object.values(G).map((f) => ({ ...f, val: Math.round(f.val * 100) / 100 })).filter((f) => f.val > 0);
}

// Gastos por categoria: o SISTEMA soma e a IA só lê. gastosCat = o que já saiu no mês (compra no cartão conta no dia da compra).
// pagarCat = o que vence no mês: contas mais fatura do cartão (mesmas regras de faturasMes). Conta de empresa fica à parte.
const FATURA_CAT = "Fatura do cartão sem detalhe", SEM_CAT = "Sem categoria";
const catConta = (c) => { if (c.emp) return "Empresas"; const k = c.cat || guessCat(c.n); return k !== "Outros" ? k : /\bfatura\b/i.test(c.n) ? FATURA_CAT : SEM_CAT; };
const somaCat = (l) => { const o = {}; for (const [k, v] of l) { const n = !k || k === "Outros" ? SEM_CAT : k; o[n] = Math.round(((o[n] || 0) + (+v || 0)) * 100) / 100; } return Object.entries(o).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]); };
export const gastosCat = (S, mk) => somaCat((S.tx || []).filter((x) => x && !x.emp && x.tipo === "saida" && String(x.d).startsWith(mk)).map((x) => [x.cat, x.val]));
export function pagarCat(S, mk, soAberto = false) {
  const cartoes = Array.isArray(S.cartoes) ? S.cartoes : [], l = [];
  for (const c of S.contas || []) if (parcelaOk(c, mk) && !(soAberto && c.pagos?.[mk])) l.push([catConta(c), c.val]);
  for (const x of S.tx || []) if (x && !x.emp && x.d && x.tipo === "saida" && (x.pag === "credito" || (!!x.cartao && cartoes.find((c) => c.id === x.cartao)?.tipo === "credito")) && (x.fat || mkMais(String(x.d).slice(0, 7), 1)) === mk) l.push([x.cat, x.val]);
  for (const q of Array.isArray(S.parcelas) ? S.parcelas : []) { const i = mesIdx(mk) - mesIdx(q.fat); if (i >= 1 && (q.rep || i <= q.t - q.p)) l.push([q.cat || guessCat(q.n), q.val]); }
  return somaCat(l);
}
// de onde veio cada categoria: só o nome da loja ou da maquininha, igual ao organizar.js
const origemN = (n) => String(n || "").replace(/\s*(,|·|\().*$/, "").trim() || String(n || "");
function origemTxt(S, mk, pagar) {
  const G = {}, p = (k, n, v) => { const c = !k || k === "Outros" ? SEM_CAT : k, o = origemN(n); (G[c] = G[c] || {})[o] = (G[c][o] || 0) + (+v || 0); };
  if (pagar) for (const c of S.contas || []) { if (parcelaOk(c, mk)) p(catConta(c), c.n, c.val); }
  else for (const x of S.tx || []) if (x && !x.emp && x.tipo === "saida" && String(x.d).startsWith(mk)) p(x.cat, x.desc, x.val);
  return Object.entries(G).map(([c, o]) => c + ": " + Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([n, v]) => n + " " + brl(Math.round(v * 100) / 100)).join(", ")).join("; ");
}
const catTxt = (l) => l.map(([k, v]) => k + " " + brl(v)).join(", ") + " (total " + brl(Math.round(l.reduce((a, x) => a + x[1], 0) * 100) / 100) + ")";
// 12 meses à frente; meses seguidos com os mesmos valores viram um trecho só
function pagarCatTxt(S, mk0) {
  const G = [];
  for (let i = 1; i <= 12; i++) { const mk = mkMais(mk0, i), l = pagarCat(S, mk), t = l.length ? catTxt(l) : "nada", u = G.at(-1); if (u && u.t === t) u.ate = mk; else G.push({ de: mk, ate: mk, t }); }
  return G.map((g) => (g.de === g.ate ? g.de : g.de + " até " + g.ate + ", em cada mês") + ": " + g.t).join("; ");
}

export function estadoVazio() {
  return { v: 1, exemplo: false, metaKcal: 2200, orc: { "Alimentação": 900, "Transporte": 300, "Moradia": 1500, "Saúde": 250, "Lazer": 250, "Educação": 200, "Outros": 200 },
    cfg: { nome: "", ini: "18:00", fim: "22:00", fds: true, curto: true }, emps: [], contas: [], cartoes: [], mem: [], tx: [], ev: [], hab: [], tasks: [], meals: [], notes: [],
    chat: [{ w: "bot", x: AJUDA, ts: Date.now() }], u: 0 };
}

const MAX_ACOES = 300; // itens gravados por mensagem
// Tudo o que mexe no estado S fica aqui dentro.
export function torvy(S) {
  for (const k of ["emps", "contas", "cartoes", "mem", "tx", "ev", "hab", "tasks", "meals", "notes", "chat", "projetos", "peso", "lembretes", "parcelas"]) if (!Array.isArray(S[k])) S[k] = [];
  S.orc = S.orc || {}; S.cfg = S.cfg || {}; S.perfil = S.perfil && typeof S.perfil === "object" ? S.perfil : {};
  const EMPS = () => S.emps, CONTAS = () => S.contas.filter((c) => parcelaOk(c, hoje().slice(0, 7)) || contaAtr(c)), CONTAS_V = () => S.contas.filter((c) => (c.ini || "") > hoje().slice(0, 7) || CONTAS().includes(c)), MEM = () => S.mem;
  const RECEBER = () => (Array.isArray(S.receber) ? S.receber : (S.receber = [])), METAS = () => (Array.isArray(S.metas) ? S.metas : (S.metas = []));
  const saudeOk = () => !!S.consent?.saude;
  const achaEmp = (t) => { const l = t.toLowerCase(); return EMPS().find((e) => e.n.toLowerCase().split(/\s+/).filter((w) => w.length > 3 && !/^(de|da|do)$/.test(w)).some((w) => l.includes(w)) || l.includes(e.n.toLowerCase())); };
  const mesAll = () => { const t = agora(), k = t.getFullYear() + "-" + pad(t.getMonth() + 1); return S.tx.filter((x) => x.d.startsWith(k)); };
  const mesTx = () => mesAll().filter((x) => !x.emp);
  const empTot = (id) => { const m = mesAll().filter((x) => (id ? x.emp === id : x.emp)); const r = m.filter((x) => x.tipo === "entrada").reduce((a, x) => a + x.val, 0), d = m.filter((x) => x.tipo === "saida").reduce((a, x) => a + x.val, 0); return { r, d, l: r - d, m }; };
  const totais = () => { const m = mesTx(); const e = m.filter((x) => x.tipo === "entrada").reduce((a, x) => a + x.val, 0), s = m.filter((x) => x.tipo === "saida").reduce((a, x) => a + x.val, 0); return { e, s, b: e - s, m }; };
  const proxEv = (n) => { const h = hoje(); return S.ev.filter((e) => e.d >= h).sort((a, b) => (a.d + a.h).localeCompare(b.d + b.h)).slice(0, n); };
  const prazoTxt = (p) => { const n = diasEntre(hoje(), p); return n < 0 ? `prazo passou há ${-n} dia${n < -1 ? "s" : ""}` : n === 0 ? "prazo é hoje" : `até ${dma(p)}, faltam ${n} dia${n > 1 ? "s" : ""}`; };
  const quando = (ds) => { const h = hoje(), a = ymd(addD(agora(), 1)); if (ds === h) return "Hoje"; if (ds === a) return "Amanhã"; const d = parseD(ds); return DIAS[d.getDay()] + ", " + d.getDate() + " de " + MESES[d.getMonth()]; };
  const kcalHoje = () => { const h = hoje(); const ms = S.meals.filter((m) => m.d === h); return { ms, k: ms.reduce((a, m) => a + (+m.kcal || 0), 0), p: ms.reduce((a, m) => a + (+m.prot || 0), 0) }; };
  const contaSt = (c) => contaSit(c);
  const pagar = (c) => { const mk = mesDaConta(c, hoje()); delete c.duv; c.pagos = c.pagos || {}; if (c.pagos[mk]) { delete c.pagos[mk]; S.tx = S.tx.filter((x) => x.conta !== c.id + mk); return false; }
    c.pagos[mk] = 1; S.tx.push({ id: uid(), conta: c.id + mk, d: hoje(), desc: c.n, cat: c.emp ? "Despesas" : c.cat || guessCat(c.n), val: +c.val, tipo: "saida", emp: c.emp || undefined }); return true; };
  // de duas contas com o mesmo nome, a que está aberta e vence antes
  const achaConta = (t) => { const l = pontua(CONTAS_V(), (c) => c.n, t); return l.length ? l.filter((x) => x.p === l[0].p).map((x) => x.it).sort((a, b) => contaSt(a).dif - contaSt(b).dif)[0] : undefined; };
  const contasAbertas = () => CONTAS().filter((c) => !["ok", "fut"].includes(contaSt(c).k));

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
    { const r = pagResposta(s); if (r) return r; }
    if ((m = s.match(RE_FAT_VENCE))) return faturaVence(m[1] || m[3] || "", +(m[2] || m[4]));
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
    if (/^(contas|boletos|vencimentos)\b/i.test(s)) { const l = CONTAS_V().sort((a, b) => contaSt(a).dif - contaSt(b).dif), mk = hoje().slice(0, 7); return l.length ? "Suas contas:\n" + l.map((c) => `• ${c.n} ${brl(+c.val)}, dia ${c.dia}${c.parc > 1 || (c.parc && c.p0) ? ` (parcela ${Math.max(1, parcelaNum(c, contaAtr(c) || mk)) + (c.p0 || 0)} de ${c.parc + (c.p0 || 0)})` : ` (${repTxt(c)})`}: ${contaSt(c).txt.toLowerCase()}`).join("\n") : "Nenhuma conta cadastrada. Ex.: conta luz 180 dia 10"; }
    if ((m = s.match(/^(?:nova\s+)?conta\s+(.+?)\s+(?:r\$\s*)?([\d.,]+)\s*(?:reais)?\s+(todo\s+)?dia\s+(\d{1,2})(?:\s+em\s+(\d{1,3})\s*(?:x|vezes|parcelas))?\s*$/i))) { const pc = +m[5] || 0; if (pc > 120) return null; const e = achaEmp(m[1]); return criarConta({ texto: m[1], valor: num(m[2]), dia: +m[4], parcelas: pc, empresa: e?.n }); }
    if ((m = s.match(/^paguei\s+(?:a\s+|o\s+)?(?:conta\s+)?(?:de\s+|da\s+|do\s+)?([^\d].*)$/i))) { const c = achaConta(m[1]); if (c) { const st = contaSt(c); if (st.k === "ok") return `${c.n} já está paga.`; pagar(c); return `${c.n} marcada como paga (${brl(+c.val)}). ${contasAbertas().length} conta(s) em aberto no mês.`; } }
    if ((m = s.match(/^(gastei|paguei|comprei)\s+(r\$\s*)?([\d.,]+)\s*(reais)?\s*(?:em|no|na|de|com|pro|pra)?\s*(.*)$/i))) {
      const v = num(m[3]), pg = pagDe(m[5]); let desc = (pg ? tiraPag(m[5]) : (m[5] || "")).trim() || "Gasto"; if (!(v > 0)) return null;
      const ct = pg === "credito" && CREDITOS().length === 1 && !cartaoNoTexto(desc)?.c ? { c: CREDITOS()[0], resto: desc } : cartaoNoTexto(desc);
      if (ct?.ambiguo) return `Qual cartão: ${ct.ambiguo.map((c) => c.n).join(" ou ")}? Ex.: gastei ${m[3]} no cartão ${ct.ambiguo[0].n}`;
      if (ct?.c) return gastoCartao(ct.c, v, ct.resto);
      if (ct?.falta) return gastoSemCartao(v, ct.resto || "Compra no cartão " + (ct.nome || ""), ct.nome);
      const emp = achaEmp(desc); if (emp) { S.tx.push({ id: uid(), d: hoje(), desc: desc[0].toUpperCase() + desc.slice(1), cat: "Despesas", val: v, tipo: "saida", emp: emp.id }); const t = empTot(emp.id); return `Despesa anotada em ${emp.n}: − ${brl(v)}.\nLucro da empresa no mês: ${brl(t.l)}.`; }
      const cat = guessCat(desc); S.tx.push({ id: uid(), d: hoje(), desc: desc[0].toUpperCase() + desc.slice(1), cat, val: v, tipo: "saida", ...(pg ? { pag: pg } : {}) }); const novo = S.tx.at(-1); if (pg === "pix" || pg === "debito") ligaBanco(novo);
      const lim = +S.orc[cat] || 0, gasto = mesTx().filter((x) => x.tipo === "saida" && x.cat === cat).reduce((a, x) => a + x.val, 0);
      return `Anotado: − ${brl(v)} em ${cat}.\nNo mês você já gastou ${brl(gasto)} em ${cat}${lim ? ` de ${brl(lim)} (${Math.round((gasto / lim) * 100)}%)` : ""}.` + conselhoGasto(cat) + (pg ? (pg === "credito" ? ` No crédito: vai para a fatura de ${proxMesN()}.` : ` No ${PAG_N[pg]}.`) : pagPergunta(novo));
    }
    if ((m = s.match(/^(recebi|ganhei|entrou|entraram)\s+(r\$\s*)?([\d.,]+)\s*(reais)?\s*(?:de|do|da|com)?\s*(.*)$/i))) {
      const v = num(m[3]); if (!(v > 0)) return null; S.tx.push({ id: uid(), d: hoje(), desc: (m[5] || "Entrada").trim() || "Entrada", cat: "Outros", val: v, tipo: "entrada" }); ligaBanco(S.tx.at(-1)); return `Anotado: + ${brl(v)}. Saldo do mês: ${brl(totais().b)}.`;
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
    const prox14 = Array.from({ length: 14 }, (_, i) => { const d = addD(n, i); return sem[d.getDay()] + " " + ymd(d); }).join(", ");
    return [
      `agora: ${h} ${pad(n.getHours())}:${pad(n.getMinutes())} (${sem[n.getDay()]}); próximos dias: ${prox14}`,
      `nome: ${S.cfg.nome || "não informado"}`,
      `perfil (informado pela pessoa): ${perfilTexto() || "nada ainda"}; perguntar_perfil: ${perguntaPerfil()}`,
      `estilo de resposta: ${S.perfil.estilo === "curto" ? "bem curto" : S.perfil.estilo === "detalhado" ? "mais detalhado" : "normal"}`,
      `idioma das respostas: ${S.cfg?.lang === "en" ? "inglês (responda sempre em inglês)" : S.cfg?.lang === "es" ? "espanhol (responda sempre em espanhol)" : "português do Brasil"}`,
      `lembretes (com horário e repetição): ${S.lembretes.filter((x) => x.on !== false).slice(0, 40).map((x) => x.t + " " + x.h + " " + descDias(x)).join("; ") || "nenhum"}`,
      `o que você sabe do usuário: ${MEM().map((x) => x.x).join("; ") || "nada"}`,
      `OBJETIVO PRINCIPAL da pessoa (molde respostas, planos e alertas a ele): ${String(S.perfil.objetivo || "").slice(0, 200) || "não definido (pergunte quando fizer sentido)"}`,
      `metas: ${METAS().slice(0, 30).map((m) => m.t + (m.area ? " [" + m.area + "]" : "") + (m.feito ? " (conquistada)" : m.prazo ? " (" + m.prazo + ", " + prazoTxt(m.prazo) + ")" : " (sem prazo)")).join("; ") || "nenhuma"}`,
      `a receber: ${RECEBER().filter((r) => r.fixo || recSit(S, r).k !== "ok").slice(0, 25).map((r) => r.n + " " + brl(+r.val) + " dia " + r.dia + (r.fixo ? " todo mês" : " uma vez") + " [" + recSit(S, r).txt + "]").join("; ") || "nada"}`,
      `empresas: ${EMPS().map((e) => { const p = e.perfil || {}; const d = [p.cargo && "papel: " + p.cargo, p.tipo, p.serve && "faz: " + String(p.serve).slice(0, 140), p.quem && "atende " + p.quem, p.como, Array.isArray(p.canais) && p.canais.length && "canais: " + p.canais.join("/"), p.fase, p.obj && "objetivo: " + p.obj].filter(Boolean).join("; "); return e.n + (e.meta ? " (meta " + brl(e.meta) + ")" : "") + (d ? " [" + d + "]" : ""); }).join(", ") || "nenhuma"}`,
      `contas a pagar (a situação entre colchetes é a certa, não recalcule): ${CONTAS().map((c) => c.n + " " + brl(+c.val) + " dia " + c.dia + (c.parc > 1 || (c.parc && c.p0) ? " parcela " + (Math.max(1, parcelaNum(c, contaAtr(c) || h.slice(0, 7))) + (c.p0 || 0)) + "/" + (c.parc + (c.p0 || 0)) : " " + repTxt(c)) + " (" + catConta(c) + ") [" + contaSt(c).txt + "]").join(", ") || "nenhuma"}`,
      `contas que começam nos próximos meses: ${S.contas.filter((c) => c.ini && c.ini > ymd(agora()).slice(0, 7)).slice(0, 60).map((c) => c.n + " " + brl(+c.val) + " " + repTxt(c) + " (" + catConta(c) + ") [" + contaSt(c).txt + "]").join(", ") || "nenhuma"}`,
      `faturas do cartão deste mês: ${faturasMes(S, ymd(agora()).slice(0, 7)).map((f) => f.n + " " + brl(f.val) + (f.dia ? " vence dia " + f.dia : "")).join("; ") || "nenhuma"}`,
      `próximos meses, total a pagar (contas fixas, parcelas e faturas do cartão já conhecidas): ${[1, 2, 3, 4, 5, 6].map((i) => { const mk = mkMais(ymd(agora()).slice(0, 7), i), l = (S.contas || []).filter((c) => parcelaOk(c, mk)), f = faturasMes(S, mk); const ult = [...l.filter((c) => c.parc > 1 && parcelaNum(c, mk) === +c.parc).map((c) => c.n), ...f.flatMap((x) => x.ult)]; return mk + " " + brl([...l, ...f].reduce((t, c) => t + (+c.val || 0), 0)) + (f.length ? " (" + f.map((x) => "fatura " + x.n + " " + brl(x.val)).join(", ") + ")" : "") + (ult.length ? " (última parcela de " + ult.slice(0, 6).join(", ") + ")" : ""); }).join("; ")}`,
      `gastos por categoria, já somados pelo sistema: neste mês (${h.slice(0, 7)}) ${gastosCat(S, h.slice(0, 7)).length ? catTxt(gastosCat(S, h.slice(0, 7))) : "nenhum gasto registrado"}; mês passado (${mkMais(h.slice(0, 7), -1)}) ${gastosCat(S, mkMais(h.slice(0, 7), -1)).length ? catTxt(gastosCat(S, mkMais(h.slice(0, 7), -1))) : "nenhum gasto registrado"}`,
      `de onde vêm os gastos deste mês: ${origemTxt(S, h.slice(0, 7)) || "nada"}`,
      `de onde vêm as contas a pagar${(() => { const mk = [0, 1, 2, 3, 4, 5, 6].map((i) => mkMais(h.slice(0, 7), i)).find((m) => (S.contas || []).some((c) => parcelaOk(c, m))); return mk ? " em " + mk + " (contas; a fatura vem à parte): " + origemTxt(S, mk, true) : ": nada"; })()}`,
      `a pagar por categoria, já somado pelo sistema (contas e fatura do cartão): ainda em aberto neste mês: ${pagarCat(S, h.slice(0, 7), true).length ? catTxt(pagarCat(S, h.slice(0, 7), true)) : "nada"}; ${pagarCatTxt(S, h.slice(0, 7))}`,
      `cartões (apelido, bandeira e final): ${S.cartoes.map((c) => c.n + (c.fim ? " *" + c.fim : "") + (c.band ? " (" + c.band + ")" : "") + (c.tipo ? " " + c.tipo : "") + ": " + linhaCartao(c).replace(/^Saldo do [^:]+: /, "saldo ")).join("; ") || "nenhum"}`,
      `saldo do mês ${brl(totais().b)} (entrou ${brl(totais().e)}, saiu ${brl(totais().s)}); teto do mês: ${S.cfg.teto ? brl(+S.cfg.teto) : "não definido"}; orçamento por categoria: ${Object.entries(S.orc).map(([c, v]) => c + " " + v).join(", ")}`,
      `agenda dos próximos 60 dias: ${proxEv(60).filter((x) => x.d <= ymd(addD(n, 60))).map((x) => sem[parseD(x.d).getDay()] + " " + x.d + " " + x.h + " " + x.t).join("; ") || "vazia"}`,
      `tarefas pendentes: ${S.tasks.filter((x) => !x.ok).slice(0, 40).map((x) => x.t).join("; ") || "nenhuma"}`,
      `hábitos da rotina: ${S.hab.map((x) => x.n + (x.done?.[h] ? " (feito hoje)" : "")).join("; ") || "nenhum"}`,
      `dieta: ${saudeOk() ? "ligada; hoje " + kcalHoje().k + " de " + S.metaKcal + " kcal" : "desligada (falta autorizar dados de saúde)"}`,
      `notas: ${S.notes.slice(-8).map((x) => x.t).join("; ") || "nenhuma"}`,
      `projetos: ${S.projetos.map((x) => { const et = Array.isArray(x.etapas) ? x.etapas : [], pr = et.find((e) => !e.ok); return x.n + " (" + x.st + (et.length ? ", " + et.filter((e) => e.ok).length + "/" + et.length + " etapas" : "") + (pr ? ", próximo: " + pr.t : "") + (x.prazo ? ", prazo " + x.prazo : "") + ")"; }).join("; ") || "nenhum"}`,
      `peso: ${[...S.peso].sort((a, b) => a.d.localeCompare(b.d)).slice(-8).map((x) => x.d + " " + x.kg + "kg").join(", ") || "sem registros"}${S.cfg.metaPeso ? "; meta " + S.cfg.metaPeso + "kg" : ""}; treinos nos últimos 7 dias: ${treinosEm(7)}`,
    ].join("\n");
  }


  // ---------- perfil (só o que a pessoa conta; nada de busca externa) ----------
  const PERFIL_CAMPOS = { funcao: "profissão", objetivo: "objetivo", rotina: "rotina", acorda: "acorda", dorme: "dorme", metaFin: "meta financeira", renda: "renda mensal", diaPag: "dia do pagamento", metaSaude: "meta de saúde", estilo: "estilo", prioridade: "prioridade dos próximos 3 meses", desafio: "maior dificuldade hoje", tempoLivre: "tempo livre por dia", saude: "o que quer melhorar na saúde", motiva: "o que motiva", sobre: "sobre a pessoa (escrito por ela)" };
  function perfilTexto() {
    const P = S.perfil; return Object.entries(PERFIL_CAMPOS).filter(([k]) => P[k] != null && P[k] !== "" && (k !== "metaSaude" || saudeOk()))
      .map(([k, n]) => n + ": " + (k === "renda" ? brl(+P[k]) : P[k])).join("; ");
  }
  function perguntaPerfil() {
    const P = S.perfil; if (P.pulou || (P.perg || 0) >= 8) return "não";
    const falta = [!S.cfg.nome && "como quer ser chamado", !P.funcao && "o que faz (profissão ou função)", !P.objetivo && "o que mais quer organizar com o Torvy", !P.rotina && "como é a rotina (que horas acorda, trabalha e dorme)", !P.metaFin && "uma meta financeira", P.renda == null && !P.semRenda && "a renda mensal, se quiser contar (opcional)"].filter(Boolean);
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
const x = norm(rep), D = ["dom", "seg", "ter", "qua", "qui", "sex", "sab"], w = (x.match(/\b(dom|seg|ter|qua|qui|sex|sab)(ingos?|undas?|cas?|rtas?|ntas?|tas?|ados?)?(?=\b|-)/g) || []).map((y) => D.indexOf(y.slice(0, 3)));
    const fx = x.match(/\b(dom|seg|ter|qua|qui|sex|sab)\w*(?:-feira)? (?:a|ate) (dom|seg|ter|qua|qui|sex|sab)/); if (fx) { const l = []; for (let i = D.indexOf(fx[1]); l.length < 7; i = (i + 1) % 7) { l.push(i); if (i === D.indexOf(fx[2])) break; } return l.sort(); }
    const d = [...new Set(w)].sort();
    if (d.length) return d;
    if (serieDe(rep)) return [];
    if (/seman/.test(rep)) return [new Date((data || hoje()) + "T12:00:00").getDay()];
    return null; // não entendi a repetição: pergunta, em vez de virar "todo dia"
  }
  // Quinzenal, mensal e anual não cabem em dias da semana: viram compromissos já marcados no calendário
  const serieDe = (rep) => { const x = norm(rep); return /quinz|(2|duas) (em (2|duas) )?semanas|15 em 15/.test(x) ? "q" : /\bmes(es)?\b|mensal|\bdia \d/.test(x) ? "m" : /\bano\b|anual/.test(x) ? "a" : ""; };
  function criarSerie(a, h) {
    const q = serieDe(a.repetir), t = cap(a.texto).slice(0, 140), n = agora(), d0 = a.data ? dataFutura(a.data) : hoje(); if (!d0) return `Essa data (${dma(a.data)}) já passou. Qual é o primeiro dia de ${t}? Ainda não gravei.`;
    const dia = Math.round(+a.dia || 0) || +(String(a.repetir).match(/dia (\d{1,2})/)?.[1] || 0) || +d0.slice(8), l = []; let mk = d0.slice(0, 7);
    for (let i = 0; l.length < (q === "a" ? 3 : 12) && i < 20; i++) { const d = q === "q" ? maisDias(d0, 14 * i) : diaIso(dia, mkMais(mk, q === "a" ? 12 * i : i)); if (d < d0 || d + h <= hoje() + pad(n.getHours()) + ":" + pad(n.getMinutes())) continue; if (!S.ev.some((e) => e.d === d && e.h === h && norm(e.t) === norm(t))) S.ev.push({ id: uid(), d, h, t }); l.push(d); }
    return `Agendado: ${t}, ${q === "q" ? "a cada 15 dias" : q === "a" ? "todo ano" : "todo mês no dia " + dia}, às ${h}. Marquei no calendário de ${dma(l[0])} até ${dma(l.at(-1))} e aviso em cada um.`;
  }
  const descDias = (x) => (x.dias?.length ? (x.dias.length === 7 ? "todo dia" : x.dias.join(",") === "1,2,3,4,5" ? "dias úteis" : x.dias.map((i) => NOMES_DIA[i]).join(", ")) : x.d ? "em " + x.d.slice(8, 10) + "/" + x.d.slice(5, 7) : "uma vez");
  const TIPO_LEM = (c, t) => { c = String(c || "").toLowerCase(); const x = c + " " + String(t || "").toLowerCase();
    return /rem[ée]dio|medic|comprimido|insulina|rem\b/.test(x) ? "remedio" : /suplement|creatina|whey|vitamina|[ôo]mega/.test(x) ? "suplemento" : /[áa]gua/.test(x) ? "agua" : /almo[çc]|jantar|janta|caf[ée] da manh|lanche|refei[çc]|comer/.test(x) ? "refeicao" : "outro"; };
  function criarLembrete(a) {
    const t = cap(a.texto).slice(0, 140), h = horaOk(a.hora); if (!t || !h) return null;
    if (S.lembretes.length >= 40) return "Você já tem 40 lembretes. Apague alguns antes (escreva *lembretes* para ver).";
    if (serieDe(a.repetir)) return criarSerie(a, h);
    const dias = diasDe(a.repetir, a.data); let d = null; if (!dias) return `Qual é a repetição de ${t}: todo dia, dias úteis ou quais dias da semana? Ainda não criei o lembrete.`;
    if (!dias.length) {
      const n = agora(), hj = pad(n.getHours()) + ":" + pad(n.getMinutes()); d = a.data ? dataFutura(a.data) : hoje();
      if (!d) return `Essa data (${dma(a.data)}) já passou. Que dia eu te lembro de ${t}? Ainda não criei o lembrete.`;
      if (d === hoje() && h <= hj) { if (a.data) return `Esse horário (${h} de hoje) já passou. A que horas eu te lembro de ${t}? Ainda não criei o lembrete.`; d = ymd(addD(n, 1)); }
    }
    const igual = S.lembretes.find((x) => x.t.toLowerCase() === t.toLowerCase() && x.h === h && x.d === d && (x.dias || []).join() === dias.join());
    if (igual) return `Esse lembrete já existe: ${t}, ${h}.`;
    const tipo = TIPO_LEM(a.categoria, t);
    if (tipo === "remedio" && !saudeOk()) return 'Lembrete de remédio é dado de saúde pela LGPD, então preciso da sua autorização antes. Responda *autorizo a dieta* (vale para dieta, peso e remédios) ou ligue em Ajustes > Privacidade.';
    S.lembretes.push({ id: uid(), t, h, d, dias, tipo, on: true, ts: Date.now() });
    return `⏰ Lembrete criado: ${t}, ${h} ${descDias({ d, dias })}.` + (tipo === "remedio" ? " Vou só lembrar no horário que você pediu; dose e uso, sempre com o seu médico." : "");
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
  // Data à frente (ou hoje). "10/01" dito em dezembro às vezes chega com o ano que passou: acerta o ano; se passou há pouco, null (o app pergunta).
  const dataFutura = (d) => { if (!/^\d{4}-\d{2}-\d{2}$/.test(d || "")) return null; const h = hoje(); if (d >= h) return d; const x = +d.slice(0, 4) + 1 + d.slice(4); return diasEntre(d, h) > 180 && x >= h ? x : null; };
  const minutos = (h) => +h.slice(0, 2) * 60 + +h.slice(3, 5);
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
  // Conta a pagar: "parcelas" 1 = só uma vez, 0 = todo mês, 2 ou mais = parcelada. "data" = o primeiro vencimento.
  // Com o dia deste mês já passado, começa no mês que vem: conta nova nunca nasce atrasada.
  const primeiroMes = (dia, data) => { const mk = hoje().slice(0, 7); return data ? data.slice(0, 7) : diaIso(dia, mk) < hoje() ? mkMais(mk, 1) : mk; };
  function criarConta(a) {
    const t = String(a.texto || "").trim(), v = Math.round((+a.valor || 0) * 100) / 100, data = a.data ? dataFutura(a.data) : null, dia = Math.round(+a.dia || 0) || (data ? +data.slice(8) : 0);
    if (!t || !(v > 0) || dia < 1 || dia > 31) return null;
    if (a.data && !data && !(+a.dia > 0)) return `Essa data (${dma(a.data)}) já passou. Quando a conta ${cap(t)} vence? Ainda não gravei.`;
    const pc = Math.round(+a.parcelas || 0), parc = pc >= 1 && pc <= 120 ? pc : 0, e = a.empresa ? empPorNome(a.empresa) : null, ini = primeiroMes(dia, data);
    const ja = S.contas.find((c) => norm(c.n) === norm(t) && +c.val === v && +c.dia === dia && (+c.parc || 0) === parc && (parc !== 1 || c.ini === ini)); if (ja) return `${ja.n}, ${brl(v)}, dia ${dia}, já está nas suas contas.`;
    const c = { id: uid(), n: cap(t), val: v, dia, emp: e?.id, pagos: {}, cri: hoje(), ini, ...(parc ? { parc } : {}) }; S.contas.push(c);
    return `Conta criada: ${c.n}, ${parc > 1 ? parc + "x de " : ""}${brl(v)}, ${parc === 1 ? "só uma vez" : "todo dia " + dia}${parc > 1 ? ", some sozinha depois da última parcela" : ""}. ${contaSt(c).txt}. Já está no calendário e eu aviso na véspera e no dia.`;
  }
  function criarReceber(a) {
    const t = String(a.texto || "").trim(), v = Math.round((+a.valor || 0) * 100) / 100, data = a.data ? dataFutura(a.data) : null, dia = Math.round(+a.dia || 0) || (data ? +data.slice(8) : 0);
    if (!t || !(v > 0) || dia < 1 || dia > 31) return null;
    if (a.data && !data && !(+a.dia > 0)) return `Essa data (${dma(a.data)}) já passou. Quando ${cap(t)} cai? Ainda não gravei.`;
    const fixo = a.repetir ? !/uma|unic|n[aã]o/i.test(norm(a.repetir)) : +a.parcelas === 1 ? false : /salario|aluguel|pensao|aposentadoria|bolsa|mesada|pro.?labore/.test(norm(t)), mes = primeiroMes(dia, data);
    const ja = RECEBER().find((r) => norm(r.n) === norm(t) && +r.val === v && +r.dia === dia && !!r.fixo === fixo && (fixo || r.mes === mes)); if (ja) return `${ja.n}, ${brl(v)}, dia ${dia}, já está no que você tem a receber.`;
    const r = { id: uid(), n: cap(t), val: v, recebidos: {}, cri: hoje(), dia, ...(fixo ? { fixo: true, ini: mes } : { mes }) }; RECEBER().push(r);
    return `A receber: ${r.n}, ${brl(v)}, ${fixo ? "todo dia " + dia : "uma vez"}. ${recSit(S, r).txt}. Já está no calendário e eu aviso no dia.`;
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
  // Forma de pagamento (mesmas regras do index.html): pix, débito, dinheiro ou crédito (crédito vai para a fatura do mês seguinte).
  // Sem forma dita, o gasto fica anotado com "pp" (pergunta pendente) e a resposta completa o último gasto pendente.
  const RE_PAG = /(?:^|\s)(?:no|na|via|pelo|pela|com|em|foi|de)?\s*(?:cart[aã]o\s+(?:de\s+)?)?(pix|d[eé]bito|cr[eé]dito|dinheiro|esp[eé]cie|boleto|[àa]\s+vista)\b/i;
  const pagDe = (t) => { const m = String(t || "").match(RE_PAG); if (!m) return ""; const w = norm(m[1]); return w.startsWith("cred") ? "credito" : w.startsWith("deb") ? "debito" : /dinheiro|especie|vista/.test(w) ? "dinheiro" : "pix"; };
  const tiraPag = (t) => String(t || "").replace(new RegExp(RE_PAG.source, "ig"), " ").replace(/\s+/g, " ").trim();
  const PAG_N = { pix: "Pix", debito: "débito", dinheiro: "dinheiro", credito: "crédito" };
  const proxMesN = () => MESES[(agora().getMonth() + 1) % 12];
  const CREDITOS = () => (S.cartoes || []).filter((c) => c.tipo === "credito");
  function pagPergunta(tx) { tx.pp = Date.now(); const cs = CREDITOS(); return `\nFoi no Pix ou no cartão de crédito? Responda: pix, débito ou crédito${cs.length > 1 ? ` (ou o cartão: ${cs.map((c) => c.n).join(", ")})` : ""}.`; }
  // Saldo nos bancos (S.bancos, o app mostra): Pix/débito e entradas ficam ligados ao banco principal
  const BANCOS = () => (Array.isArray(S.bancos) ? S.bancos : []);
  const bancoPrincipal = () => BANCOS().find((b) => b.principal && (b.moeda || "BRL") === "BRL") || BANCOS().find((b) => (b.moeda || "BRL") === "BRL") || null;
  function ligaBanco(tx, b) { b = b || bancoPrincipal(); if (!b || tx.cartao || tx.emp || tx.pag === "credito" || tx.pag === "dinheiro") return; tx.banco = b.id; tx.ts = tx.ts || marca(); }
  const RE_FAT_VENCE = /^(?:a\s+)?(?:minha\s+)?fatura\s+(?:do\s+(?:meu\s+)?(?:cart[aã]o\s+)?(.+?)\s+)?vence\s+(?:todo\s+)?(?:dia\s+)?(\d{1,2})\b.*$|^(?:o\s+)?(?:meu\s+)?cart[aã]o\s+(.+?)\s+vence\s+(?:todo\s+)?(?:dia\s+)?(\d{1,2})\b.*$/i;
  function faturaVence(nome, d) {
    const cs = CREDITOS(); if (!(d >= 1 && d <= 31)) return "Me diga o dia, de 1 a 31.";
    const n = norm(nome || "").replace(/^(de |do )?credito ?/, "").trim();
    let c = n ? cs.find((x) => norm(x.n).includes(n) || n.includes(norm(x.n)) || norm(x.band || "") === n) : cs.length === 1 ? cs[0] : null;
    if (!c && n) c = (S.cartoes || []).find((x) => norm(x.n).includes(n) || n.includes(norm(x.n)));
    if (!c) return cs.length ? `Qual cartão? ${cs.map((x) => x.n).join(", ")}. Ex.: "fatura do ${cs[0].n} vence dia ${d}".` : "Cadastre o cartão de crédito primeiro (Carteira > Cartões) e depois me diga quando a fatura vence.";
    c.tipo = "credito"; c.venc = d; return `Anotado: a fatura do ${c.n} vence todo dia ${d}. Gasto no crédito entra na fatura do mês seguinte.`;
  }
  // Respostas curtas que não precisam de IA (o /pensar tenta antes de chamar a IA)
  function rapido(t) { const s = String(t || "").trim().replace(/[.!…]+$/, ""); const r = pagResposta(s); if (r) return r; const m = s.match(RE_FAT_VENCE); return m ? faturaVence(m[1] || m[3] || "", +(m[2] || m[4])) : null; }
  const pagSobra = (t, nomes) => { let r = " " + t + " "; for (const n of nomes) if (n) r = r.split(n).join(" "); return r.replace(/\b(cartao|de|do|da|no|na|o|a|e|credito|debito|beneficio|vale|foi|pelo|pela|com|meu|minha|pix|via|banco)\b/g, " ").trim(); };
  function pagResposta(s0) {
    const t = norm(s0).replace(/[.!?]+$/, "").replace(/^(foi |no |na |pelo |pela |via |com |e )+/, "").trim(); if (!t || t.length > 40) return null;
    const tx = [...S.tx].reverse().find((x) => x.pp && Date.now() - x.pp < 15 * 60000); if (!tx) return null;
    let c = null, pag = "";
    if (/^(pix|debito|dinheiro|especie|boleto|a vista)( .+)?$/.test(t) && (!/ /.test(t) || BANCOS().some((b) => t.includes(norm(b.n)) && !pagSobra(t, [norm(b.n)])))) pag = pagDe(t) || "pix";
    else {
      c = (S.cartoes || []).find((x) => t.includes(norm(x.n)) || (x.band && t === norm(x.band)));
      if (c && pagSobra(t, [norm(c.n), norm(c.band || "")])) return null;
      if (c) pag = c.tipo === "credito" ? "credito" : c.tipo === "beneficio" ? "beneficio" : "debito";
      else if (/^(cartao|credito|cartao de credito|no credito)$/.test(t)) { const cs = CREDITOS(); if (cs.length > 1) return `Qual cartão: ${cs.map((x) => x.n).join(" ou ")}?`; c = cs[0] || null; pag = "credito"; }
      else return null;
    }
    delete tx.pp; tx.pag = pag; if (c) tx.cartao = c.id;
    if (!c && (pag === "pix" || pag === "debito")) ligaBanco(tx, BANCOS().find((b) => t.includes(norm(b.n))));
    if (pag === "credito") return `💳 ${brl(+tx.val)} no crédito${c ? ` (${c.n})` : ""}: entra na fatura de ${proxMesN()}.` + (c ? "\n" + linhaCartao(c) : "");
    return c ? `Certo: ${brl(+tx.val)} no ${c.n}.\n` + linhaCartao(c) : `Certo: ${brl(+tx.val)} no ${PAG_N[pag] || pag}.`;
  }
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
    const toks = c ? [...new Set([...palavrasCartao(c.n), ...(APELIDO_BAND[c.band] || []).flatMap((a) => a.split(" "))])].map(esc) : [];
    const prep = "(?:\\b(?:no|na|com|pelo|pela|usando|via|em)\\s+(?:o\\s+|a\\s+|meu\\s+|minha\\s+)?)?";
    const tipo = "(?:\\s+(?:de|do|da)\\s+(?:alimenta[cç][aã]o|refei[cç][aã]o|cr[eé]dito|d[eé]bito|benef[ií]cio))?(?:\\s+(?:de|do|da|bandeira))*";
    let r = String(t);
    if (/\bcart(?:[aã]o|ao)\b/i.test(r)) r = r.replace(new RegExp(prep + "\\bcart(?:[aã]o|ao)\\b" + tipo + (toks.length ? "(?:\\s+(?:" + toks.join("|") + ")\\b)*" : "(?:\\s+\\S+){0,2}\\s*$"), "i"), " ");
    else if (toks.length) r = r.replace(new RegExp(prep + "\\b(?:" + toks.join("|") + ")(?:\\s+(?:" + toks.join("|") + "))*\\b", "i"), " ");
    return r.replace(/\s+/g, " ").replace(/^(?:em|no|na|de|com|pro|pra)\s+/i, "").trim();
  }
  const achaCartao = (n) => { if (!n) return null; const r = cartaoNoTexto(/cart/i.test(n) ? n : "cartão " + n); return r?.c || (r?.ambiguo ? r : null); };
  function gastoCartao(c, v, desc, d) {
    const g = guessCat(desc || ""), cat = g !== "Outros" ? g : c.tipo === "beneficio" ? "Alimentação" : "Outros";
    S.tx.push({ id: uid(), d: d || hoje(), desc: cap(desc) || "Compra no " + c.n, cat, val: v, tipo: "saida", cartao: c.id, ...(c.tipo === "credito" ? { pag: "credito" } : {}), ts: marca() });
    return `Anotado: − ${brl(v)} no cartão ${c.n} (${cat}).${c.tipo === "credito" ? ` Vai para a fatura de ${proxMesN()}.` : ""}\n` + linhaCartao(c);
  }
  function gastoSemCartao(v, desc, nome) {
    const cat = guessCat(desc); S.tx.push({ id: uid(), d: hoje(), desc: cap(desc), cat, val: v, tipo: "saida" });
    return `Anotado: − ${brl(v)} em ${cat}. Não achei ${nome ? `o cartão "${nome}"` : "esse cartão"} nos seus cartões, então não abati de nenhum.` + (S.cartoes.length ? ` Seus cartões: ${S.cartoes.map((c) => c.n).join(", ")}.` : ` Para abater, cadastre: cartão ${nome || "Pluxee"} 300 por mês`);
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
  const AREA = { gasto: "tx", lancamento: "tx", entrada: "tx", conta: "contas", compromisso: "ev", evento: "ev", agenda: "ev", tarefa: "tasks", habito: "hab", rotina: "hab", treino: "hab", refeicao: "meals", dieta: "meals", nota: "notes", memoria: "mem", lembrete: "lembretes", projeto: "projetos", peso: "peso", empresa: "emps", cartao: "cartoes", cartoes: "cartoes", meta: "metas", metas: "metas", objetivo: "metas", receber: "receber", areceber: "receber", salario: "receber" };
  const nomeItem = (k, x) => String(k === "tx" ? x.desc || x.cat : k === "peso" ? x.kg + " kg" : x.t || x.n || x.desc || x.x || "").trim();
  function descItem(k, x) {
    const n = nomeItem(k, x);
    if (k === "tx") return `"${n}" de ${brl(+x.val)} (${String(x.d).split("-").reverse().join("/")})`;
    if (k === "contas") return `a conta "${n}" (${brl(+x.val)}, dia ${x.dia}, ${repTxt(x)})`;
    if (k === "receber") return `"${n}" (${brl(+x.val)}, dia ${x.dia}, ${x.fixo ? "todo mês" : "uma vez"})`;
    if (k === "lembretes") return `"${n}" (${x.h}, ${descDias(x)})`;
    if (k === "metas") return `a meta "${n}"${x.prazo ? ` (até ${dma(x.prazo)})` : ""}`;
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
  // Os que mais parecem com o texto. Compromisso: o próximo primeiro (o que passou só se não houver outro). Gasto: o mais recente.
  function candidatos(k, texto, data, hora) {
    let L = (S[k] || []).filter((x) => (!data || x.d === data) && (!hora || !("h" in x) || x.h === hora));
    let l = texto ? pontua(L, (x) => nomeItem(k, x), texto) : L.map((it, i) => ({ it, i, p: 1 })).reverse();
    if (texto && !l.length) l = L.map((it, i) => ({ it, i, p: parecido(nomeItem(k, it), texto) ? 10 : 0 })).filter((x) => x.p).reverse();
    if (k === "ev") { const h = hoje(), q = (x) => x.it.d + (x.it.h || ""), f = (x) => (x.it.d >= h ? 0 : 1); l = l.sort((a, b) => b.p - a.p || f(a) - f(b) || (f(a) ? q(b).localeCompare(q(a)) : q(a).localeCompare(q(b)))); if (l[0] && l[0].it.d >= h) l = l.filter((x) => x.it.d >= h); }
    return l.filter((x) => x.p === l[0].p).map((x) => x.it);
  }
  const outrasAreas = (k) => [...new Set(Object.values(AREA))].filter((x) => x !== k);
  function pedirApagarTexto(area, texto, data, hora) {
    const k = AREA[norm(area).replace(/[^a-z]/g, "")] || "tx", cand = candidatos(k, texto, data, hora);
    if (cand.length) return pedirApagar(k, cand[0]);
    if (texto) for (const k2 of outrasAreas(k)) { const x = candidatos(k2, texto, data, hora)[0]; if (x) return pedirApagar(k2, x); } // não achou na área pedida: procura nas outras antes de desistir
    const ult = [...(S[k] || [])].reverse().slice(0, 3).map((x) => nomeItem(k, x)).filter(Boolean);
    return `Não achei ${texto ? `"${texto}"` : "isso"} no Torvy, então nada foi apagado.` + (ult.length ? ` Os últimos que tenho aqui são: ${ult.join(", ")}.` : "");
  }
  // Editar: muda só os campos informados. Dois itens diferentes que servem igualmente: pergunta qual.
  function editar(a) {
    let k = AREA[norm(a.campo || "").replace(/[^a-z]/g, "")]; const t = String(a.texto || "").trim(); if (!t) return "Qual item devo mudar? Ainda não alterei nada.";
    let l = k ? candidatos(k, t) : [];
    if (!l.length) for (const k2 of outrasAreas(k)) { l = candidatos(k2, t); if (l.length) { k = k2; break; } }
    if (!l.length) return `Não achei "${t}" para alterar.`;
    const nomes = new Set(l.map((x) => norm(nomeItem(k, x)))); if (nomes.size > 1) return `Qual deles devo mudar: ${l.slice(0, 4).map((x) => descItem(k, x)).join(" ou ")}? Ainda não alterei nada.`;
    const x = l[0], ant = descItem(k, x), foto = JSON.stringify(x), dataA = /^\d{4}-\d{2}-\d{2}$/.test(a.data || "") ? a.data : "", h = horaOk(a.hora), dia = Math.round(+a.dia || 0);
    if (a.valor > 0) { if (k === "peso") x.kg = +a.valor; else if (k === "cartoes") x.lim = +a.valor; else if ("val" in x) x.val = +a.valor; }
    if (dataA) {
      const d = ["ev", "lembretes", "metas", "projetos", "contas", "receber"].includes(k) ? dataFutura(dataA) : dataA;
      if (!d) return `Essa data (${dma(dataA)}) já passou. Qual é a data nova? Ainda não alterei nada.`;
      if (k === "metas" || k === "projetos") x.prazo = d;
      else if (k === "contas") { x.dia = +d.slice(8); x.ini = d.slice(0, 7); delete x.duv; }
      else if (k === "receber") { x.dia = +d.slice(8); x[x.fixo ? "ini" : "mes"] = d.slice(0, 7); delete x.duv; }
      else if (k === "lembretes") { if (!x.dias?.length) x.d = d; }
      else if (["ev", "tx", "meals", "peso"].includes(k)) x.d = d;
    } else if (dia >= 1 && dia <= 31 && ["contas", "cartoes", "receber"].includes(k)) {
      x.dia = dia; if (k !== "cartoes") { const m = primeiroMes(dia), c = k === "contas" || x.fixo ? "ini" : "mes"; delete x.duv; if (!x[c] || (x[c] <= m && !Object.keys(x.pagos || x.recebidos || {}).length && (+x.parc || 1) === 1)) x[c] = m; }
    }
    if (h && (k === "ev" || k === "lembretes")) x.h = h;
    if (k === "contas" && (a.parcelas != null || a.repetir)) {
      const pc = a.parcelas != null ? Math.round(+a.parcelas) : /uma|unic/.test(norm(a.repetir)) ? 1 : 0; if (pc >= 1 && pc <= 120) { x.parc = pc; x.ini = x.ini || primeiroMes(x.dia); } else delete x.parc;
    }
    if (k === "receber" && a.repetir) { const fixo = !/uma|unic/.test(norm(a.repetir)), m = x.ini || x.mes || primeiroMes(x.dia); delete x.ini; delete x.mes; delete x.fixo; Object.assign(x, fixo ? { fixo: true, ini: m } : { mes: m }); }
    if (k === "lembretes" && a.repetir && serieDe(a.repetir)) return `Não consegui mudar ${ant} para essa repetição. Apague este e me peça de novo, com o dia, que eu marco no calendário.`;
    if (k === "lembretes") { if (a.repetir && diasDe(a.repetir, dataA || x.d)) { x.dias = diasDe(a.repetir, dataA || x.d); x.d = x.dias.length ? null : dataFutura(dataA) || x.d || hoje(); } if (h || dataA || a.repetir) { x.on = true; if (!x.dias?.length && x.d + x.h <= hoje() + pad(agora().getHours()) + ":" + pad(agora().getMinutes())) x.d = ymd(addD(agora(), 1)); } }
    if (k === "ev" && a.antes != null) { if (a.antes >= 0 && a.antes <= 10080) x.an = Math.round(a.antes); }
    if (a.categoria && (k === "tx" || k === "contas")) { x.cat = catOk(a.categoria, k === "tx" ? x.desc : x.n); if (k === "tx") x.catMan = 1; }
    if (a.kcal > 0 && k === "meals") x.kcal = +a.kcal;
    if (a.titulo) { const n = cap(String(a.titulo).slice(0, 80)); if (k === "tx") x.desc = n; else if ("n" in x) x.n = n; else x.t = n; }
    if (JSON.stringify(x) === foto) return `Qual mudança devo fazer em ${ant}? Ainda não alterei nada.`;
    return `Alterado: ${ant} agora é ${descItem(k, x)}.` + (k === "contas" ? ` ${contaSt(x).txt}.` : k === "ev" ? choque(x) : "");
  }
  // Outro compromisso a menos de 1 hora, no mesmo dia
  const choque = (ev) => { const l = S.ev.filter((e) => e !== ev && e.d === ev.d && /^\d{2}:\d{2}$/.test(e.h || "") && Math.abs(minutos(e.h) - minutos(ev.h)) < 60); return l.length ? ` ⚠️ Atenção: nesse dia você já tem ${l.map((e) => `${e.t} às ${e.h}`).join(" e ")}.` : ""; };
  const parecido = (a, b) => { a = norm(a); b = norm(b); return !!a && !!b && (a === b || a.includes(b) || b.includes(a)); };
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
    if (/receber|sal[áa]rio/.test(o)) return listar("A receber:", RECEBER().filter((r) => r.fixo || recSit(S, r).k !== "ok").map((r) => `${r.n} ${brl(+r.val)}, dia ${r.dia}: ${recSit(S, r).txt.toLowerCase()}`), "Nada a receber cadastrado.");
    if (/conta/.test(o)) return interpretar("contas");
    if (/\bmetas?\b/.test(o)) return listar("Suas metas:", METAS().filter((m) => !m.feito).map((m) => m.t + (m.prazo ? ` (${prazoTxt(m.prazo)})` : "")), "Nenhuma meta em andamento.");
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
  function aplicar(acoes) {
    const out = [], itens = [];
    const L = Array.isArray(acoes) ? acoes : [];
    let feitos = 0;
    for (const a of L.slice(0, MAX_ACOES)) {
      try { const r = aplicarUma(a) || faltou(a); if (r) { const deu = !NAO_FEZ.test(r); out.push(r); itens.push([a, r, deu]); if (deu) feitos++; } } catch (e) { out.push("Não consegui fazer uma das partes. Pode repetir só ela?"); }
    }
    // passou do limite: diz o que ficou de fora, para ninguém achar que tudo foi gravado
    if (L.length > MAX_ACOES) out.push(`⚠️ Gravei só os ${MAX_ACOES} primeiros itens. Ficaram ${L.length - MAX_ACOES} de fora. Para fatura ou extrato, use Importar: o arquivo entra inteiro e você confere antes de salvar.`);
    out.resumo = () => {
      const N = { gasto: ["gasto", "gastos"], receita: ["entrada", "entradas"], conta_criar: ["conta a pagar", "contas a pagar"], receber_criar: ["valor a receber", "valores a receber"], conta_paga: ["conta paga", "contas pagas"], agendar: ["compromisso", "compromissos"], lembrete: ["lembrete", "lembretes"], tarefa: ["tarefa", "tarefas"], meta: ["meta", "metas"], criar_habito: ["hábito", "hábitos"], nota: ["nota", "notas"], projeto_etapa: ["etapa de projeto", "etapas de projeto"], criar_projeto: ["projeto", "projetos"] }, G = {};
      for (const [a, r, deu] of itens) if (deu) { const ja = /\bjá (está|existe|estava)/.test(r), k = ja ? "ja" : a.tipo in N ? a.tipo : "outros"; (G[k] = G[k] || { n: 0, v: 0 }).n++; G[k].v += ["gasto", "receita", "conta_criar", "receber_criar"].includes(k) ? +a.valor || 0 : 0; }
      const l = Object.entries(G).filter(([k]) => k !== "ja").map(([k, g]) => `• ${g.n} ${(N[k] || ["outro pedido", "outros pedidos"])[g.n > 1 ? 1 : 0]}${g.v ? `, ${brl(g.v)}` : ""}`), ruim = itens.filter((x) => !x[2]).map((x) => `• ${x[0].texto && !x[1].includes(x[0].texto) ? x[0].texto + ": " : ""}${x[1]}`), sobra = out.filter((x) => x.startsWith("⚠️ Gravei só"));
      return `Registrei ${feitos - (G.ja?.n || 0)} itens:\n${l.join("\n")}` + (G.ja ? `\n${G.ja.n} já estava${G.ja.n > 1 ? "m" : ""} no app e não repeti.` : "") + (ruim.length ? `\n\nFaltou resolver:\n${ruim.join("\n")}` : "") + (sobra.length ? "\n\n" + sobra.join("\n") : "");
    };
    out.falhou = out.length > feitos; // alguma parte não foi gravada: a resposta da IA não pode dizer "feito"
    return out;
  }
  // A IA mandou a ação sem um dado obrigatório: nada foi gravado, então diz o que falta em vez de ficar calado
  const NAO_FEZ = /^(Não achei|Não consegui|Qual |A que horas|Que dia|Ainda não|Falt|De qual|A Dieta está desligada|Lembrete de remédio|Cadastre|Por segurança|Me diga|Essa data|Esse horário)/;
  function faltou(a) {
    const t = String(a?.texto || "").trim(), v = +a?.valor || 0, de = t ? ` de ${t}` : "";
    if (a?.tipo === "gasto" || a?.tipo === "receita") return `Qual foi o valor${de}? Ainda não anotei.`;
    if (a?.tipo === "conta_criar") { const f = [!t && "o nome", !(v > 0) && "o valor", !(+a.dia >= 1 && +a.dia <= 31) && !a.data && "o dia do vencimento"].filter(Boolean); return `Falta ${f.join(" e ") || "um dado"} para criar a conta${t ? " " + t : ""}. Ainda não gravei.`; }
    if (a?.tipo === "receber_criar") { const f = [!t && "o nome", !(v > 0) && "o valor", !(+a.dia >= 1 && +a.dia <= 31) && !a.data && "o dia em que cai"].filter(Boolean); return `Falta ${f.join(" e ") || "um dado"} para anotar${t ? " " + t : ""} a receber. Ainda não gravei.`; }
    if (a?.tipo === "meta") return "Qual é a meta? Ainda não gravei.";
    if (a?.tipo === "agendar") return "Qual é o compromisso, que dia e a que horas? Ainda não agendei.";
    if (a?.tipo === "lembrete") return t ? `A que horas eu te lembro de ${t}? Ainda não criei o lembrete.` : "Me diga do que eu te lembro e a que horas. Ainda não criei o lembrete.";
    if (a?.tipo === "refeicao") return `Faltam as calorias${de}. Ainda não registrei.`;
    return null;
  }
  const isoOk = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d + "T12:00:00Z")) && new Date(d + "T12:00:00Z").toISOString().slice(0, 10) === d;
  function aplicarUma(a) {
    // data e hora escritas de outro jeito ("amanhã", "15h") viram o formato certo; o que não der para ler sai, em vez de virar "hoje" calado
    if (a.data && !isoOk(a.data)) { const x = lerData(String(a.data)).d; a = { ...a, data: x || undefined }; if (!x) return `Que dia? Não entendi a data de ${String(a.texto || "isso").trim()}. Ainda não gravei.`; }
    if (a.hora && !horaOk(a.hora)) { const x = lerData(String(a.hora)).h; a = { ...a, hora: x || undefined }; }
    const t = String(a.texto || "").trim(), v = +a.valor || 0, d = dataOk(a.data);
    switch (a.tipo) {
      case "gasto": case "receita": {
        if (!(v > 0)) return null;
        // "gasto" ou "receita" com data que ainda vai chegar não aconteceu: vira conta a pagar ou a receber, com aviso no dia
        if (a.data && dataOk(a.data) > hoje() && !a.cartao && pagDe(a.pagamento) !== "credito" && t) return a.tipo === "gasto" ? criarConta({ texto: t, valor: v, data: a.data, parcelas: 1, empresa: a.empresa }) : a.empresa ? `Essa data (${dma(a.data)}) ainda não chegou. Anote a entrada da empresa quando o dinheiro cair. Ainda não gravei.` : criarReceber({ texto: t, valor: v, data: a.data, parcelas: 1 });
        const pg = a.tipo === "gasto" ? (pagDe(a.pagamento) || pagDe(t)) : "";
        if (a.tipo === "gasto" && !a.cartao && pg === "credito" && CREDITOS().length === 1 && !a.empresa) a = { ...a, cartao: CREDITOS()[0].n };
        if (a.tipo === "gasto" && a.cartao && !a.empresa) {
          const c = achaCartao(a.cartao);
          if (c?.ambiguo) return `Qual cartão: ${c.ambiguo.map((x) => x.n).join(" ou ")}? Não anotei os ${brl(v)}; repita dizendo o cartão.`;
          if (c) return gastoCartao(c, v, tirarCartao(t, c), d);
          const r = aplicarUma({ ...a, cartao: "" }); return r + ` (Não achei o cartão "${a.cartao}", então não abati de nenhum.)`;
        }
        const emp = a.empresa ? empPorNome(a.empresa) : null;
        if (a.empresa && !emp) return `Não achei a empresa "${a.empresa}". Crie primeiro: criar empresa ${a.empresa}`;
        const entrada = a.tipo === "receita";
        S.tx.push({ id: uid(), d, desc: cap(pg ? tiraPag(t) : t) || (entrada ? "Entrada" : "Gasto"), cat: emp ? (entrada ? "Vendas" : "Despesas") : entrada ? "Outros" : catOk(a.categoria, t), val: v, tipo: entrada ? "entrada" : "saida", emp: emp?.id, ...(pg ? { pag: pg } : {}) });
        if (!emp && (entrada || pg === "pix" || pg === "debito")) ligaBanco(S.tx.at(-1));
        if (emp) { const x = empTot(emp.id); return `${entrada ? "Entrada" : "Despesa"} anotada em ${emp.n}: ${entrada ? "+" : "−"} ${brl(v)}. Lucro no mês: ${brl(x.l)}.`; }
        return entrada ? `Anotado: + ${brl(v)} (${cap(t) || "Entrada"}). Saldo do mês: ${brl(totais().b)}.` : `Anotado: − ${brl(v)} em ${S.tx.at(-1).cat} (${S.tx.at(-1).desc}).` + conselhoGasto(S.tx.at(-1).cat) + (pg ? (pg === "credito" ? ` No crédito: vai para a fatura de ${proxMesN()}.` : "") : pagPergunta(S.tx.at(-1)));
      }
      case "criar_empresa": {
        if (!t) return null; if (empPorNome(t)) return `A empresa ${empPorNome(t).n} já existe.`;
        EMPS().push({ id: uid(), n: cap(t), meta: v > 0 ? v : 0 }); return `Empresa criada: ${cap(t)}${v > 0 ? `, meta de ${brl(v)} por mês` : ""}.`;
      }
      case "meta_empresa": { const e = empPorNome(a.empresa || t); if (!e || !(v > 0)) return null; e.meta = v; return `Meta de ${e.n}: ${brl(v)} por mês.`; }
      case "agendar": {
        if (!t) return null; const hh = horaOk(a.hora), n = agora(), hj = pad(n.getHours()) + ":" + pad(n.getMinutes());
        // toda semana ou todo dia: lembrete que se repete (a agenda guarda um dia só)
        if (a.repetir && (serieDe(a.repetir) || !diasDe(a.repetir, a.data) || diasDe(a.repetir, a.data).length)) return hh ? criarLembrete({ ...a, texto: t, hora: hh }) : `A que horas é ${t}? Ainda não agendei.`;
        const h0 = hh || "09:00", dx = a.data ? dataFutura(a.data) : null; if (a.data && !dx) return `Essa data (${dma(a.data)}) já passou. Que dia é ${t}? Ainda não agendei.`;
        const passou = !dx && h0 <= hj; // sem dia dito e a hora já passou: amanhã
        const ev = { id: uid(), d: dx || (passou ? ymd(addD(n, 1)) : hoje()), h: h0, t: cap(t), ...(a.antes >= 0 && a.antes <= 10080 ? { an: Math.round(a.antes) } : {}) };
        if (S.ev.some((e) => e.d === ev.d && e.h === ev.h && norm(e.t) === norm(ev.t))) return `${ev.t} já está na agenda, ${quando(ev.d).toLowerCase()} às ${ev.h}.`;
        S.ev.push(ev);
        return `Agendado: ${ev.t}, ${quando(ev.d).toLowerCase()} às ${ev.h}.${hh ? "" : " (Sem horário, coloquei 09:00.)"}${ev.an > 0 ? ` Aviso ${antesTxt(ev.an)} antes e na hora.` : ""}${ev.d === hoje() && ev.h <= hj ? " Esse horário já passou hoje, então não vou avisar." : ""}${choque(ev)}`;
      }
      case "desmarcar": { const c = candidatos("ev", t, a.data, horaOk(a.hora)); return c.length ? pedirApagar("ev", c[0]) : `Não achei "${t}" na agenda.`; }
      case "tarefa": { if (!t) return null; const e = a.empresa ? empPorNome(a.empresa) : achaEmp(t); S.tasks.push({ id: uid(), t: cap(t), ok: false, emp: e?.id }); return `Tarefa criada: ${cap(t)}.`; }
      case "concluir_tarefa": { const x = acha(S.tasks.filter((k) => !k.ok), (k) => k.t, t) || S.tasks.find((k) => !k.ok && parecido(k.t, t)); if (!x) return `Não achei a tarefa "${t}".`; x.ok = true; return `Tarefa concluída: ${x.t}. ✅`; }
      case "refeicao": {
        if (!saudeOk()) return DIETA_OFF;
        const k = Math.round(+a.kcal || 0); if (!(k > 0)) return null;
        const ref = ["Café da manhã", "Almoço", "Jantar", "Lanche"].find((r) => r.toLowerCase() === String(a.refeicao || "").toLowerCase()) || refPelaHora();
        S.meals.push({ id: uid(), d, ref, desc: cap(t) || ref, kcal: k, prot: Math.round(+a.proteina || 0) });
        return `Registrado no ${ref.toLowerCase()}: ${cap(t) || ref}, ${k} kcal. Hoje: ${kcalHoje().k} de ${S.metaKcal} kcal.`;
      }
      case "criar_habito": { if (!t) return null; if (S.hab.some((x) => parecido(x.n, t))) return `O hábito "${t}" já existe.`; S.hab.push({ id: uid(), n: cap(t), done: {} }); return `Hábito criado na rotina: ${cap(t)}.`; }
      case "habito_feito": {
        let x = acha(S.hab, (k) => k.n, t) || S.hab.find((k) => parecido(k.n, t)); let novo = false;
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
      case "conta_criar": return criarConta({ ...a, texto: t, valor: v });
      case "conta_paga": { const c = achaConta(t); if (!c) return `Não achei a conta "${t}".`; if (contaSt(c).k === "ok") return `${c.n} já está paga.`; pagar(c); return `${c.n} marcada como paga (${brl(+c.val)}).`; }
      case "receber_criar": return criarReceber({ ...a, texto: t, valor: v });
      case "receber_ok": {
        const r = acha(RECEBER().filter((x) => recSit(S, x).k !== "ok"), (x) => x.n, t) || acha(RECEBER(), (x) => x.n, t); if (!r) return `Não achei "${t}" no que você tem a receber.`;
        if (recSit(S, r).k === "ok") return `${r.n} já está como recebido.`;
        const mk = r.fixo ? (r.ini > hoje().slice(0, 7) ? r.ini : hoje().slice(0, 7)) : r.mes || hoje().slice(0, 7); delete r.duv; r.recebidos = { ...(r.recebidos || {}), [mk]: 1 };
        S.tx.push({ id: uid(), rec: r.id + mk, d: hoje(), desc: r.n, cat: "Outros", val: v > 0 ? v : +r.val, tipo: "entrada" }); ligaBanco(S.tx.at(-1));
        return `${r.n} recebido: + ${brl(v > 0 ? v : +r.val)}. Saldo do mês: ${brl(totais().b)}.`;
      }
      case "meta": {
        if (!t) return null; const pz = a.data ? dataFutura(a.data) : null; if (a.data && !pz) return `Essa data (${dma(a.data)}) já passou. Qual é o prazo da meta "${cap(t)}"? Ainda não gravei.`;
        const ja = METAS().find((m) => !m.feito && norm(m.t) === norm(t)), area = AREAS_META.find((x) => norm(x) === norm(a.categoria || "")) || "";
        if (ja) { if (pz) ja.prazo = pz; if (area) ja.area = area; return `A meta "${ja.t}" já existe${pz ? `; prazo agora é ${dma(pz)}` : ""}.`; }
        METAS().push({ id: uid(), t: cap(t).slice(0, 120), prazo: pz || "", area: area || areaMeta(t), ts: Date.now() });
        return `🎯 Meta criada: ${cap(t).slice(0, 120)}${pz ? `, até ${dma(pz)}. Aviso na véspera e no dia do prazo` : ""}. Está em Projetos e metas.`;
      }
      case "meta_ok": { const m = acha(METAS().filter((x) => !x.feito), (x) => x.t, t); if (!m) return `Não achei a meta "${t}" em aberto.`; m.feito = Date.now(); return `🏆 Meta conquistada: ${m.t}. Foi para o seu Book de conquistas.`; }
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
      case "cartao_vencimento": return faturaVence(a.cartao || t, Math.round(+a.dia || v));
      case "cartao_final": case "pendencia_ignorar": {
        const cs = CREDITOS(), n = norm(a.cartao || ""), c = (n ? cs.find((x) => norm(x.n).includes(n) || n.includes(norm(x.n)) || norm(x.band || "") === n || x.fim === n) : null) || (cs.length === 1 ? cs[0] : null);
        if (!c) return cs.length ? `Qual cartão? ${cs.map((x) => x.n + (x.fim ? " *" + x.fim : "")).join(", ")}.` : "Cadastre o cartão de crédito primeiro (Carteira > Cartões).";
        if (a.tipo === "pendencia_ignorar") { const venc = /venc/i.test(t); c[venc ? "vencNao" : "fimNao"] = 1; return `Tudo bem, não pergunto mais ${venc ? "o vencimento" : "o final"} do ${c.n}.`; }
        const f = String(a.texto || a.valor || "").replace(/[\s.*-]/g, "");
        if (/\d{5,}/.test(f)) return "Por segurança, só os 4 últimos dígitos, nunca o número inteiro.";
        const m = f.match(/^(\d{4})$/) || String(a.texto || "").match(/(?:^|\D)(\d{4})(?:\D|$)/); if (!m) return "Me diga só os 4 últimos dígitos. Ex.: final 1234.";
        c.fim = m[1]; delete c.fimNao; return `Anotado: ${c.n} *${c.fim}.`;
      }
      case "banco_saldo": {
        if (!t || !(v >= 0)) return null; if (/\d{5,}/.test(t)) return "Por segurança, só o nome do banco, nunca agência ou conta.";
        const B = Array.isArray(S.bancos) ? S.bancos : (S.bancos = []), n = norm(t).replace(/^(banco|no|na|do|da) /, "");
        let b = B.find((x) => norm(x.n).includes(n) || n.includes(norm(x.n)));
        if (!b) { b = { id: uid(), n: cap(t).slice(0, 40), saldo: 0, ts: 0, moeda: "BRL", ...(B.length ? {} : { principal: true }) }; B.push(b); }
        b.saldo = Math.round(v * 100) / 100; b.ts = marca(); return `Anotado: ${b.n} com ${brl(b.saldo)} agora.`;
      }
      case "simular": return null; // simulação não grava nada (o /pensar calcula e a IA escreve)
      case "lembrete": return criarLembrete(a);
      case "apagar_lembrete": { const l = candidatos("lembretes", t, "", horaOk(a.hora))[0]; return l ? pedirApagar("lembretes", l) : `Não achei lembrete de "${t}". Escreva *lembretes* para ver a lista.`; }
      case "apagar": return pedirApagarTexto(a.campo || "gasto", t, a.data, horaOk(a.hora));
      case "editar": return editar(a);
      case "perfil": {
        const c = String(a.campo || "").trim(); const P = S.perfil;
        if (c === "pular") { P.pulou = Date.now(); return null; }
        if (c === "nome") { if (!t) return null; S.cfg.nome = cap(t).slice(0, 40); return null; }
        if (c === "renda") { if (v > 0) { P.renda = Math.round(v * 100) / 100; delete P.semRenda; } else P.semRenda = true; return null; }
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

  return { interpretar, rapido, resumo, contexto, aplicar, consultar, autorizarDieta, desligarDieta, evolucao };
}

// ---------- equipe do Torvy: cada assunto tem um responsável (personagens fictícios) ----------
export const EQUIPE = {
  fin: { n: "Torvy", area: "Finanças" },
  rot: { n: "Torvy", area: "Rotina e treino" },
  die: { n: "Torvy", area: "Alimentação" },
  ag: { n: "Torvy", area: "Agenda e projetos" },
};
const DEP_ACAO = { gasto: "fin", receita: "fin", criar_empresa: "fin", meta_empresa: "fin", conta_criar: "fin", conta_paga: "fin", orcamento: "fin", receber_criar: "fin", receber_ok: "fin", cartao_criar: "fin", cartao_saldo: "fin",
  criar_habito: "rot", habito_feito: "rot", peso: "rot", meta_peso: "rot",
  refeicao: "die", meta_kcal: "die",
  agendar: "ag", desmarcar: "ag", tarefa: "ag", concluir_tarefa: "ag", criar_projeto: "ag", projeto_nota: "ag", projeto_status: "ag", projeto_etapa: "ag", projeto_etapa_ok: "ag", projeto_prazo: "ag", lembrete: "ag", meta: "ag", meta_ok: "ag" };
const DEP_AREA = { cartao: "fin", gasto: "fin", lancamento: "fin", entrada: "fin", conta: "fin", contas: "fin", treino: "rot", habito: "rot", rotina: "rot", peso: "rot", refeicao: "die", dieta: "die", compromisso: "ag", agenda: "ag", tarefa: "ag", projeto: "ag", lembrete: "ag" };
const DEP_TEXTO = [
  ["fin", /\b(gast|pagu?ei|paguei|comprei|recebi|sal[aá]rio|dinheiro|saldo|(?<!(?:me|te|nos) )contas?\b|boleto|pix|cart[aã]o|or[cç]amento|empresa|faturei|vendi|investi|reais|r\$|extrato|fatura|parcela|banco|nubank|ita[uú]|bradesco|santander|inter\b|c6|picpay|mercado ?pago|ofx)/i],
  ["rot", /\b(treino|treinar|treinei|academia|muscula[cç]|corrida|correr|h[aá]bito|rotina|peso|exerc[ií]cio|perna|bra[cç]o|cardio)/i],
  ["die", /\b(dieta|caloria|kcal|prote[ií]na|refei[cç]|comi\b|almocei|jantei|lanchei|caf[eé] da manh[ãa]|carboidrato|card[aá]pio|nutri)/i],
  ["ag", /\b(agenda|reuni[aã]o|compromisso|marcar|desmarc|amanh[aã] [àa]s|tarefa|projeto|prazo|lembr)/i],
];
// Quem responde: pela maioria das ações; sem ações, pelo assunto do texto. null = o Torvy responde como equipe.
export function departamento(texto, acoes = []) {
  const n = {};
  for (const a of acoes || []) {
    let d = DEP_ACAO[a?.tipo] || DEP_AREA[String(a?.categoria || a?.campo || "").toLowerCase()] || null;
    if (a?.tipo === "nota") d = /dieta/i.test(a.titulo || "") ? "die" : /treino|rotina/i.test(a.titulo || "") ? "rot" : null;
    if (d) n[d] = (n[d] || 0) + 1;
  }
  const top = Object.entries(n).sort((a, b) => b[1] - a[1]);
  if (top.length && (top.length === 1 || top[0][1] > top[1][1])) return top[0][0];
  if (top.length > 1) return null; // vários assuntos na mesma mensagem: responde o Torvy
  for (const [d, re] of DEP_TEXTO) if (re.test(String(texto || ""))) return d;
  return null;
}
export const assinatura = (d) => (d && EQUIPE[d] ? `*${EQUIPE[d].n} · ${EQUIPE[d].area}*\n` : "");
