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
const uid = () => Math.random().toString(36).slice(2, 10);
const DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
export const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const CATS = { "Alimentação": /almo|janta|mercado|ifood|lanche|restaurante|padaria|caf[eé]|pizza|comida|feira/i, "Transporte": /uber|99|gasolina|combust|[oô]nibus|metr[oô]|estacion|carro/i, "Moradia": /aluguel|luz|[aá]gua|internet|condom|energia|g[aá]s/i, "Saúde": /farm[aá]cia|rem[eé]dio|academia|m[eé]dico|dentista|consulta/i, "Lazer": /cinema|bar|show|netflix|spotify|viagem|jogo|festa/i, "Educação": /curso|livro|escola|faculdade/i };
const CATN = [...Object.keys(CATS), "Outros"];
const guessCat = (t) => CATN.find((c) => CATS[c] && CATS[c].test(t)) || "Outros";
const num = (s) => { s = String(s).replace(/r\$\s*/i, "").trim(); if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, "").replace(",", "."); else s = s.replace(/,/g, ""); return parseFloat(s); };
const DSEM = { domingo: 0, segunda: 1, "terça": 2, terca: 2, quarta: 3, quinta: 4, sexta: 5, "sábado": 6, sabado: 6 };

export const AJUDA = "Oi! Sou o Torvy. Me mande coisas como:\n• gastei 32 no almoço\n• recebi 650 freela\n• agenda amanhã 15h dentista\n• comi 2 ovos 160 kcal\n• tarefa pagar boleto\n• conta luz 180 dia 10 / paguei luz\n• lembre que meu cartão fecha dia 3\n• vendi 197 curso\n• empresas (resumo dos negócios)\n• resumo\nOu pergunte qualquer coisa. Pode mandar foto de recibo também.";

export function estadoVazio() {
  return { v: 1, exemplo: false, metaKcal: 2200, orc: { "Alimentação": 900, "Transporte": 300, "Moradia": 1500, "Saúde": 250, "Lazer": 250, "Educação": 200, "Outros": 200 },
    cfg: { nome: "", ini: "18:00", fim: "22:00", fds: true, curto: true }, emps: [], contas: [], mem: [], tx: [], ev: [], hab: [], tasks: [], meals: [], notes: [],
    chat: [{ w: "bot", x: AJUDA, ts: Date.now() }], u: 0 };
}

