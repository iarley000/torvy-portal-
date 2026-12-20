// Versão do Torvy. Suba o número (e a mesma constante VERSAO no index.html) a cada atualização:
// na primeira volta do agendador depois de Implantar, o servidor avisa o dono e os convidados uma vez só
// (notificação no celular, e-mail e conversa do app).
export const VERSAO = "2.0";
export const NOVIDADES = {
  data: "20/12/2026",
  novo: [
    "Torvy 2.0: layout novo, com menu lateral, Calendário (dia, semana, mês e lista) e aviso de conflito de horário",
    "Meus cartões em carrossel, com a fatura de cada cartão e todas as faturas juntas",
    "Planejamento (qual é o seu objetivo), Importar, Projetos e metas com Book de conquistas, e Rotina com perguntas",
    "Botão Novo em tela cheia com poucos campos, e o Torvy flutuante (segure e arraste) em tela cheia ou fixo ao lado",
    "Ajustes: 4 paletas com claro e escuro, e a sua cor em RGB, salva na conta e usada nos relatórios",
    "Avisos só por notificação do app e por e-mail. O Torvy não usa mais o WhatsApp",
  ],
  testar: [
    "Abra o app e confira em Ajustes: Versão 2.0",
    "Ajustes > Sua cor: escolha uma cor, veja a prévia e salve",
    "Aperte N para o Novo e C para o Torvy; botão direito num dia do calendário",
  ],
  // Só para o dono: o que falta configurar
  pendenteDono: [
    "Conferir em /saude: avisos automáticos OK, criptografia LIGADA, e-mail pronto",
    "Cadastrar e-mail em todas as contas antes de encerrar o número do WhatsApp",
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
