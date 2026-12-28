// Página E-mail: caixa do Outlook dentro do Torvy (ler, buscar, escrever, responder, modelos, organizar e pedir à IA).
// Carregada só quando a pessoa abre a página. Os e-mails ficam só na memória desta tela: nada vai para o aparelho nem para o banco do Torvy.
// O index.html passa as ferramentas do app em iniciar(app).
let A = null, cx = null; // app e o elemento da página
const $ = (s, r = cx) => r.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ic = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const IC = {
  atualiza: '<path d="M20 11a8 8 0 1 0-2.3 6.3M20 5v6h-6"/>', sel: '<path d="m4 7 2 2 3-4M4 17l2 2 3-4M13 7h7M13 17h7"/>', conta: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', busca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  resp: '<path d="M9 7 4 12l5 5M4 12h10a6 6 0 0 1 6 6"/>', todos: '<path d="M12 7l-5 5 5 5M7 7l-5 5 5 5M7 12h9a5 5 0 0 1 5 5v1"/>', enc: '<path d="m15 7 5 5-5 5M20 12H10a6 6 0 0 0-6 6"/>', arq: '<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v10h14V9M10 13h4"/>', lixo: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  pasta: '<path d="M3 6h6l2 2h10v11H3z"/>', env: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>', sinal: '<path d="M6 21V4h11l-2 4 2 4H6"/>', spam: '<circle cx="12" cy="12" r="9"/><path d="m6 6 12 12"/>', clipe: '<path d="m20 11-8.5 8.5a5 5 0 0 1-7-7L13 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L14 7"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', ia: '<path d="M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>', mod: '<path d="M6 3h9l4 4v14H6zM9 11h7M9 15h7"/>',
};
const FIXAS = [["inbox", "Entrada"], ["drafts", "Rascunhos"], ["sentitems", "Enviados"], ["archive", "Arquivo"], ["junkemail", "Lixo eletrônico"], ["deleteditems", "Excluídos"]];
const FILTROS = [["tudo", "Tudo"], ["nl", "Não lidos"], ["pessoas", "Pessoas"], ["contas", "Contas e bancos"], ["compras", "Compras"], ["promo", "Promoções"], ["avisos", "Avisos"]];
const E0 = () => ({ contas: null, pronto: true, conta: "", pasta: "inbox", pastaN: "Entrada", filtro: "tudo", busca: "", msgs: [], mais: null, pastas: null, sel: null, plano: null, pedido: 0, carregando: false, erro: "", religar: "" });
let E = E0(), aberto = null, comp = null, ultima = 0;