// Tudo o que mexe no estado S fica aqui dentro.
export function torvy(S) {
  for (const k of ["emps", "contas", "mem", "tx", "ev", "hab", "tasks", "meals", "notes", "chat"]) if (!Array.isArray(S[k])) S[k] = [];
  S.orc = S.orc || {}; S.cfg = S.cfg || {};
  const EMPS = () => S.emps, CONTAS = () => S.contas, MEM = () => S.mem;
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
    if (/^(oi|ol[áa]|ajuda|menu|bom dia|boa tarde|boa noite)\b/i.test(s) && s.split(/\s+/).length <= 3) return AJUDA;
    if (/^(resumo|saldo|como estou|status)\b/i.test(s)) return resumo();
    if (/^(empresas?|neg[óo]cios|faturamento)\b/i.test(s)) { const a = empTot(); return `Empresas em ${MESES[agora().getMonth()]}\n` + EMPS().map((e) => { const t = empTot(e.id); return `${e.n}: receita ${brl(t.r)}, lucro ${brl(t.l)}${e.meta ? ` (${Math.round((t.r / e.meta) * 100)}% da meta)` : ""}`; }).join("\n") + `\n\nTotal: lucro ${brl(a.l)}`; }
    if ((m = s.match(/^(vendi|venda|faturei|vendemos)\s+(r\$\s*)?([\d.,]+)\s*(reais)?\s*(?:de|do|da|no|na|em)?\s*(.*)$/i))) {
      const v = num(m[3]); if (!(v > 0)) return null; const e = achaEmp(m[5] || "");
      if (!e) return `De qual empresa foi essa venda? Escreva o nome, por exemplo: vendi ${m[3]} ${EMPS()[0]?.n.toLowerCase() || "curso"}`;
      S.tx.push({ id: uid(), d: hoje(), desc: "Venda" + (m[5] ? " · " + m[5] : ""), cat: "Vendas", val: v, tipo: "entrada", emp: e.id }); const t = empTot(e.id);
      return `Venda anotada em ${e.n}: + ${brl(v)}.\nNo mês: receita ${brl(t.r)}, lucro ${brl(t.l)}${e.meta ? `, ${Math.round((t.r / e.meta) * 100)}% da meta` : ""}.`;
    }
    if ((m = s.match(/^(lembr[ea]|guarde|grave|memorize)\s+(que|:)?\s*(.+)$/i))) { const x = m[3].replace(/^\s*que\s+/i, ""); MEM().push({ id: uid(), x: x[0].toUpperCase() + x.slice(1), ts: Date.now() }); return `Guardado na memória: "${x}". Vou levar isso em conta.`; }
    if (/^(mem[óo]ria|o que voc[êe] sabe|o que vc sabe)/i.test(s)) return MEM().length ? "O que eu sei sobre você:\n" + MEM().map((x) => "• " + x.x).join("\n") : 'Ainda não guardei nada. Diga "lembre que…".';
    if (/^(contas|boletos|vencimentos)\b/i.test(s)) { const l = CONTAS(); return l.length ? "Contas do mês:\n" + l.map((c) => `• dia ${c.dia} ${c.n} ${brl(+c.val)}: ${contaSt(c).txt.toLowerCase()}`).join("\n") : "Nenhuma conta cadastrada. Ex.: conta luz 180 dia 10"; }
    if ((m = s.match(/^(?:nova\s+)?conta\s+(.+?)\s+(?:r\$\s*)?([\d.,]+)\s*(?:reais)?\s+(?:todo\s+)?dia\s+(\d{1,2})\b/i))) { const v = num(m[2]), d = +m[3]; if (!(v > 0) || d < 1 || d > 31) return null; const e = achaEmp(m[1]); const c = { id: uid(), n: m[1][0].toUpperCase() + m[1].slice(1), val: v, dia: d, emp: e?.id, pagos: {} }; CONTAS().push(c); return `Conta fixa criada: ${c.n}, ${brl(v)}, todo dia ${d}. Te lembro dois dias antes.`; }
    if ((m = s.match(/^paguei\s+(?:a\s+|o\s+)?(?:conta\s+)?(?:de\s+|da\s+|do\s+)?([^\d].*)$/i))) { const c = achaConta(m[1]); if (c) { if (contaSt(c).k === "ok") return `${c.n} já está paga este mês.`; pagar(c); return `${c.n} marcada como paga (${brl(+c.val)}). ${CONTAS().filter((x) => contaSt(x).k !== "ok").length} conta(s) em aberto no mês.`; } }
    if ((m = s.match(/^(gastei|paguei|comprei)\s+(r\$\s*)?([\d.,]+)\s*(reais)?\s*(?:em|no|na|de|com|pro|pra)?\s*(.*)$/i))) {
      const v = num(m[3]), desc = (m[5] || "Gasto").trim() || "Gasto"; if (!(v > 0)) return null;
      const emp = achaEmp(desc); if (emp) { S.tx.push({ id: uid(), d: hoje(), desc: desc[0].toUpperCase() + desc.slice(1), cat: "Despesas", val: v, tipo: "saida", emp: emp.id }); const t = empTot(emp.id); return `Despesa anotada em ${emp.n}: − ${brl(v)}.\nLucro da empresa no mês: ${brl(t.l)}.`; }
      const cat = guessCat(desc); S.tx.push({ id: uid(), d: hoje(), desc: desc[0].toUpperCase() + desc.slice(1), cat, val: v, tipo: "saida" });
      const lim = +S.orc[cat] || 0, gasto = mesTx().filter((x) => x.tipo === "saida" && x.cat === cat).reduce((a, x) => a + x.val, 0);
      return `Anotado: − ${brl(v)} em ${cat}.\nNo mês você já gastou ${brl(gasto)} em ${cat}${lim ? ` de ${brl(lim)} (${Math.round((gasto / lim) * 100)}%)` : ""}.`;
    }
    if ((m = s.match(/^(recebi|ganhei|entrou|entraram)\s+(r\$\s*)?([\d.,]+)\s*(reais)?\s*(?:de|do|da|com)?\s*(.*)$/i))) {
      const v = num(m[3]); if (!(v > 0)) return null; S.tx.push({ id: uid(), d: hoje(), desc: (m[5] || "Entrada").trim() || "Entrada", cat: "Outros", val: v, tipo: "entrada" }); return `Anotado: + ${brl(v)}. Saldo do mês: ${brl(totais().b)}.`;
    }
    if ((m = s.match(/^(agenda|agendar|marcar|marca|lembrete|lembra)\s*:?\s*(.*)$/i))) {
      const x = lerData(m[2]); if (!x.r) return "Me diga o compromisso, por exemplo: agenda sexta 10h reunião";
      // escrito de um jeito solto ("às 3 da tarde"): deixa a IA entender
      if (!deIA && !x.h && /\d|tarde|manh[ãa]|noite|meio.dia/i.test(x.r)) return null;
      const ev = { id: uid(), d: x.d || hoje(), h: x.h || "09:00", t: x.r.replace(/^(de|o|a|para|pra)\s+/i, "") }; S.ev.push(ev);
      return `Agendado: ${ev.t}\n${quando(ev.d)} às ${ev.h}.${x.h ? "" : " (Sem horário, coloquei 09:00.)"}`;
    }
    if ((m = s.match(/^(tarefa|fazer|to ?do)\s*:?\s*(.+)$/i))) { const e = achaEmp(m[2]); S.tasks.push({ id: uid(), t: m[2], ok: false, emp: e?.id }); return `Tarefa criada: ${m[2]}. Você tem ${S.tasks.filter((x) => !x.ok).length} pendente(s).`; }
    if ((m = s.match(/^(comi|almocei|jantei|lanchei|tomei caf[ée]( da manh[ãa])?)\s*:?\s*(.*)$/i))) {
      if (!saudeOk()) return "A Dieta está desligada porque refeições são dados de saúde. Para eu registrar, autorize no app em Ajustes > Privacidade e seus dados.";
      const k = m[3].match(/(\d+)\s*kcal/i), p = m[3].match(/(\d+)\s*g\s*(de\s*)?prot/i);
      if (!k) return null;
      const v = m[1].toLowerCase(), ref = v.startsWith("almo") ? "Almoço" : v.startsWith("jant") ? "Jantar" : v.startsWith("tomei") ? "Café da manhã" : "Lanche";
      S.meals.push({ id: uid(), d: hoje(), ref, desc: m[3].replace(k[0], "").replace(p?.[0] || "#", "").trim() || ref, kcal: +k[1], prot: p ? +p[1] : 0 });
      return `Registrado no ${ref.toLowerCase()}: ${k[1]} kcal.\nHoje: ${kcalHoje().k} de ${S.metaKcal} kcal.`;
    }
    if ((m = s.match(/^(nota|anota|anotar)\s*:?\s*(.+)$/i))) { S.notes.push({ id: uid(), t: m[2].slice(0, 40), b: m[2], u: Date.now() }); return "Nota salva em Notas."; }
    if ((m = s.match(/^(fiz|feito|marquei)\s+(.+)$/i))) { const h = S.hab.find((x) => x.n.toLowerCase().includes(m[2].toLowerCase()) || m[2].toLowerCase().includes(x.n.toLowerCase().split(" ")[0])); if (h) { h.done = h.done || {}; h.done[hoje()] = 1; return `Hábito marcado: ${h.n}.`; } }
    return null;
  }

  // O que a IA precisa saber para entender o pedido (o mesmo que o app manda)
  function contexto() {
    return `hoje é ${hoje()} (${DIAS[agora().getDay()]}); o que você sabe do usuário: ${MEM().map((x) => x.x).join("; ") || "nada"}; contas fixas: ${CONTAS().map((c) => c.n + " dia " + c.dia).join(", ") || "nenhuma"}; empresas: ${EMPS().map((e) => e.n).join(", ") || "nenhuma"}; saldo do mês ${brl(totais().b)}; próximos compromissos: ${proxEv(5).map((x) => x.d + " " + x.h + " " + x.t).join("; ") || "nenhum"}; tarefas pendentes: ${S.tasks.filter((x) => !x.ok).slice(0, 10).map((x) => x.t).join("; ") || "nenhuma"}.`;
  }

  return { interpretar, resumo, contexto };
}
