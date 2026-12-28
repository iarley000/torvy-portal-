// Versão do Torvy. Suba o número (e a mesma constante VERSAO no index.html) a cada atualização:
// na primeira volta do agendador depois de Implantar, o servidor avisa o dono e os convidados uma vez só
// (notificação no celular, e-mail e conversa do app).
export const VERSAO = "2.2";
export const NOVIDADES = {
  data: "28/12/2026",
  novo: [
    "Importar lê a planilha do banco (.xlsx), além de CSV, OFX e PDF. Também dá para anexar na conversa",
    "Antes de salvar, abre uma prévia: desmarque o que não é seu e acerte as categorias",
    "Planejamento > Próximos meses: quanto você já tem para pagar em cada mês, com a fatura e as parcelas abertas item por item",
    "Na fatura seguinte, as parcelas não contam duas vezes e o que você tirou já vem desmarcado",
    "Aviso quando a fatura do cartão vence hoje ou amanhã",
    "Assessor financeiro: o Torvy faz as contas (sobra dos próximos meses, parcelas que acabam, padrões de gasto, aperto e plano) e a IA explica, sem inventar número",
    "\"E se...\": pergunte \"e se eu parcelar um celular de 1.200 em 3x?\" e veja se cabe, mês a mês, sem gravar nada",
    "Depois de importar, a IA analisa o arquivo: confere o total, organiza os gastos, mostra o que acaba e dá o próximo passo",
    "Celular sem a barra de baixo: puxe da esquerda para a direita para abrir o menu e da direita para a esquerda para ir à próxima aba",
    "Cartão com os 4 últimos dígitos (vem do arquivo da fatura ou você informa). Quando faltar algo importante, o Torvy avisa e pergunta; dá para responder \"não vou informar\"",
    "IA mais forte para análises, PDF, fotos e perguntas abertas, com pesquisa na internet quando precisa",
    "Chamada de voz com o Torvy: você fala, ele responde em voz e volta a escutar. Escolha voz feminina ou masculina e a velocidade",
    "Cérebro: a IA faz o diagnóstico do app, responde qualquer pergunta e pode mexer nos seus dados quando você pedir",
  ],
  testar: [
    "Importar > Escolher arquivo: abra a planilha da sua fatura e confira se o total bate",
    "Desmarque uma compra que não é sua, salve e toque em Ver próximos meses",
    "Pergunte ao Torvy: como fecha o mês que vem? e: e se meu salário vier 500 a menos?",
    "Na conversa, toque no telefone e faça uma pergunta falando",
  ],
  // Só para o dono: o que falta configurar
  pendenteDono: [
    "Colar o código novo no Cloudflare e Implantar (o servidor também mudou nesta versão)",
    "Conferir em /saude: versão 2.2 e avisos automáticos OK",
    "Opcional: MODELO_FORTE muda o modelo das análises (padrão claude-opus-5-6) e PESQUISA=nao desliga a pesquisa na internet",
  ],
};
export function textoVersao(dono) {
  const N = NOVIDADES, l = (t, a) => (a?.length ? `\n\n*${t}*\n` + a.map((x) => "- " + x).join("\n") : "");
  return `*Torvy atualizado: versão ${VERSAO}* (${N.data})` + l("Novidades", N.novo) + l("Para testar", N.testar) + (dono ? l("Falta você conferir", N.pendenteDono) : "") +
    "\n\nSe o app já estava aberto, feche e abra de novo. Achou erro? Conte para o Torvy na conversa do app.";
}
// Uma vez por versão (a marca no banco segura duas voltas do agendador ao mesmo tempo).
export async function avisarVersaoNova(env, { lerEstado, gravar, dispararAviso, enviarEmail, emailDaConta, destinosRelatorio, emailHtml, maxChat = 200, agoraMs = Date.now() }) {
  const ins = await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES ('versao:avisada', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u WHERE dados.v <> excluded.v").bind(VERSAO, agoraMs).run();
  if (!(ins?.meta?.changes > 0)) return [];
  const r = await env.DB.prepare("SELECT k FROM dados WHERE k = 'estado' OR (k >= 'estado:' AND k < 'estado;')").all(), feitos = [];
  if (!(r.results || []).length) { await env.DB.prepare("DELETE FROM dados WHERE k = 'versao:avisada'").run(); return []; } // ninguém ainda: avisa na próxima volta
  for (const { k } of r.results || []) {
    try {
      const dono = k === "estado", texto = textoVersao(dono);
      let S;
      for (let t = 0; t < 3; t++) {
        const e = await lerEstado(env, k); S = e.S;
        if (!e.u && !dono) break; // conta sem dados ainda
        S.chat = Array.isArray(S.chat) ? S.chat : [];
        S.chat.push({ w: "bot", x: texto, ts: agoraMs, via: "versao" }); S.chat = S.chat.slice(-maxChat);
        if (await gravar(env, S, e.u, k)) break;
      }
      const res = await dispararAviso(env, k, { ...S, cfg: { ...(S.cfg || {}), notif: { ...(S.cfg?.notif || {}), canal: "push" } } }, texto, agoraMs); // o e-mail sai logo abaixo, uma vez só
      let mail = 0;
      if (env.RESEND_API_KEY) for (const e of await destinosRelatorio(env, k, S, emailDaConta)) mail += (await enviarEmail(env, e, `Torvy atualizado: versão ${VERSAO}`, emailHtml(`Versão ${VERSAO} no ar`, texto.replace(/\*/g, ""), "Abrir o Torvy", (env.APP_URL || "https://torvy.com.br/").replace(/#.*$/, ""), ""), texto.replace(/\*/g, ""))) ? 1 : 0;
      feitos.push({ k, push: res.push, mail });
    } catch (e) { console.error("aviso de versão", k, e?.message); }
  }
  return feitos;
}
