// Organização pronta do arquivo importado, feita no aparelho e sem IA: para onde foi o dinheiro, o que ainda vem e o que fazer.
// itens: [{ n, v, d, cat, p, rep, conta, taxa }], com v < 0 = saiu e v > 0 = entrou. O resultado é um objeto pequeno, que pode ser guardado.
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const cent = (v) => Math.round(v * 100) / 100 || 0, din = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const norm = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const idx = (mk) => +mk.slice(0, 4) * 12 + +mk.slice(5, 7) - 1, mais = (mk, k) => { const n = idx(mk) + k; return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`; };
const nomeMes = (mk, h) => MESES[+mk.slice(5, 7) - 1] + (mk.slice(0, 4) === h.slice(0, 4) ? "" : " de " + mk.slice(0, 4));
const lista = (l) => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " e " + l.at(-1));
const soma = (l, f = (x) => x.v) => cent(l.reduce((a, x) => a + f(x), 0));
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
// a conta cai no mês mk?
const cai = (c, mk) => { const i = idx(mk) - idx(c.ini || mk); return i >= 0 && (!c.parc || i < c.parc); };

// de onde veio: só o nome da loja ou da maquininha ("Jim.com, compra de 08/08" e "Mercado Pago (Pix no crédito)" viram Jim.com e Mercado Pago)
const origem = (n) => String(n || "").replace(/\s*(,|·|\().*$/, "").trim() || String(n || "");
const VALE = /\b(vr|va|vale (alimentacao|refeicao)|ticket (alimentacao|refeicao)|alimentacao|refeicao)\b/;
export function organiza({ tipo, itens, hoje, venc = "", renda = 0 }) {
  const F = tipo === "fatura", h = hoje.slice(0, 7), R = { tipo, dicas: [], prox: [] }, dica = (peso, t) => R.dicas.push([peso, t]);
  const L = itens.filter((x) => !x.conta), C = itens.filter((x) => x.conta), sai = L.filter((x) => x.v < 0), ent = L.filter((x) => x.v > 0);
  const est = F ? soma(ent) : 0, saiu = cent(-soma(sai) - est), entrou = F ? 0 : soma(ent);
  const meses = [...new Set(L.map((x) => (x.d || "").slice(0, 7)).filter(Boolean))].sort(), nm = F ? 1 : Math.max(1, meses.length);
  const fixas = C.filter((x) => x.v < 0), aRecT = C.filter((x) => x.v > 0), comida = C.some((x) => x.v < 0 && x.cat === "Alimentação") || L.some((x) => x.v < 0 && x.cat === "Alimentação"),
    // vale de alimentação só paga comida: sem gasto de comida na lista, ele não entra na sobra
    vale = comida ? [] : aRecT.filter((x) => VALE.test(norm(x.n))), aRec = vale.length < aRecT.length ? aRecT.filter((x) => !vale.includes(x)) : aRecT, noMes = (l, mk) => l.filter((x) => cai(x.conta, mk));
  const abertas = noMes(fixas, h).filter((x) => x.conta.pago !== h), falta = cent(-soma(abertas)), receber = soma(noMes(aRec, h).filter((x) => x.conta.pago !== h));
  // para onde foi: o que já saiu ou, numa lista só de contas, o que sai por mês
  const mRef = noMes(fixas, h).length ? h : fixas.map((x) => x.conta.ini).sort()[0] || h, base = sai.length ? sai : noMes(fixas, mRef), tot = cent(-soma(base)), G = {}, OR = {};
  for (const x of base) { const c = (x.cat || "Outros") === "Outros" && !F && /\bfatura\b|^cartao\b/.test(norm(x.n)) ? "Fatura do cartão" : x.cat || "Outros"; G[c] = (G[c] || 0) - x.v; const o = origem(x.n); (OR[c] = OR[c] || {})[o] = (OR[c][o] || 0) - x.v; }
  R.cats = Object.entries(G).map(([n, v]) => [n, cent(v), tot ? Math.round((v / tot) * 100) : 0, Object.entries(OR[n]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([o, x]) => [o, cent(x)])]).sort((a, b) => b[1] - a[1]).slice(0, 10);
  R.maiores = [...base].sort((a, b) => a.v - b.v).slice(0, 5).map((x) => [x.n, cent(-x.v), x.d || ""]);
  const top = R.cats.find((c) => c[0] !== "Outros"), semNome = R.cats.find((c) => c[0] === "Outros");
  // próximos meses
  const M = F && /^\d{4}-\d\d/.test(venc) ? venc.slice(0, 7) : h, futF = (x, k) => (x.rep || (x.p && x.p[0] + k <= x.p[1]) ? -(x.v0 ?? x.v) : 0);
  // planilha com a coluna do cartão: a parcela da linha cai na próxima fatura e as outras vêm depois dela
  const CP = F ? [] : sai.filter((x) => x.cartao && x.p), K = {}; if (!F) for (const x of sai) if (x.cartao) K[x.cartao] = cent((K[x.cartao] || 0) - x.v);
  R.cartoes = Object.entries(K).sort((a, b) => b[1] - a[1]).slice(0, 6);
  for (let k = F ? 1 : 0; k <= 6; k++) { const mk = mais(M, k), v = F ? soma(sai, (x) => futF(x, k)) : cent(-soma(noMes(fixas, mk).filter((x) => x.conta.pago !== mk)) + soma(CP, (x) => (k >= 2 && x.p[0] + k - 1 <= x.p[1] ? -x.v : 0))); R.prox.push([mk, v, F ? 0 : soma(noMes(aRec, mk).filter((x) => x.conta.pago !== mk))]); }
  while (R.prox.length && !R.prox.at(-1)[1] && !R.prox.at(-1)[2]) R.prox.pop();
  if (!R.prox.some((x) => x[1] || x[2])) R.prox = [];
  while (!F && R.prox.length > 1 && !R.prox[0][1] && !R.prox[0][2]) R.prox.shift();
  // números do topo
  const mesN = meses.length === 1 ? nomeMes(meses[0], h) : "", sobra = cent(entrou - saiu);
  if (F) {
    R.kpi = [["Você paga", saiu], ["Vence", venc ? venc.split("-").reverse().join("/") : "a conferir"], ["Já marcado para " + nomeMes(mais(M, 1), h), R.prox[0]?.[1] || 0]];
    R.frase = `A sua parte é ${din(saiu)}, em ${plural(sai.length, "compra", "compras")}.${top ? ` O que mais pesou foi ${top[0]}: ${din(top[1])} (${top[2]}%).` : ""}`;
  } else if (L.length) {
    R.kpi = !entrou ? [["Saiu", saiu]] : !saiu ? [["Entrou", entrou]] : [["Entrou", entrou], ["Saiu", saiu], ["Sobrou", sobra, sobra < 0]]; if (!entrou && nm > 1 && !CP.length) R.kpi.push(["Média por mês", cent(saiu / nm)]); if (falta) R.kpi.push(["Falta pagar", falta]);
    const per = meses.length > 1 ? `De ${nomeMes(meses[0], h)} a ${nomeMes(meses.at(-1), h)}` : mesN ? `Em ${mesN}` : "No arquivo";
    R.frase = !entrou ? `${per} você gastou ${din(saiu)}${nm > 1 && !CP.length ? `, média de ${din(cent(saiu / nm))} por mês` : ""}.` : !saiu ? `${per} entraram ${din(entrou)}.` : `${per} entraram ${din(entrou)} e saíram ${din(saiu)}. ${sobra >= 0 ? `Sobraram ${din(sobra)}` : `Faltaram ${din(-sobra)}`}${nm > 1 ? ` (${din(cent(Math.abs(sobra) / nm))} por mês)` : ""}.`;
    if (top && saiu) R.frase += ` O que mais pesou foi ${top[0]}: ${din(top[1])} (${top[2]}%).`;
  } else {
    const pm = -soma(noMes(fixas, mRef)), rm = soma(noMes(aRec, mRef)), cr = mRef === h ? "neste mês" : "em " + nomeMes(mRef, h);
    R.kpi = []; if (rm) R.kpi.push(["Entra em " + nomeMes(mRef, h), rm]); if (fixas.length) R.kpi.push(["Contas de " + nomeMes(mRef, h), pm]); if (rm && fixas.length) R.kpi.push(["Sobra", cent(rm - pm), rm < pm]); if (falta) R.kpi.push(["Falta pagar", falta]); if (receber && !rm) R.kpi.push(["A receber", receber]);
    R.frase = (fixas.length ? `${noMes(fixas, mRef).length === 1 ? "É" : "São"} ${plural(noMes(fixas, mRef).length, "conta", "contas")}, ${din(pm)} ${cr}.` : "") + (aRec.length ? ` ${plural(aRec.length, "valor", "valores")} a receber, ${din(soma(aRec))} no total.` : "") + (fixas.length && falta && falta !== pm ? ` Já foram pagos ${din(cent(pm - falta))}.` : "");
    if (aRec.length < aRecT.length) R.frase += ` O vale de ${din(soma(noMes(vale, mRef)) || soma(vale))} ficou fora da sobra, porque só paga alimentação.`;
    if (top && tot && fixas.length > 2) R.frase += ` O que mais pesa é ${top[0]}: ${din(top[1])} (${top[2]}%).`;
  }
  R.frase = R.frase.trim(); const corta = (c) => /^(Alimentação|Transporte|Compras|Lazer|Beleza|Assinaturas)$/.test(c[0]);
  // o que fazer: só com número do próprio arquivo, do mais urgente para o menos
  const prox = [...abertas].filter((x) => x.conta.dia && !x.conta.semDia).sort((a, b) => a.conta.dia - b.conta.dia), dh = +hoje.slice(8, 10), atr = prox.filter((x) => x.conta.dia < dh), vem = prox.find((x) => x.conta.dia >= dh);
  if (atr.length) dica(100, `${atr.length === 1 ? "Passou do dia" : "Passaram do dia"} e ainda não ${atr.length === 1 ? "está paga" : "estão pagas"}: ${lista(atr.slice(0, 3).map((x) => `${x.n} (${din(-x.v)}, dia ${x.conta.dia})`))}. Se já pagou, marque como paga na Carteira.`);
  if (vem) dica(90, `A próxima conta é ${vem.n}: ${din(-vem.v)}, dia ${vem.conta.dia}.`);
  const JUROS = /\bjuros\b|\bmulta\b|encargo|rotativo|\biof\b|anuidade|\btarifa\b|cheque especial|mora\b/, ju = sai.filter((x) => JUROS.test(norm(x.n)) || x.taxa), jt = -soma(ju);
  if (jt > 0) dica(95, `Você pagou ${din(jt)} em juros, multas ou tarifas (${lista([...new Set(ju.map((x) => x.n))].slice(0, 3))}). ${F ? "Pagar a fatura inteira até o vencimento evita os juros" : "Ligue para o banco e peça para tirar ou reduzir"}.`);
  const V = {}, dup = []; for (const x of sai) { if (x.p || -x.v < 15) continue; const k = `${norm(x.n)}|${x.v}|${x.d}`; V[k] = (V[k] || 0) + 1; if (V[k] === 2) dup.push(x); }
  if (dup.length) dica(80, `${dup.length === 1 ? "Uma cobrança aparece" : `${dup.length} cobranças aparecem`} mais de uma vez no mesmo dia: ${lista(dup.slice(0, 2).map((x) => `${x.n} (${din(-x.v)})`))}. Confira se não foi cobrado em dobro.`);
  const rm = noMes(aRec, h).length ? soma(noMes(aRec, h)) : 0, rd = renda || (F ? 0 : rm || cent(entrou / nm)), sm = F ? saiu : cent(saiu / nm + (L.length ? 0 : -soma(noMes(fixas, mRef))));
  if (F && rd > 0 && saiu / rd >= 0.3) dica(85, `Esta fatura leva ${Math.round((saiu / rd) * 100)}% do que você recebe por mês (${din(rd)}). Tente deixar a próxima abaixo de ${din(cent(rd * 0.3))}, que é 30%.`);
  else if (!F && rd > 0 && sm > rd) dica(88, `Sai mais do que entra: faltam ${din(cent(sm - rd))}${nm > 1 || !L.length ? " por mês" : ""}.${top && corta(top) ? ` Comece cortando em ${top[0]}, que leva ${din(cent(sai.length ? top[1] / nm : top[1]))}${nm > 1 || !L.length ? " por mês" : ""}.` : ""}`);
  else if (!F && rd > 0 && rd - sm >= 50 && sai.length) dica(35, nm > 1 ? `Sobram ${din(cent(rd - sm))} por mês, em média. Separe esse valor no dia em que o dinheiro entra, antes de gastar.` : `Até aqui sobraram ${din(cent(rd - sm))}. Separe uma parte agora, antes de gastar.`);
  // parcelas: quanto falta e quando alivia
  const P = F ? sai.filter((x) => x.p && x.p[0] < x.p[1]).map((x) => ({ n: x.n, v: -(x.v0 ?? x.v), fim: mais(M, x.p[1] - x.p[0]), q: x.p[1] - x.p[0] })) : fixas.filter((x) => x.conta.parc > 1).map((x) => { const fim = mais(x.conta.ini, x.conta.parc - 1); return { n: x.n, v: -x.v, fim, q: Math.max(0, Math.min(x.conta.parc, idx(fim) - idx(h) + (x.conta.pago === h ? 0 : 1))) }; }).filter((x) => x.q);
  R.parc = cent(P.reduce((a, x) => a + x.v * x.q, 0));
  if (P.length) { const pf = P.map((x) => x.fim).sort()[0], ac = P.filter((x) => x.fim === pf), ult = P.map((x) => x.fim).sort().at(-1); dica(70, `Ainda faltam ${din(R.parc)} em ${F ? plural(P.length, "compra parcelada", "compras parceladas") : plural(P.length, "parcelamento", "parcelamentos")}, até ${nomeMes(ult, h)}. ${ac.length === 1 ? `${ac[0].n} acaba` : `${ac.length} acabam`} em ${nomeMes(pf, h)} e ${ac.length === 1 ? "libera" : "liberam"} ${din(cent(ac.reduce((a, x) => a + x.v, 0)))} por mês.`); }
  const as = [...sai, ...fixas].filter((x) => x.cat === "Assinaturas"), an = [...new Set(as.map((x) => x.n))], at = cent(-soma(as) / (sai.some((x) => x.cat === "Assinaturas") ? nm : 1));
  if (an.length && at > 0) dica(50, `Assinaturas somam ${din(at)} por mês, ${din(cent(at * 12))} por ano: ${lista(an.slice(0, 4))}${an.length > 4 ? ` e mais ${an.length - 4}` : ""}. Cancele a que você não usa.`);
  const O = {}; for (const x of sai) if (!x.p && !x.rep && x.cat !== "Assinaturas") { const k = norm(x.n).replace(/[\d*#.-]+/g, " ").replace(/\s+/g, " ").trim(); (O[k] = O[k] || []).push(x); }
  const rp = Object.entries(O).filter(([k, l]) => k && l.length >= Math.max(3, nm + 1)).map(([, l]) => [l[0].n, l.length, -soma(l)]).sort((a, b) => b[2] - a[2])[0];
  if (rp && rp[2] >= saiu * 0.04) dica(55, `${rp[0]} aparece ${rp[1]} vezes e soma ${din(rp[2])}. Combinar um limite por semana para isso já muda o mês.`);
  if (semNome && semNome[2] >= 35 && sai.length > 2) dica(60, `${semNome[2]}% (${din(semNome[1])}) está sem categoria, porque o arquivo não diz o que foi comprado. ${sai.filter((x) => (x.cat || "Outros") === "Outros" && /^(mercado pago|infinitepay|jim\.com|pagbank|picpay|stone|sumup|ton) ·/i.test(x.n)).length > 2 ? "São compras em maquininhas. " : ""}Escolha a categoria em Conferir para o resumo ficar completo.`);
const ct = R.cats.find(corta); if (ct && sai.length && ct[2] >= 15 && ct[1] / nm >= 150) dica(30, `Onde dá para cortar: ${ct[0]}, ${din(ct[1])} (${ct[2]}%). Reduzir 10% daí deixa ${din(cent((ct[1] / nm) * 0.1))}${nm > 1 ? " por mês" : ""} no seu bolso.`);
  const FC = /fatura|cartao de credito|\bint (visa|master)|pagto cartao|pgto cartao/, fc = F ? [] : sai.filter((x) => !x.cartao && FC.test(norm(x.n)));
  if (fc.length) dica(65, `${din(cent(-soma(fc)))} foi pagamento de cartão. Importe também a fatura para ver o que foi comprado.`);
  R.dicas = R.dicas.sort((a, b) => b[0] - a[0]).slice(0, 4).map((x) => x[1]);
  R.renda = rd; R.n = itens.length; R.saiu = saiu; R.entrou = entrou; R.falta = falta;
  return R;
}
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const mesCurto = (mk) => MESES[+mk.slice(5, 7) - 1].replace(/^./, (c) => c.toUpperCase()) + (mk.slice(5, 7) === "01" ? " " + mk.slice(0, 4) : "");
// blocos: para onde foi, próximos meses e o que fazer. completo = com os maiores gastos (página da organização)
export function orgHtml(r, completo = false) {
  const mx = Math.max(1, ...r.prox.map((x) => x[1])), sec = (t, x) => `<section class="relSec"><h3>${t}</h3>${x}</section>`, out = [];
  const barra = (n, v, p, x = "") => `<div class="bar"><span>${esc(n)}</span><div class="track"><span style="width:${Math.max(2, p)}%"></span></div><span class="num">${din(v)}${x}</span></div>`;
  if (r.cats.length) out.push(sec(r.saiu ? "Para onde foi o dinheiro" : "Para onde vai o dinheiro", `<div class="rows">${r.cats.slice(0, completo ? 10 : 5).map(([n, v, p, o]) => barra(n === "Outros" ? "Sem categoria" : n, v, p) + (o?.length && (completo || n === "Outros") ? `<small class="mut orgO">${o.map(([a, b]) => `${esc(a)} ${din(b)}`).join(" · ")}</small>` : "")).join("")}</div>`));
  if (r.cartoes?.length) out.push(sec("Por cartão", `<ul class="relLista">${r.cartoes.map(([n, v]) => `<li><span class="grow">${esc(n)}</span><b>${din(v)}</b></li>`).join("")}</ul>`));
  if (r.prox.length) out.push(sec(r.tipo === "fatura" ? "Já marcado para os próximos meses" : "Próximos meses", `<div class="rows">${r.prox.map(([mk, v, e]) => barra(mesCurto(mk), v, Math.round((v / mx) * 100), e ? `<small class="mut orgE">entra ${din(e)}</small>` : "")).join("")}</div>`));
  if (r.dicas.length) out.push(sec("O que fazer agora", `<ul class="orgD">${r.dicas.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`));
  if (completo && r.maiores.length > 1) out.push(sec("Maiores gastos", `<ul class="relLista">${r.maiores.map(([n, v, d]) => `<li>${d ? `<span class="mut">${esc(d.slice(8, 10) + "/" + d.slice(5, 7))}</span>` : ""}<span class="grow">${esc(n)}</span><b>${din(v)}</b></li>`).join("")}</ul>`));
  return out.join("");
}
export const orgKpi = (r) => `<div class="relKpi">${r.kpi.map(([n, v, neg]) => `<div><span>${esc(n)}</span><b class="${neg ? "neg" : ""}">${esc(typeof v === "number" ? din(v) : v)}</b></div>`).join("")}</div>`;
// resposta pronta para a conversa (tabela com | e negrito com *)
export function orgTexto(r) {
  const l = (t) => String(t).replace(/[|*\n]/g, " "), out = [r.frase];
  if (r.cats.length) out.push("", r.saiu ? "*Para onde foi*" : "*Para onde vai*", ...r.cats.slice(0, 5).map(([n, v, p]) => `| ${l(n === "Outros" ? "Sem categoria" : n)} | ${din(v)} | ${p}% |`));
  const so = r.cats.find((c) => c[0] === "Outros")?.[3]; if (so?.length) out.push("", `Sem categoria veio de: ${so.map(([a, b]) => `${l(a)} ${din(b)}`).join(", ")}. Me diga o que foi e eu separo.`);
  if (r.prox.length) out.push("", "*Próximos meses*", ...r.prox.filter((x) => x[1]).slice(0, 4).map(([mk, v]) => `| ${mesCurto(mk)} | ${din(v)} |`));
  if (r.dicas.length) out.push("", "*O que fazer agora*", ...r.dicas.slice(0, 3).map((t) => "• " + l(t)));
  return out.join("\n");
}