const api = async (caminho, corpo) => {
  let r; try { r = await A.srvReq("/email/" + caminho, corpo === undefined ? {} : { method: "POST", body: JSON.stringify(corpo) }); } catch (e) { if (e.auth) esquecer(); throw e; }
  if (!r) throw new Error("Entre na sua conta do Torvy para usar o e-mail.");
  if (r.st !== 200) throw Object.assign(new Error(r.j?.erro || "Não deu certo."), { j: r.j });
  return r.j;
};
const falha = (e) => (e?.message === "Failed to fetch" || e?.message === "Load failed" || /NetworkError/i.test(e?.message || "") ? "Sem internet. Confira a conexão e tente de novo." : /Caminho inválido/.test(e?.message || "") ? "O servidor do Torvy ainda está na versão antiga. Cole o código novo no Cloudflare e toque em Implantar." : e?.message || "Não deu certo.");
const contaDe = (id) => (E.contas || []).find((c) => c.id === id);
const nome = (p) => p?.n || p?.e || "(sem remetente)";
const naEnviados = () => ["sentitems", "drafts"].includes(E.pasta);
const dataCurta = (ts) => { if (!ts) return ""; const d = new Date(ts), h = new Date(); return d.toDateString() === h.toDateString() ? d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("pt-BR", d.getFullYear() === h.getFullYear() ? { day: "2-digit", month: "2-digit" } : { day: "2-digit", month: "2-digit", year: "2-digit" }); };
const tam = (n) => (n > 1048576 ? (n / 1048576).toFixed(1).replace(".", ",") + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");

// Separa por assunto no próprio aparelho, sem IA (usa só remetente e assunto)
export function categoria(m) {
  const de = (m.de?.n + " " + m.de?.e).toLowerCase(), as = String(m.assunto || "").toLowerCase();
  if (/% ?(de )?(off|desconto)|\boff\b|oferta|promo[cç]|cupom|desconto|liquida|black friday|newsletter|imperd[ií]vel|frete gr[aá]tis|cashback|[uú]ltimas horas|sorteio/.test(as) || /newsletter|marketing|promo|ofertas|\bnews\b|mkt|campanha/.test(de)) return "promo";
  if (/fatura|boleto|vencimento|\bvence\b|\bpix\b|pagamento|comprovante|cobran[cç]a|nota fiscal|nf-?e\b|extrato|parcela|imposto|\bdas\b|empr[eé]stimo|cart[aã]o/.test(as) || /ita[uú]|nubank|bradesco|santander|\bcaixa\b|bancodobrasil|\bbb\.com|banco|\binter\b|\bc6\b|mercadopago|mercado pago|picpay|magalupay|serasa|receita\.|gov\.br|pagseguro|pagbank|cora\b/.test(de)) return "contas";
  if (/pedido|entrega|rastre|sua compra|encomenda|saiu para|foi enviad|devolu[cç]/.test(as) || /mercadolivre|mercado livre|amazon|shopee|magazineluiza|magalu|correios|aliexpress|ifood|shein/.test(de)) return "compras";
  if (/no-?_?reply|n[aã]o-?_?responda|notifica|notification|mailer|alerta|automatic|suporte@|support@|contato@|info@|team@|equipe|account|security|noreply/.test(de)) return "avisos";
  return "pessoas";
}
const visiveis = () => E.msgs.filter((m) => (E.filtro === "tudo" ? true : E.filtro === "nl" ? !m.lido : categoria(m) === E.filtro));

// ---------------- página ----------------
export async function iniciar(app, el) { A = app; cx = el; if (!cx.dataset.pronto) { cx.dataset.pronto = "1"; liga(); } await abrir(); }
export async function abrir() {
  if (E.contas?.length) { desenha(); if (Date.now() - ultima > 60000) carrega(true); return; }
  if (!A.logado()) { cx.innerHTML = `<div class="card mlCasa"><h3>Entre na sua conta</h3><p class="mut">A caixa de e-mail funciona com a sua conta do Torvy aberta.</p></div>`; return; }
  cx.innerHTML = '<p class="mlVazio" role="status">Abrindo sua caixa…</p>';
  try { const r = await api("contas"); E.contas = r.contas; E.pronto = r.pronto; } catch (e) { cx.innerHTML = `<p class="mlErro" role="alert">${esc(falha(e))}<br><button type="button" class="btn ghost" data-ml="tentar">Tentar de novo</button></p>`; return; }
  marcaTem(); desenha(); if (E.contas.length) carrega();
}
// Sair da conta ou trocar de pessoa: esquece tudo o que está na tela
export function esquecer() { E = E0(); aberto = null; comp = null; pilha.length = 0; for (const f of document.querySelectorAll(".mlF")) f.remove(); document.body.classList.remove("ntfAberta"); A?.trava(false); if (cx) { cx.innerHTML = ""; cx.classList.remove("mlCheio"); } A?.contador(0); }
const marcaTem = () => { try { E.contas?.length ? localStorage.setItem("torvy-mail", "1") : localStorage.removeItem("torvy-mail"); } catch {} };

// Volta do site da Microsoft: confirma com a sessão desta pessoa
export async function concluir(p) {
  // Sem conta ainda: o motivo aparece em cima do botão, para não tampar nada
  const conta = (m) => { if (E.contas && !E.contas.length) { E.erro = m; desenha(); } else A.aviso(m); };
  if (p.erro) { conta(p.erro === "recusou" ? "Você cancelou no site da Microsoft. Nada foi ligado." : "A Microsoft não liberou o acesso. Tente de novo."); return; }
  A.aviso("Ligando o seu e-mail…");
  try { const r = await api("concluir", { st: p.st, cod: p.cod }); E = E0(); await abrir(); A.aviso("Pronto: " + r.conta.email + " ligado."); }
  catch (e) { conta(falha(e)); }
}
async function ligarConta(email) {
  try { const r = await api("ligar", { volta: location.origin + location.pathname, ...(email ? { email } : {}) }); if (!/^https:\/\/login\.microsoftonline\.com\//.test(r.url)) throw new Error("Endereço inesperado."); await new Promise((ok) => setTimeout(ok, 700)); location.href = r.url; } // a espera deixa o app terminar de salvar (assinatura, modelos)
  catch (e) { A.aviso(falha(e)); }
}

function desenha() {
  cx.classList.toggle("mlCheio", !!E.contas.length);
  if (!E.contas.length) {
    cx.innerHTML = `${E.erro ? `<p class="mlErro" role="alert">${esc(E.erro)}</p>` : ""}<div class="card mlCasa"><h3>Ligue o seu Outlook</h3><p>Leia, escreva, responda e organize os seus e-mails sem sair do Torvy. Serve para Hotmail, Outlook.com e Microsoft 365, com mais de uma conta.</p>
      <ul><li>Você entra no site da Microsoft. O Torvy <b>nunca vê a sua senha</b>.</li><li>Os e-mails continuam no Outlook. O Torvy <b>não guarda cópia</b>.</li><li>A IA só lê um e-mail quando você pede, e nada é excluído sem a sua confirmação.</li><li>Dá para desligar quando quiser.</li></ul>
      ${E.pronto ? '<button type="button" class="btn" data-ml="ligar">Ligar minha conta</button>' : `<p class="aviso">${A.dono() ? "Falta o cadastro na Microsoft: crie OUTLOOK_ID e OUTLOOK_SEGREDO no Cloudflare e toque em Implantar." : "Esta função ainda não foi liberada. Fale com quem convidou você."}</p>`}</div>`;
    return;
  }
  cx.innerHTML = `<div class="mlTop"><select data-mlsel="conta" aria-label="Conta de e-mail"></select><select class="mlPasta" data-mlsel="pasta" aria-label="Pasta"></select><select class="mlFilS" data-mlsel="filtro" aria-label="Filtrar e-mails"></select>
      <button type="button" class="mlIc" data-ml="atualiza" aria-label="Atualizar" title="Atualizar">${ic(IC.atualiza)}</button><button type="button" class="mlIc" data-ml="selecionar" aria-pressed="false" aria-label="Selecionar vários" title="Selecionar vários">${ic(IC.sel)}</button><button type="button" class="mlIc" data-ml="contas" aria-label="Contas ligadas" title="Contas ligadas">${ic(IC.conta)}</button></div>
    <form class="mlBusca" data-mlf="busca" role="search"><input type="search" name="q" placeholder="Buscar nos e-mails" aria-label="Buscar nos e-mails" value="${esc(E.busca)}" maxlength="120" enterkeyhint="search"><button class="mlIc" aria-label="Buscar">${ic(IC.busca)}</button></form>
    <form class="mlIA" data-mlf="ia"><input name="q" placeholder="Peça ao Torvy: junte as promoções numa pasta" aria-label="Pedir ao Torvy sobre estes e-mails" maxlength="1000" autocomplete="off" enterkeyhint="send"><button class="btn">Pedir</button></form>
    <div class="mlRes" data-r="plano" aria-live="polite" hidden></div>
    <div class="ntfFil" data-r="filtros" aria-label="Filtrar e-mails"></div>
    <div class="mlErro" data-r="erro" role="alert" hidden></div>
    <div class="mlCorpo lig"><nav class="mlLado" data-r="lado" aria-label="Pastas"></nav><div><div class="mlSel" data-r="sel" hidden></div><ul class="mlL" data-r="lista" aria-live="polite"></ul><div data-r="pe"></div></div></div>`;
  pintaPastas(); pinta(); pintaPlano();
}
function pintaPastas() {
  const c = $('[data-mlsel="conta"]'); if (!c) return;
  c.innerHTML = (E.contas.length > 1 ? `<option value="">Todas as contas</option>` : "") + E.contas.map((x) => `<option value="${x.id}">${esc(x.email)}${x.religar ? " (entrar de novo)" : ""}</option>`).join("");
  if (E.contas.length === 1) E.conta = E.contas[0].id; c.value = E.conta;
  const f = E.pastas?.fixas || FIXAS.map(([id, n]) => ({ id, n, nl: 0 })), m = E.conta ? E.pastas?.minhas?.[E.conta] || [] : [], num = (x) => (x.nl ? ` (${x.nl})` : "");
  $('[data-mlsel="pasta"]').innerHTML = f.map((x) => `<option value="${esc(x.id)}">${esc(x.n)}${num(x)}</option>`).join("") + (m.length ? `<optgroup label="Suas pastas">${m.map((x) => `<option value="${esc(x.id)}">${esc(x.n)}${num(x)}</option>`).join("")}</optgroup>` : "");
  $('[data-mlsel="pasta"]').value = E.pasta;
  const b = (x) => `<button type="button" data-mlpasta="${esc(x.id)}" aria-current="${x.id === E.pasta}"><span>${esc(x.n)}</span>${x.nl ? `<b>${x.nl}</b>` : ""}</button>`;
  $('[data-r="lado"]').innerHTML = f.map(b).join("") + (m.length ? "<p>Suas pastas</p>" + m.map(b).join("") : E.contas.length > 1 && !E.conta ? "<p>Escolha uma conta para ver as suas pastas.</p>" : "");
  A.contador(f.find((x) => x.id === "inbox")?.nl || 0);
}
function pinta() {
  const L = $('[data-r="lista"]'); if (!L) return;
  $('[data-r="filtros"]').innerHTML = FILTROS.map(([k, n]) => `<button type="button" data-mlfil="${k}" aria-pressed="${k === E.filtro}">${n}</button>`).join("");
  $('[data-mlsel="filtro"]').innerHTML = FILTROS.map(([k, n]) => `<option value="${k}"${k === E.filtro ? " selected" : ""}>${k === "tudo" ? "Todos os assuntos" : n}</option>`).join("");
  const er = $('[data-r="erro"]'); er.hidden = !E.erro; er.innerHTML = E.erro ? esc(E.erro) + (E.religar ? `<br><button type="button" class="btn" data-ml="religar">Entrar de novo na Microsoft</button>` : "") : "";
  const l = visiveis(), S = E.sel;
  L.innerHTML = l.map((m) => { const q = naEnviados() ? m.para[0] || { n: "(sem destinatário)" } : m.de, n = nome(q);
    return `<li class="mlR${m.lido ? "" : " mlNl"}">${S ? `<input type="checkbox" data-mlck="${esc(m.id)}" aria-label="Selecionar ${esc(m.assunto || n)}"${S.has(m.id) ? " checked" : ""}>` : ""}<button type="button" class="mlMsg" data-mlabre="${esc(m.id)}"><span class="mlAv" aria-hidden="true">${esc((n.match(/[\p{L}\d]/u) || ["?"])[0].toUpperCase())}</span><span class="mlDe">${m.lido ? "" : '<span class="lkRot">Não lido. </span>'}${naEnviados() ? "Para " : ""}${esc(n)}</span><span class="mlQ">${m.sinal ? ic(IC.sinal) : ""}${m.anexo ? ic(IC.clipe) : ""}${esc(dataCurta(m.ts))}</span><span class="mlAs">${m.alta ? "Importante: " : ""}${esc(m.assunto || "(sem assunto)")}</span><span class="mlPv">${esc(m.previa || "")}</span>${!E.conta && E.contas.length > 1 ? `<span class="mlCx">${esc(contaDe(m.conta)?.email || "")}</span>` : ""}</button></li>`; }).join("")
    || `<li class="mlVazio">${E.carregando ? "Buscando seus e-mails…" : E.erro ? "" : E.busca ? "Nada encontrado para essa busca." : E.filtro !== "tudo" && E.msgs.length ? "Nada neste filtro entre os e-mails carregados." : "Nenhum e-mail aqui."}</li>`;
  $('[data-r="pe"]').innerHTML = E.mais ? `<button type="button" class="btn ghost mlMais" data-ml="mais"${E.carregando ? " disabled" : ""}>${E.carregando ? "Buscando…" : "Carregar mais"}</button>` : "";
  const g = $('[data-ml="atualiza"]'); g.firstElementChild.classList.toggle("mlGira", E.carregando); g.disabled = E.carregando;
  $('[data-ml="selecionar"]').setAttribute("aria-pressed", !!S);
  const b = $('[data-r="sel"]'); b.hidden = !S;
  if (S) { const n = S.size, d = n ? "" : " disabled", a = (k, i, t, c = "") => `<button type="button" class="mlAc ${c}" data-mlop="${k}"${d}>${ic(i)}${t}</button>`;
    b.innerHTML = `<b>${n ? n + (n === 1 ? " escolhido" : " escolhidos") : "Escolha os e-mails"}</b><button type="button" class="mlAc" data-ml="selTudo">${l.length && l.every((m) => S.has(m.id)) ? "Limpar" : "Todos"}</button>${a("lido", IC.env, "Lido")}${a("arquivar", IC.arq, "Arquivar")}${a("mover", IC.pasta, "Mover")}${E.pasta === "deleteditems" ? a("apagar", IC.lixo, "Apagar de vez", "per") : a("excluir", IC.lixo, "Excluir", "per")}`; }
}
async function carrega(quieto) {
  const n = ++E.pedido, q = { conta: E.conta, pasta: E.pasta, busca: E.busca, naoLidos: E.filtro === "nl" };
  E.carregando = true; if (!quieto) { E.msgs = []; E.mais = null; } E.erro = ""; E.religar = ""; pinta();
  const pa = api("pastas", { conta: E.conta }).then((r) => { if (n === E.pedido) { E.pastas = r; pintaPastas(); } }).catch(() => {});
  try {
    const r = await api("lista", q); if (n !== E.pedido) return;
    E.msgs = r.msgs; E.mais = r.mais; ultima = Date.now(); if (E.sel) E.sel = new Set([...E.sel].filter((i) => r.msgs.some((m) => m.id === i)));
    const velha = E.contas.find((c) => c.religar); E.erro = (r.avisos || []).join(" ") || (velha && !E.conta ? `Entre de novo na conta ${velha.email} para ver os e-mails dela.` : ""); if (velha && !E.conta) E.religar = velha.id;
  } catch (e) { if (n !== E.pedido) return; E.erro = falha(e); if (e.j?.religar) { E.religar = e.j.conta || E.conta; const c = contaDe(E.religar); if (c) c.religar = true; } }
  E.carregando = false; pinta(); await pa;
}
async function carregaMais() {
  if (!E.mais || E.carregando) return; const n = E.pedido; E.carregando = true; pinta();
  try { const r = await api("lista", { conta: E.conta, pasta: E.pasta, busca: E.busca, naoLidos: E.filtro === "nl", depois: E.mais }); if (n !== E.pedido) return; const v = new Set(E.msgs.map((m) => m.id)); E.msgs = [...E.msgs, ...r.msgs.filter((m) => !v.has(m.id))].sort((a, b) => b.ts - a.ts); E.mais = r.mais; }
  catch (e) { if (n !== E.pedido) return; A.aviso(falha(e)); }
  E.carregando = false; pinta();
}

// ---------------- organizar ----------------
const NOMES = { arquivar: "Arquivado", excluir: "Movido para Excluídos", mover: "Movido", spam: "Marcado como lixo eletrônico", lido: "Marcado como lido", naolido: "Marcado como não lido", sinal: "Sinalizado", semsinal: "Sinal retirado", apagar: "Apagado de vez" };
const some = (op) => ["arquivar", "excluir", "mover", "spam", "apagar"].includes(op);
// msgs: [{id, conta}]. Agrupa por conta, manda em blocos e oferece Desfazer no que dá para desfazer.
async function faz(op, msgs, extra = {}, { semDesfazer, origem = E.pasta, calado } = {}) {
  const por = new Map(); for (const m of msgs) por.set(m.conta, [...(por.get(m.conta) || []), m.id]);
  const feitos = []; let falhas = 0, erro = null;
  for (const [conta, ids] of por) for (let i = 0; i < ids.length; i += 100) {
    const p = op === "mover" && extra.ids?.[conta] ? { pasta: extra.ids[conta] } : op === "mover" && extra.pastaNome ? { pastaNome: extra.pastaNome } : extra.pasta ? { pasta: extra.pasta } : {};
    try { const r = await api("mexer", { conta, op, ids: ids.slice(i, i + 100), ...p }); feitos.push(...r.feitos.map((f) => ({ ...f, conta }))); falhas += r.falhas; } catch (e) { erro = e; falhas += Math.min(100, ids.length - i); }
  }
  const ok = new Set(feitos.map((f) => f.id));
  if (some(op)) { E.msgs = E.msgs.filter((m) => !ok.has(m.id)); if (E.sel) for (const i of ok) E.sel.delete(i); }
  else for (const m of E.msgs) if (ok.has(m.id)) { if (op === "lido") m.lido = true; if (op === "naolido") m.lido = false; if (op === "sinal") m.sinal = true; if (op === "semsinal") m.sinal = false; }
  if ($('[data-r="lista"]')) pinta();
  api("pastas", { conta: E.conta }).then((r) => { E.pastas = r; pintaPastas(); }).catch(() => {});
  if (!feitos.length) { if (!calado) A.aviso(falha(erro)); return { feitos, falhas }; }
  const txt = NOMES[op] + (feitos.length > 1 ? `: ${feitos.length} e-mails` : "") + (falhas ? `. ${falhas} não deram certo` : "") + ".";
  if (!calado) { if (some(op) && op !== "apagar" && !semDesfazer) A.desfazer(txt, async () => { await faz("mover", feitos.map((f) => ({ id: f.novo, conta: f.conta })), { pasta: origem }, { semDesfazer: true, calado: true }); carrega(true); }); else A.aviso(txt); }
  return { feitos, falhas };
}
async function pedeOp(op, msgs, depois) {
  if (!msgs.length) return;
  const n = msgs.length, um = n === 1 ? `"${(msgs[0].assunto || "sem assunto").slice(0, 60)}"` : n + " e-mails";
  if (op === "excluir" && !(await A.confirma(`Excluir ${um}? Vai para a pasta Excluídos do Outlook.`, "Excluir"))) return;
  if (op === "apagar" && !(await A.confirma(`Apagar ${um} de vez? Não dá para recuperar.`, "Apagar de vez"))) return;
  if (op === "mover") { escolhePasta(msgs, depois); return; }
  depois?.(); await faz(op, msgs);
}
async function escolhePasta(msgs, depois) {
  const conta = msgs[0].conta, misto = msgs.some((m) => m.conta !== conta), f = folha("mlPas", "Mover para", '<div data-r="ps"><p class="mut">Buscando as pastas…</p></div>', { estreita: true });
  let r = null; if (!misto) { try { r = E.pastas?.minhas?.[conta] ? E.pastas : await api("pastas", { conta }); } catch (e) { A.aviso(falha(e)); } }
  const l = [...FIXAS.filter(([id]) => !["drafts", "sentitems", "deleteditems"].includes(id) && id !== E.pasta).map(([id, n]) => ({ id, n })), ...(r?.minhas?.[conta] || []).filter((p) => p.id !== E.pasta)];
  const d = f.querySelector('[data-r="ps"]'); if (!d) return;
  d.innerHTML = `<div class="mlMod" style="margin-top:14px">${l.map((p, i) => `<div><button type="button" data-i="${i}">${esc(p.n)}</button></div>`).join("")}</div><form class="mlIA" style="margin-top:12px"><input name="n" placeholder="Ou crie uma pasta nova" aria-label="Nome da pasta nova" maxlength="60"><button class="btn">Criar e mover</button></form>`;
  const vai = async (extra) => { await fecha("mlPas"); depois?.(); faz("mover", msgs, extra); };
  d.addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (b) vai({ pasta: l[+b.dataset.i].id }); });
  d.querySelector("form").addEventListener("submit", (e) => { e.preventDefault(); const n = e.target.n.value.trim(); if (n) vai({ pastaNome: n }); });
}

// ---------------- pedir ao Torvy ----------------
// Primeira vez: explica o que vai para a IA (LGPD) e guarda o aceite em Ajustes da conta
function iaLiberada() {
  const c = A.cfg(); if (c.mailIA) return Promise.resolve(true);
  return new Promise((res) => {
    const f = folha("mlLgpd", "Antes de usar a IA no e-mail", `<div class="mlTx" style="white-space:normal"><p>Para atender o seu pedido, o Torvy manda para a IA (Anthropic, a mesma das conversas):</p><ul><li><b>Pedido sobre a lista:</b> remetente, assunto e o começo do texto dos e-mails mais recentes da pasta aberta (até 80).</li><li><b>Resumir ou responder:</b> o texto do e-mail aberto, sem os anexos.</li></ul><p>Isso só acontece quando você toca em Pedir, Resumir ou Sugerir resposta. O Torvy não guarda o conteúdo. E-mails têm dados de outras pessoas: use com cuidado.</p></div><div class="mlFim"><button type="button" class="btn" data-sim>Entendi, pode usar</button><button type="button" class="btn ghost" data-nao>Agora não</button></div>`, { estreita: true, aoFechar: () => res(!!A.cfg().mailIA) });
    f.addEventListener("click", (e) => { if (e.target.closest("[data-sim]")) { A.cfg().mailIA = Date.now(); A.save(); fecha("mlLgpd"); } else if (e.target.closest("[data-nao]")) fecha("mlLgpd"); });
  });
}
async function pedeIA(pedido) {
  if (!(await iaLiberada())) return;
  E.plano = { carregando: true, pedido }; pintaPlano(); const meu = E.plano;
  try { const r = await api("ia", { modo: "lista", pedido, conta: E.conta, pasta: E.pasta, pastaNome: E.pastaN, busca: E.busca, naoLidos: E.filtro === "nl" }); if (E.plano !== meu) return; E.plano = { ...r, pasta: E.pasta }; }
  catch (e) { if (E.plano !== meu) return; E.plano = { resposta: falha(e), acoes: [], mostrar: [] }; }
  pintaPlano();
}
const VERBO = (a, n) => ({ mover: `Mover ${n} para "${a.pasta}"`, excluir: `Excluir ${n} (vai para Excluídos)`, arquivar: `Arquivar ${n}`, spam: `Marcar ${n} como lixo eletrônico`, lido: `Marcar ${n} como lido`, naolido: `Marcar ${n} como não lido`, sinal: `Sinalizar ${n}` })[a.op];
function pintaPlano() {
  const d = $('[data-r="plano"]'); if (!d) return; const P = E.plano; d.hidden = !P; if (!P) { d.innerHTML = ""; return; }
  if (P.carregando) { d.innerHTML = `<p class="mut">Lendo os e-mails desta pasta…</p>`; return; }
  const li = (m) => `<b>${esc(nome(m.de))}</b>${esc(m.assunto || "(sem assunto)")} <span class="mut">${esc(dataCurta(m.ts))}</span>`;
  d.innerHTML = `<p>${esc(P.resposta || (P.acoes.length ? "Confira o que vou fazer:" : "Pronto."))}</p>${P.acoes.map((a, i) => `<details${P.acoes.length === 1 ? " open" : ""}><summary><span data-tit="${i}">${esc(VERBO(a, a.msgs.length))}</span></summary>${a.msgs.map((m, j) => `<label><input type="checkbox" checked data-ac="${i}" data-m="${j}"><span>${li(m)}</span></label>`).join("")}</details>`).join("")}
    ${!P.acoes.length ? P.mostrar.map((m, i) => `<button type="button" class="mlVer" data-mlver="${i}">${li(m)}</button>`).join("") : ""}
    <div class="mlBts">${P.acoes.length ? '<button type="button" class="btn" data-ml="planoSim">Confirmar</button>' : ""}<button type="button" class="btn ghost" data-ml="planoNao">${P.acoes.length ? "Cancelar" : "Fechar"}</button></div>`;
}
async function fazPlano(bt) {
  const P = E.plano; if (!P || P.fazendo) return; P.fazendo = true; bt.disabled = true; bt.textContent = "Organizando…";
  const esc_ = P.acoes.map((a, i) => ({ ...a, msgs: a.msgs.filter((_, j) => cx.querySelector(`[data-ac="${i}"][data-m="${j}"]`)?.checked) })).filter((a) => a.msgs.length);
  const volta = []; let feitos = 0, falhas = 0;
  for (const a of esc_) { const r = await faz(a.op, a.msgs, a.op === "mover" ? { pastaNome: a.pasta, ids: a.ids } : {}, { calado: true }); feitos += r.feitos.length; falhas += r.falhas; if (some(a.op)) volta.push(...r.feitos); }
  if (E.plano === P) { E.plano = null; pintaPlano(); }
  const t = !esc_.length ? "Nada escolhido." : `${feitos} ${feitos === 1 ? "e-mail organizado" : "e-mails organizados"}${falhas ? `, ${falhas} não deram certo` : ""}.`;
  if (volta.length) A.desfazer(t, async () => { await faz("mover", volta.map((f) => ({ id: f.novo, conta: f.conta })), { pasta: P.pasta }, { semDesfazer: true, calado: true }); carrega(true); }); else A.aviso(t);
}

// ---------------- folhas (abrem por cima da página) ----------------
const pilha = []; let ignoraVolta = 0;
function folha(id, titulo, html, { aoFechar, estreita, antes } = {}) {
  document.getElementById(id)?.remove();
  const d = document.createElement("div"); d.id = id; d.className = "ntfAb mlF"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", titulo);
  d.innerHTML = `<div class="ntfAbBox"${estreita ? ' style="width:min(560px,100%)"' : ""}><div class="ntfAbTop"><h3>${esc(titulo)}</h3><button type="button" class="ntfAbX" data-fechaf aria-label="Fechar">${ic(IC.x)}</button></div>${html}</div>`;
  const app = document.querySelector("#app"), abaixo = pilha[pilha.length - 1];
  const it = { id, d, aoFechar, antes, foco: document.activeElement }; pilha.push(it);
  if (abaixo) abaixo.d.inert = true; else { it.app = app.inert; app.inert = true; document.body.classList.add("ntfAberta"); }
  document.body.appendChild(d);
  d.addEventListener("click", (e) => { if (e.target.closest("[data-fechaf]")) fecha(id); });
  d.addEventListener("keydown", (e) => { if (e.key !== "Escape") { e.stopPropagation(); if (e.key === "Tab") prende(e, d); } });
  try { history.pushState({ ml: id }, "", location.href); } catch {}
  if (!abaixo) A.trava(true); // depois do pushState, para o navegador guardar o ponto certo da lista
  setTimeout(() => d.querySelector("[data-foco],[data-fechaf]")?.focus(), 30);
  return d;
}
function prende(e, d) { const l = [...d.querySelectorAll("button,input,select,textarea,a[href],summary")].filter((x) => !x.disabled && x.offsetParent); if (!l.length) return; const p = l[0], u = l[l.length - 1]; if (e.shiftKey && document.activeElement === p) { e.preventDefault(); u.focus(); } else if (!e.shiftKey && document.activeElement === u) { e.preventDefault(); p.focus(); } }
// "antes" pode segurar o fechamento (texto não enviado). O botão Voltar do Android fecha a folha de cima.
async function fecha(id, { voltou, forca } = {}) {
  const i = pilha.findIndex((x) => x.id === id); if (i < 0) return true; const it = pilha[i];
  if (!forca && it.antes && !(await it.antes())) { if (voltou) try { history.pushState({ ml: id }, "", location.href); } catch {} return false; }
  if (pilha[i] !== it) return true;
  pilha.splice(i, 1); it.d.remove();
  const ab = pilha[pilha.length - 1]; if (ab) ab.d.inert = false; else { document.querySelector("#app").inert = it.app; document.body.classList.remove("ntfAberta"); A.trava(false); }
  it.aoFechar?.(); if (it.foco?.isConnected) it.foco.focus({ preventScroll: true });
  if (!voltou && history.state?.ml === id) { ignoraVolta++; const n = ignoraVolta; await new Promise((ok) => { addEventListener("popstate", ok, { once: true }); setTimeout(() => { if (ignoraVolta === n && history.state?.ml === id) ignoraVolta--; ok(); }, 400); history.back(); }); }
  return true;
}

// ---------------- ler ----------------
// Mostra o e-mail num quadro isolado: sem scripts, sem formulários e, por padrão, sem baixar imagens de fora
// (elas avisam o remetente que você abriu). É a mesma ideia do "Baixar imagens" do Outlook.
export function limpaHtml(html, comImagens) {
  const doc = new DOMParser().parseFromString(html, "text/html"); let fora = 0;
  doc.querySelectorAll("script,meta,base,link,iframe,frame,object,embed,applet,noscript,template,svg script,portal").forEach((x) => x.remove());
  doc.querySelectorAll("form").forEach((f) => f.replaceWith(...f.childNodes)); doc.querySelectorAll("input,button,select,textarea,video,audio,source").forEach((x) => x.remove());
  const seguro = (u) => /^(https?:|mailto:|tel:)/i.test(String(u).replace(/[\u0000-\u0020]/g, ""));
  for (const x of doc.querySelectorAll("*")) {
    for (const a of [...x.attributes]) { const n = a.name.toLowerCase(); if (n.startsWith("on") || ["srcset", "ping", "formaction", "autofocus", "id", "xlink:href"].includes(n)) x.removeAttribute(a.name); if (n === "style" && /url\(\s*['"]?\s*https?:/i.test(a.value)) fora++; if (n === "background" && /^https?:/i.test(a.value)) fora++; }
    if (x.hasAttribute("href")) { if (!seguro(x.getAttribute("href"))) x.removeAttribute("href"); else { x.setAttribute("target", "_blank"); x.setAttribute("rel", "noopener noreferrer nofollow"); } }
    if (x.tagName === "IMG") { const s = x.getAttribute("src") || ""; if (/^https?:/i.test(s)) { fora++; if (!comImagens) { x.removeAttribute("src"); if (!x.getAttribute("alt")) x.remove(); } } else if (!/^data:image\/(png|jpe?g|gif|webp);/i.test(s)) x.removeAttribute("src"); }
  }
  const est = [...doc.querySelectorAll("style")].map((s) => { const t = s.textContent; if (/url\(\s*['"]?\s*https?:/i.test(t)) fora++; s.remove(); return t.replace(/@import[^;]*;/gi, "").replace(/<\//g, ""); }).join("\n");
  const b = doc.body, at = ["style", "bgcolor", "class", "dir"].map((n) => (b.hasAttribute(n) ? `${n}="${esc(b.getAttribute(n))}"` : "")).join(" ");
  return { fora, doc: `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:${comImagens ? " https:" : ""}; style-src 'unsafe-inline'"><meta name="referrer" content="no-referrer"><style>html{color-scheme:light}body{background:#fff;color:#1f1d1a;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:15px;line-height:1.45}</style><style>${est}</style><style>body{margin:0!important;padding:12px!important;overflow-wrap:anywhere;height:auto!important;min-height:0!important}img{max-width:100%!important;height:auto!important}pre{white-space:pre-wrap}</style></head><body ${at}>${b.innerHTML}</body></html>` };
}
function quadro(f, html, comImagens) {
  const r = limpaHtml(html, comImagens), q = document.createElement("iframe"); q.className = "mlQd"; q.title = "Texto do e-mail"; q.setAttribute("sandbox", "allow-same-origin allow-popups allow-popups-to-escape-sandbox"); q.setAttribute("referrerpolicy", "no-referrer");
  const mede = () => { const d = q.contentDocument, b = d?.body; if (!b) return; b.style.zoom = ""; const larg = q.clientWidth, cheio = Math.max(b.scrollWidth, d.documentElement.scrollWidth); if (larg && cheio > larg + 2) b.style.zoom = Math.max(0.45, larg / cheio); q.style.height = "0"; q.style.height = Math.min(30000, Math.ceil(d.documentElement.scrollHeight) + 4) + "px"; };
  q.addEventListener("load", () => { const d = q.contentDocument; if (!d) return; mede(); d.querySelectorAll("img").forEach((i) => i.addEventListener("load", mede)); setTimeout(mede, 400); d.addEventListener("click", cliqueLink); d.addEventListener("keydown", (e) => { if (e.key === "Escape") { const t = pilha[pilha.length - 1]; if (t) fecha(t.id); } }); });
  q.srcdoc = r.doc; const v = f.querySelector('[data-r="corpo"]'); v.replaceChildren(q); f._mede = mede;
  const b = f.querySelector('[data-ml="imagens"]'); if (b) b.hidden = comImagens || !r.fora;
}
// Link de e-mail: mailto abre o Escrever do Torvy; quando o texto mostra um site e o link leva a outro, pergunta antes (golpe comum)
async function cliqueLink(e) {
  const a = e.target.closest?.("a[href]"); if (!a) return; const u = a.getAttribute("href");
  if (/^mailto:/i.test(u)) { e.preventDefault(); let m; try { m = new URL(u); } catch { return; } escrever({ modo: "novo", conta: aberto?.conta, para: decodeURIComponent(m.pathname), assunto: m.searchParams.get("subject") || "", texto: m.searchParams.get("body") || "" }); return; }
  let h; try { h = new URL(u).hostname.replace(/^www\./, ""); } catch { e.preventDefault(); return; }
  const t = (a.textContent.trim().match(/^(?:https?:\/\/)?(?:www\.)?([\w-]+(?:\.[\w-]+)+)/i) || [])[1], raiz = (x) => x.toLowerCase().split(".").slice(-2).join(".");
  if ((t && /\.[a-z]{2,}$/i.test(t) && raiz(t) !== raiz(h)) || aberto?.suspeito) { e.preventDefault(); if (await A.confirma(`Este link leva para ${h}${t ? ", não para " + t : ""}. Abrir mesmo assim?`, "Abrir")) window.open(u, "_blank", "noopener,noreferrer"); }
}
async function abreMsg(m) {
  if (m.rascunho || E.pasta === "drafts") { abreRascunho(m); return; }
  const f = folha("mlAb", "E-mail", `<div class="mlCab"><h3>${esc(m.assunto || "(sem assunto)")}</h3><div data-r="cab"><p>${esc(nome(m.de))}</p></div></div><div data-r="miolo"><p class="mlVazio" role="status">Abrindo…</p></div>`, { aoFechar: () => { aberto = null; } });
  aberto = { ...m }; const meu = aberto;
  let x; try { x = await api("ler", { conta: m.conta, id: m.id }); } catch (e) { if (aberto === meu) f.querySelector('[data-r="miolo"]').innerHTML = `<p class="mlErro" role="alert">${esc(falha(e))}</p>`; return; }
  if (aberto !== meu) return; aberto = x;
  const l = E.msgs.find((y) => y.id === m.id); if (l && !l.lido) { l.lido = true; const p = E.pastas?.fixas.find((y) => y.id === E.pasta); if (p?.nl) p.nl--; pintaPastas(); pinta(); }
  const gente = (g) => g.slice(0, 8).map((p) => (p.n && p.n !== p.e ? `${esc(p.n)} &lt;${esc(p.e)}&gt;` : esc(p.e))).join(", ") + (g.length > 8 ? ` e mais ${g.length - 8}` : "");
  f.querySelector('[data-r="cab"]').innerHTML = `<p>De <b>${esc(nome(x.de))}</b>${x.de.n ? " &lt;" + esc(x.de.e) + "&gt;" : ""}</p><p>Para ${gente(x.para) || "(ninguém)"}</p>${x.cc.length ? `<p>Cc ${gente(x.cc)}</p>` : ""}<p>${esc(new Date(x.ts).toLocaleString("pt-BR", { weekday: "short", day: "2-digit", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }))}</p>`;
  const a = (k, i, t, c = "") => `<button type="button" class="mlAc ${c}" data-mla="${k}">${ic(i)}${t}</button>`, varios = x.para.length + x.cc.length > 1;
  f.querySelector('[data-r="miolo"]').innerHTML = `${x.suspeito ? `<p class="mlErro" role="alert"><b>Cuidado:</b> ${esc(x.suspeito)}</p>` : ""}
    <div class="mlBarra">${a("responder", IC.resp, "Responder")}${varios ? a("todos", IC.todos, "Todos") : ""}${a("encaminhar", IC.enc, "Encaminhar")}${a("resumir", IC.ia, "Resumir")}${a("sugerir", IC.ia, "Sugerir resposta")}</div>
    <div class="mlRes" data-r="iaMsg" aria-live="polite" style="margin-top:14px" hidden></div>
    <button type="button" class="mlAc" data-ml="imagens" style="margin-top:12px" hidden>Mostrar imagens</button>
    <div data-r="corpo"></div>${x.anexos.length ? `<div class="mlAnx">${x.anexos.map((n, i) => `<button type="button" class="mlAc" data-mlanexo="${i}"${n.baixa ? "" : ' disabled title="Abra pelo Outlook"'}>${ic(IC.clipe)}<span>${esc(n.n || "anexo")}</span> ${tam(n.tam)}</button>`).join("")}</div>` : ""}
    <div class="mlBarra" style="border-top:1px solid var(--line);border-bottom:0">${a("arquivar", IC.arq, "Arquivar")}${a("mover", IC.pasta, "Mover")}${a("naolido", IC.env, "Não lido")}${a(x.sinal ? "semsinal" : "sinal", IC.sinal, x.sinal ? "Tirar sinal" : "Sinalizar")}${E.pasta === "junkemail" ? "" : a("spam", IC.spam, "Lixo eletrônico")}${E.pasta === "deleteditems" ? a("apagar", IC.lixo, "Apagar de vez", "per") : a("excluir", IC.lixo, "Excluir", "per")}</div>
    <form class="mlIA" data-mlf="iaMsg"><input name="q" placeholder="Pergunte ou peça sobre este e-mail" aria-label="Pedir ao Torvy sobre este e-mail" maxlength="1000" autocomplete="off" enterkeyhint="send"><button class="btn">Pedir</button></form>`;
  if (x.html) quadro(f, x.html, false); else f.querySelector('[data-r="corpo"]').innerHTML = `<div class="mlTx">${esc(x.texto || "(sem texto)")}</div>`;
}
async function iaMsg(pedido, abreResposta) {
  if (!(await iaLiberada()) || !aberto) return; const d = document.querySelector('#mlAb [data-r="iaMsg"]'), meu = aberto; if (!d) return;
  d.hidden = false; d.innerHTML = '<p class="mut">Pensando…</p>'; d.scrollIntoView({ block: "nearest" });
  try {
    const r = await api("ia", { modo: "msg", conta: meu.conta, id: meu.id, pedido }); if (aberto !== meu) return;
    if (r.rascunho && abreResposta) { d.hidden = true; respondeCom("responder", r.rascunho.texto); return; }
    d._r = r.rascunho; d.innerHTML = `<p>${esc(r.resposta || (r.rascunho ? "Rascunho pronto:" : "Sem resposta agora."))}</p>${r.rascunho ? `<p class="mut">${esc(r.rascunho.texto)}</p><div class="mlBts"><button type="button" class="btn" data-mla="usar">Usar como resposta</button></div>` : ""}`;
  } catch (e) { if (aberto === meu) d.innerHTML = `<p>${esc(falha(e))}</p>`; }
}
async function baixaAnexo(i, bt) {
  const n = aberto?.anexos[i]; if (!n) return; bt.disabled = true;
  try {
    if (/\.(exe|scr|bat|cmd|js|vbs|msi|jar|ps1|hta|lnk|iso|apk)$/i.test(n.n) && !(await A.confirma(`"${n.n}" é um programa e pode ter vírus. Baixar mesmo assim?`, "Baixar"))) return;
    const r = await api("anexo", { conta: aberto.conta, id: aberto.id, anexo: n.id }), b = Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0)), arq = new File([b], r.n || "anexo", { type: r.tipo || "application/octet-stream" });
    // App instalado no iPhone não baixa por link: usa a folha de compartilhar (Salvar em Arquivos)
    if (navigator.standalone && navigator.canShare?.({ files: [arq] })) { await navigator.share({ files: [arq] }).catch((e) => { if (e.name === "NotAllowedError") A.aviso("Toque no anexo de novo para abrir."); }); return; }
    const u = URL.createObjectURL(arq), el = document.createElement("a"); el.href = u; el.download = arq.name; document.body.appendChild(el); el.click(); el.remove(); setTimeout(() => URL.revokeObjectURL(u), 8000);
  } catch (e) { A.aviso(falha(e)); } finally { bt.disabled = false; }
}

// ---------------- escrever ----------------
const MODELOS = [
  ["Recebi o seu e-mail", "", "Olá, {nome}!\n\nRecebi o seu e-mail, obrigado. Vou verificar e respondo até [data]."],
  ["Marcar reunião", "Reunião: [assunto]", "Olá, {nome}!\n\nPodemos conversar sobre [assunto]? Tenho estes horários:\n- [dia e hora]\n- [dia e hora]\n\nSe preferir outro, me diga o melhor para você."],
  ["Enviar documento", "Documento: [nome]", "Olá, {nome}!\n\nSegue em anexo [documento]. Se faltar alguma coisa, é só me avisar."],
  ["Cobrança educada", "Pagamento em aberto: [referência]", "Olá, {nome}!\n\nNotei que o pagamento de [referência], no valor de [valor], com vencimento em [data], ainda está em aberto. Se já pagou, desconsidere e, se puder, me mande o comprovante.\n\nSe precisar combinar outra data, me avise."],
  ["Agradecimento", "Obrigado!", "Olá, {nome}!\n\nMuito obrigado por [motivo]. Foi importante para mim."],
];
const meus = () => A.modelos();
const assinatura = (id) => String(A.cfg().mailAss?.[id] || "").trim();
const comAss = (t, id) => (assinatura(id) ? t.replace(/\s+$/, "") + "\n\n" + assinatura(id) : t);
const semAss = (t, id) => { const a = assinatura(id); return a && t.trimEnd().endsWith(a) ? t.trimEnd().slice(0, -a.length).trimEnd() : t; };
const lista = (p) => p.map((x) => (x.n && x.n !== x.e ? `${x.n.replace(/[<>,;"]/g, " ").trim()} <${x.e}>` : x.e)).join("; ");
function leEnderecos(t) { return String(t || "").split(/[;,\n]+/).map((x) => x.trim()).filter(Boolean).map((x) => { const m = x.match(/^(.*?)<\s*([^<>\s]+)\s*>$/); return m ? { n: m[1].replace(/"/g, "").trim(), e: m[2] } : { e: x }; }); }
const ruins = (l) => l.filter((x) => !/^[^\s@<>(),;:"\\]+@[^\s@<>(),;:"\\]+\.[^\s@<>(),;:"\\]{2,}$/.test(x.e));

function respondeCom(modo, texto = "") {
  const x = aberto; if (!x) return; const meusE = new Set(E.contas.map((c) => c.email.toLowerCase())), daGente = meusE.has(x.de.e.toLowerCase());
  const para = modo === "encaminhar" ? [] : daGente ? x.para : [x.de], ja = new Set([...meusE, ...para.map((p) => p.e.toLowerCase())]);
  const cc = modo === "todos" ? [...(daGente ? [] : x.para), ...x.cc].filter((p) => p.e && !ja.has(p.e.toLowerCase()) && ja.add(p.e.toLowerCase())) : [];
  const as = x.assunto || "", pre = modo === "encaminhar" ? (/^(enc|fw|fwd):/i.test(as) ? "" : "Enc: ") : /^re:/i.test(as) ? "" : "Re: ";
  escrever({ modo, conta: x.conta, id: x.id, para: lista(para), cc: lista(cc), assunto: pre + as, texto, historico: true });
}
async function abreRascunho(m) {
  A.aviso("Abrindo o rascunho…");
  try { const x = await api("ler", { conta: m.conta, id: m.id, texto: true, semMarcar: true }); escrever({ modo: "rascunho", conta: m.conta, id: m.id, para: lista(x.para), cc: lista(x.cc), cco: lista(x.cco), assunto: x.assunto, texto: (x.texto || "").replace(/\r/g, "").trim(), jaAss: true, anexosLa: x.anexos.length }); } catch (e) { A.aviso(falha(e)); }
}
const chaveNova = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
function escrever(o = {}) {
  if (comp) { A.aviso("Termine ou feche o e-mail que está aberto."); return; }
  const conta = o.conta || E.conta || E.contas[0].id, resposta = ["responder", "todos", "encaminhar", "rascunho"].includes(o.modo);
  const c = (comp = { modo: o.modo || "novo", id: o.id, conta, anexos: [], chave: chaveNova(), sujo: false, enviando: false });
  const f = folha("mlEsc", { responder: "Responder", todos: "Responder a todos", encaminhar: "Encaminhar", rascunho: "Rascunho" }[o.modo] || "Novo e-mail", `<form class="mlE" data-mlf="enviar" novalidate>
      <label>De<select name="de"${resposta ? " disabled" : ""}>${E.contas.filter((x) => !x.religar || x.id === conta).map((x) => `<option value="${x.id}">${esc(x.email)}</option>`).join("")}</select></label>
      <div class="mlLn"><label>Para<input name="para" type="text" inputmode="email" autocapitalize="none" autocomplete="off" spellcheck="false" placeholder="nome@exemplo.com" value="${esc(o.para || "")}"${o.para ? "" : " data-foco"}></label><button type="button" class="mlAc" data-ml="ccAbre"${o.cc || o.cco ? " hidden" : ""}>Cc e Cco</button></div>
      <div data-r="ccs"${o.cc || o.cco ? "" : " hidden"}><label>Cc (todos veem)<input name="cc" type="text" inputmode="email" autocapitalize="none" autocomplete="off" spellcheck="false" value="${esc(o.cc || "")}"></label><label>Cco (escondido dos outros)<input name="cco" type="text" inputmode="email" autocapitalize="none" autocomplete="off" spellcheck="false" value="${esc(o.cco || "")}"></label></div>
      <label>Assunto<input name="assunto" maxlength="300" value="${esc(o.assunto || "")}"></label>
      <textarea class="mlTxt" name="texto" aria-label="Texto do e-mail" placeholder="Escreva aqui"${o.para ? " data-foco" : ""}></textarea>
      ${o.historico ? '<p class="mut" style="margin:4px 0 0">A mensagem anterior vai junto, embaixo do seu texto.</p>' : ""}${o.anexosLa ? `<p class="mut" style="margin:4px 0 0">${o.anexosLa} anexo(s) já no rascunho.</p>` : ""}
      <div class="mlIA"><input name="ia" placeholder="Torvy, escreva para mim: diga o que quer falar" aria-label="Pedir ao Torvy para escrever" maxlength="1000" autocomplete="off"><button type="button" class="btn ghost" data-ml="escreveIA">Escrever</button></div>
      <div class="mlAnx" data-r="anx"></div>
      <div class="mlBts" style="margin-top:12px"><label class="mlAc" style="margin:0;color:var(--ink)">${ic(IC.clipe)}Anexar<input type="file" multiple hidden data-mlarq></label><button type="button" class="mlAc" data-ml="modelos" aria-expanded="false">${ic(IC.mod)}Modelos</button></div>
      <div class="mlMod" data-r="mod" hidden></div>
      <p class="mlMsgE" data-r="msg" role="status"></p>
      <div class="mlFim"><button class="btn" data-envia>Enviar</button><button type="button" class="btn ghost" data-ml="salvaRasc">Salvar rascunho</button></div></form>`,
    { antes: async () => c.enviando ? (A.aviso("Espere terminar o envio."), false) : !c.sujo || A.confirma("Fechar sem enviar? O que você escreveu aqui se perde. Para guardar, use Salvar rascunho.", "Fechar"), aoFechar: () => { if (comp === c) comp = null; } });
  const F = f.querySelector("form"); F.de.value = conta; F.texto.value = o.jaAss ? o.texto : comAss(o.texto || (assinatura(conta) ? "\n" : ""), conta); setTimeout(() => { if (document.activeElement === F.texto) F.texto.setSelectionRange(0, 0); }, 50);
  c.sujo = !!(o.texto && !o.jaAss);
  F.addEventListener("input", (e) => { if (e.target.name !== "ia") c.sujo = true; });
  F.de.addEventListener("change", () => { F.texto.value = comAss(semAss(F.texto.value, c.conta), F.de.value); c.conta = F.de.value; });
  F.querySelector("[data-mlarq]").addEventListener("change", (e) => { anexa([...e.target.files]); e.target.value = ""; });
  F.ia.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); escreveIA(); } });
}
const form = () => document.querySelector("#mlEsc form"), diz = (t) => { const m = document.querySelector('#mlEsc [data-r="msg"]'); if (m) { m.textContent = t; if (t) m.scrollIntoView({ block: "nearest" }); } };
const b64De = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = no; r.readAsDataURL(blob); });
// Foto grande do celular: diminui antes de anexar (o Outlook aceita até 3 MB por anexo neste envio)
async function encolhe(f) {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(f.type) || f.size < 1_500_000) return f;
  try { const u = URL.createObjectURL(f), im = new Image(); im.src = u; await im.decode(); const k = Math.min(1, 2400 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement("canvas"); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); const b = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.86)); return b && b.size < f.size ? new File([b], f.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : f; } catch { return f; }
}
async function anexa(arqs) {
  const c = comp; diz("");
  for (const a0 of arqs) { const a = await encolhe(a0); if (comp !== c) return; const soma = c.anexos.reduce((s, x) => s + x.tam, 0);
    if (!a.size) { diz(`"${a0.name}" está vazio.`); continue; } if (a.size > 3e6) { diz(`"${a0.name}" passa de 3 MB. Mande um link do OneDrive ou use o Outlook.`); continue; } if (soma + a.size > 6e6) { diz("Os anexos passam de 6 MB no total."); break; }
    c.anexos.push({ n: a.name, tipo: a.type, tam: a.size, base64: await b64De(a) }); c.sujo = true; }
  pintaAnx();
}
function pintaAnx() { const d = document.querySelector('#mlEsc [data-r="anx"]'); if (d) d.innerHTML = comp.anexos.map((a, i) => `<button type="button" class="mlAc" data-mltira="${i}" aria-label="Tirar ${esc(a.n)}">${ic(IC.clipe)}<span>${esc(a.n)}</span> ${tam(a.tam)} ×</button>`).join(""); }
function pintaMod() {
  const d = document.querySelector('#mlEsc [data-r="mod"]'); if (!d) return; const l = meus();
  d.innerHTML = MODELOS.map((m, i) => `<div><button type="button" data-mlmod="p${i}">${esc(m[0])}</button></div>`).join("") + l.map((m) => `<div><button type="button" data-mlmod="${esc(m.id)}">${esc(m.n)}</button><button type="button" class="x" data-mlmodx="${esc(m.id)}" aria-label="Apagar o modelo ${esc(m.n)}">×</button></div>`).join("") + `<div class="mlIA" style="border:0;margin:0;padding:6px 0"><input data-r="modN" placeholder="Nome para salvar este texto" aria-label="Nome do modelo novo" maxlength="60"><button type="button" class="btn ghost" data-ml="modSalva">Salvar</button></div>`;
}
async function usaModelo(id) {
  const F = form(), m = id[0] === "p" && MODELOS[+id.slice(1)] ? { assunto: MODELOS[+id.slice(1)][1], texto: MODELOS[+id.slice(1)][2] } : meus().find((x) => x.id === id); if (!m || !F) return;
  const atual = semAss(F.texto.value, comp.conta).trim(); if (atual && !(await A.confirma("Trocar o que está escrito por este modelo?", "Trocar"))) return;
  const q = leEnderecos(F.para.value)[0], p = (q?.n || "").split(/\s+/)[0];
  F.texto.value = comAss(m.texto.replace(/,? ?\{nome\}/g, (t) => (p ? t.replace("{nome}", p) : "")), comp.conta); if (m.assunto && !F.assunto.value.trim()) F.assunto.value = m.assunto;
  comp.sujo = true; const d = document.querySelector('#mlEsc [data-r="mod"]'); d.hidden = true; document.querySelector('[data-ml="modelos"]').setAttribute("aria-expanded", "false"); F.texto.focus(); diz(/\[[^\]]+\]/.test(F.texto.value) ? "Complete o que está entre [colchetes] antes de enviar." : "");
}
async function escreveIA() {
  const F = form(), pedido = F?.ia.value.trim(); if (!F) return; if (!pedido) { F.ia.focus(); return; } if (!(await iaLiberada())) return;
  const c = comp, b = F.querySelector('[data-ml="escreveIA"]'), antes = { t: F.texto.value, a: F.assunto.value }; b.disabled = true; b.textContent = "Escrevendo…"; diz("");
  try {
    const atual = semAss(F.texto.value, c.conta).trim(), r = c.id && c.modo !== "rascunho" && c.modo !== "encaminhar" ? await api("ia", { modo: "msg", conta: c.conta, id: c.id, pedido: `Escreva a resposta a este e-mail. ${pedido}${atual ? "\nTexto que já comecei: " + atual.slice(0, 3000) : ""}` }) : await api("ia", { modo: "escrever", pedido, para: F.para.value, assunto: F.assunto.value, texto: atual });
    if (comp !== c || !form()) return;
    if (r.rascunho) { F.texto.value = comAss(r.rascunho.texto, c.conta); if (!F.assunto.value.trim()) F.assunto.value = r.rascunho.assunto; F.ia.value = ""; c.sujo = true; diz("Confira o texto antes de enviar."); A.desfazer("Texto escrito pelo Torvy.", () => { if (comp === c && form()) { F.texto.value = antes.t; F.assunto.value = antes.a; } }); } else diz(r.resposta || "Não consegui escrever agora.");
  } catch (e) { if (comp === c) diz(falha(e)); } finally { b.disabled = false; b.textContent = "Escrever"; }
}
async function envia(salvar) {
  const F = form(), c = comp; if (!F || c.enviando) return;
  const p = { para: leEnderecos(F.para.value), cc: leEnderecos(F.cc.value), cco: leEnderecos(F.cco.value) }, todos = [...p.para, ...p.cc, ...p.cco], r = ruins(todos);
  if (r.length) { diz("Confira este endereço: " + r[0].e); F.para.focus(); return; }
  if (!salvar) {
    if (!todos.length) { diz("Diga para quem vai o e-mail."); F.para.focus(); return; }
    if (/\[[^\]\n]{2,40}\]/.test(semAss(F.texto.value, c.conta)) && !(await A.confirma("Ainda tem texto entre [colchetes] para completar. Enviar assim mesmo?", "Enviar"))) return;
    if (!semAss(F.texto.value, c.conta).trim() && !c.anexos.length && c.modo !== "encaminhar" && !(await A.confirma("Enviar sem escrever nada?", "Enviar"))) return;
    if (!F.assunto.value.trim() && !(await A.confirma("Enviar sem assunto?", "Enviar"))) return;
    if (/\b(em anexo|segue anexo|anexei|anexad[oa])\b/i.test(semAss(F.texto.value, c.conta)) && !c.anexos.length && c.modo === "novo" && !(await A.confirma("Você fala em anexo, mas não anexou nada. Enviar assim mesmo?", "Enviar"))) return;
    if (comp !== c || c.enviando) return;
  }
  const bts = F.querySelectorAll(".mlFim .btn"), b = F.querySelector(salvar ? '[data-ml="salvaRasc"]' : "[data-envia]"), rot = b.textContent; c.enviando = true; bts.forEach((x) => (x.disabled = true)); b.textContent = salvar ? "Salvando…" : "Enviando…"; diz("");
  try {
    await api("enviar", { conta: c.conta, modo: c.modo, id: c.id, ...p, assunto: F.assunto.value.trim(), texto: F.texto.value.replace(/\s+$/, ""), anexos: c.anexos.map(({ n, tipo, base64 }) => ({ n, tipo, base64 })), chave: c.chave, salvar: !!salvar });
    c.enviando = false; c.sujo = false; await fecha("mlEsc", { forca: true }); A.aviso(salvar ? "Rascunho salvo no Outlook." : "E-mail enviado."); if (["drafts", "sentitems"].includes(E.pasta)) setTimeout(() => carrega(true), 1200);
  } catch (e) {
    c.enviando = false; bts.forEach((x) => (x.disabled = false)); b.textContent = rot; diz(falha(e));
    // Erro com resposta do servidor: a próxima tentativa é um envio novo. Sem resposta (queda da internet) ou sem confirmação do Outlook: mantém a chave, para nunca sair duas vezes
    if (e.j === undefined && !/conex|internet|fetch|load/i.test(e.message)) c.chave = chaveNova(); else if (e.j && !e.j.incerto) c.chave = chaveNova();
  }
}

// ---------------- contas ligadas ----------------
function abreContas() {
  const f = folha("mlCon", "Contas de e-mail", `<div data-r="cs"></div>`, { estreita: true }), pint = () => { f.querySelector('[data-r="cs"]').innerHTML = E.contas.map((c) => `<div class="mlConta"><b>${esc(c.email)}</b>${c.religar ? ' <span class="mut">precisa entrar de novo</span>' : ""}<label>Assinatura<textarea data-mlass="${c.id}" maxlength="600" placeholder="Seu nome, telefone…">${esc(assinatura(c.id))}</textarea></label><div class="mlBts">${c.religar ? `<button type="button" class="btn" data-mlrel="${c.id}">Entrar de novo</button>` : ""}<button type="button" class="btn ghost" data-mldes="${c.id}">Desligar do Torvy</button></div></div>`).join("") + `<div class="mlFim"><button type="button" class="btn" data-ml="ligar">Ligar outra conta</button></div><p class="mut" style="margin-top:14px">Desligar apaga a autorização guardada no Torvy; os e-mails continuam no Outlook. Para cancelar também na Microsoft, abra <a href="https://account.live.com/consent/Manage" target="_blank" rel="noopener noreferrer">account.live.com/consent/Manage</a>.</p>`; };
  pint();
  f.addEventListener("change", (e) => { const id = e.target.dataset.mlass; if (!id) return; const c = A.cfg(), t = e.target.value.trim(); c.mailAss = { ...(c.mailAss || {}) }; t ? (c.mailAss[id] = t) : delete c.mailAss[id]; A.save(); A.aviso("Assinatura salva."); });
  f.addEventListener("click", async (e) => {
    const r = e.target.closest("[data-mlrel]"); if (r) { ligarConta(contaDe(r.dataset.mlrel)?.email); return; }
    const d = e.target.closest("[data-mldes]"); if (!d) return; const c = contaDe(d.dataset.mldes);
    if (!(await A.confirma(`Desligar ${c.email} do Torvy? Seus e-mails continuam no Outlook.`, "Desligar"))) return;
    try { await api("desligar", { conta: c.id }); E.contas = E.contas.filter((x) => x.id !== c.id); if (E.conta === c.id) E.conta = ""; E.pasta = "inbox"; E.pastaN = "Entrada"; E.msgs = []; E.pastas = null; marcaTem(); A.aviso("Conta desligada."); if (E.contas.length) { pint(); desenha(); carrega(); } else { await fecha("mlCon"); A.contador(0); desenha(); } } catch (x) { A.aviso(falha(x)); }
  });
}

// ---------------- cliques ----------------
const trocaPasta = (id) => { E.pasta = id; E.pastaN = [...(E.pastas?.fixas || FIXAS.map(([i, n]) => ({ id: i, n }))), ...(E.pastas?.minhas?.[E.conta] || [])].find((x) => x.id === id)?.n || ""; E.sel = null; E.plano = null; pintaPlano(); pintaPastas(); carrega(); };
const trocaFiltro = (f) => { const era = E.filtro === "nl"; E.filtro = f; if (era !== (f === "nl")) carrega(); else pinta(); };
const escolhidos = () => E.msgs.filter((m) => E.sel?.has(m.id));
function liga() {
  document.addEventListener("click", (e) => {
    const t = e.target; if (!t.closest || !(cx.contains(t) || t.closest(".mlF,[data-mlnovo]"))) return; const d = (n) => t.closest(`[data-${n}]`)?.dataset[n];
    if (t.closest("[data-mlnovo]")) { E.contas?.length ? escrever() : A.aviso("Ligue uma conta primeiro."); return; }
    const m = d("ml");
    if (m) ({ tentar: abrir, ligar: () => ligarConta(), religar: () => ligarConta(contaDe(E.religar)?.email), atualiza: () => carrega(true), mais: carregaMais, contas: abreContas, planoSim: () => fazPlano(t.closest("button")), planoNao: () => { E.plano = null; pintaPlano(); },
      selecionar: () => { E.sel = E.sel ? null : new Set(); pinta(); }, selTudo: () => { const l = visiveis(); E.sel = l.every((x) => E.sel.has(x.id)) ? new Set() : new Set(l.map((x) => x.id)); pinta(); },
      imagens: () => quadro(document.querySelector("#mlAb"), aberto.html, true), ccAbre: () => { t.closest("button").hidden = true; const c = document.querySelector('#mlEsc [data-r="ccs"]'); c.hidden = false; c.querySelector("input").focus(); },
      modelos: () => { const p = document.querySelector('#mlEsc [data-r="mod"]'); p.hidden = !p.hidden; t.closest("button").setAttribute("aria-expanded", !p.hidden); if (!p.hidden) pintaMod(); }, escreveIA, salvaRasc: () => envia(true),
      modSalva: () => { const i = document.querySelector('#mlEsc [data-r="modN"]'), n = i.value.trim(), F = form(), x = semAss(F.texto.value, comp.conta).trim(); if (!n) { i.focus(); return; } if (!x) { diz("Escreva o texto antes de salvar como modelo."); return; } A.modelos([...meus(), { id: A.uid(), n, assunto: F.assunto.value.trim(), texto: x, u: Date.now() }]); pintaMod(); A.aviso("Modelo salvo."); } }[m])?.();
    if (m) return;
    const ab = d("mlabre"); if (ab) { const x = E.msgs.find((y) => y.id === ab); if (!x) return; if (E.sel) { E.sel.has(ab) ? E.sel.delete(ab) : E.sel.add(ab); pinta(); } else abreMsg(x); return; }
    const vr = d("mlver"); if (vr) { abreMsg(E.plano.mostrar[+vr]); return; }
    const fl = d("mlfil"); if (fl) { trocaFiltro(fl); return; }
    const ps = d("mlpasta"); if (ps) { trocaPasta(ps); return; }
    const op = d("mlop"); if (op) { pedeOp(op, escolhidos(), () => { E.sel = null; pinta(); }); return; }
    const an = d("mlanexo"); if (an) { baixaAnexo(+an, t.closest("button")); return; }
    const ti = d("mltira"); if (ti) { comp.anexos.splice(+ti, 1); pintaAnx(); return; }
    const mx = d("mlmodx"); if (mx) { const x = meus().find((y) => y.id === mx); A.confirma(`Apagar o modelo "${x?.n}"?`).then((s) => { if (s) { A.modelos(meus().filter((y) => y.id !== mx)); pintaMod(); } }); return; }
    const mo = d("mlmod"); if (mo) { usaModelo(mo); return; }
    const a = d("mla"); if (a && aberto) { const x = aberto;
      if (["responder", "todos", "encaminhar"].includes(a)) respondeCom(a); else if (a === "resumir") iaMsg("Resuma este e-mail."); else if (a === "sugerir") iaMsg("Sugira uma resposta para este e-mail.", true); else if (a === "usar") respondeCom("responder", document.querySelector('#mlAb [data-r="iaMsg"]')._r?.texto || "");
      else if (a === "sinal" || a === "semsinal") { t.closest("button").disabled = true; faz(a, [x]).then(() => { x.sinal = a === "sinal"; const b = t.closest("button"); if (b?.isConnected) { b.disabled = false; b.dataset.mla = x.sinal ? "semsinal" : "sinal"; b.innerHTML = ic(IC.sinal) + (x.sinal ? "Tirar sinal" : "Sinalizar"); } }); }
      else pedeOp(a, [x], () => fecha("mlAb")); }
  });
  cx.addEventListener("change", (e) => { const s = e.target.dataset.mlsel, c = e.target.dataset.mlck, ac = e.target.dataset.ac;
    if (s === "conta") { E.conta = e.target.value; E.pastas = null; if (!FIXAS.some(([p]) => p === E.pasta)) E.pasta = "inbox"; trocaPasta(E.pasta); } if (s === "pasta") trocaPasta(e.target.value); if (s === "filtro") trocaFiltro(e.target.value);
    if (c) { e.target.checked ? E.sel.add(c) : E.sel.delete(c); pinta(); cx.querySelector(`[data-mlck="${CSS.escape(c)}"]`)?.focus(); }
    if (ac !== undefined) { const n = cx.querySelectorAll(`[data-ac="${ac}"]:checked`).length; $(`[data-tit="${ac}"]`).textContent = VERBO(E.plano.acoes[+ac], n); } });
  document.addEventListener("submit", (e) => { const k = e.target.dataset?.mlf; if (!k) return; e.preventDefault(); const q = e.target.q?.value.trim();
    if (k === "busca") { E.busca = q; e.target.q.blur(); E.sel = null; carrega(); } else if (k === "ia") { if (q) { e.target.q.blur(); pedeIA(q); } else e.target.q.focus(); } else if (k === "iaMsg") { if (q) { e.target.q.value = ""; iaMsg(q); } } else if (k === "enviar") envia(false); });
  cx.addEventListener("input", (e) => { if (e.target.type === "search" && !e.target.value && E.busca) { E.busca = ""; carrega(); } });
  document.addEventListener("keydown", (e) => { if (e.key !== "Escape" || !pilha.length || !A.dialogoFechado()) return; e.preventDefault(); e.stopPropagation(); fecha(pilha[pilha.length - 1].id); }, true);
  addEventListener("popstate", () => { if (ignoraVolta) { ignoraVolta--; return; } const t = pilha[pilha.length - 1]; if (t) fecha(t.id, { voltou: true }); });
  addEventListener("resize", () => { clearTimeout(liga.t); liga.t = setTimeout(() => document.querySelector("#mlAb")?._mede?.(), 200); });
  // E-mail novo aparece sozinho com a página aberta (a cada 90 s, só com o app na tela)
  const novo = () => { if (!document.hidden && A.naPagina() && E.contas?.length && !E.carregando && !E.sel && !pilha.length && !E.busca && E.msgs.length <= 60 && Date.now() - ultima > 80000) carrega(true); };
  setInterval(novo, 90000); document.addEventListener("visibilitychange", novo);
}
