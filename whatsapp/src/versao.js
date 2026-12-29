// Versão do Torvy. Suba o número (e a mesma constante VERSAO no index.html) a cada atualização:
// na primeira volta do agendador depois de Implantar, o servidor avisa o dono e os convidados uma vez só
// (notificação no celular, e-mail e conversa do app).
export const VERSAO = "2.5";
export const NOVIDADES = {
  data: "28/12/2026",
  novo: [
    "Esqueci a senha funciona para todo mundo: quem tem conta recebe o link de senha nova, e quem foi convidado e ainda não criou a conta recebe o convite de novo",
    "O app avisa quando falta o e-mail completo na entrada e quando o envio de e-mails está com problema",
    "O código de entrada não se perde se o celular recarregar a página quando você vai olhar o e-mail",
    "O menu não abre mais por cima da tela de entrar",
  ],
  testar: [
    "Na entrada, toque em Esqueci a senha com o seu e-mail completo e veja se o link chega",
  ],
  // Só para o dono: o que falta configurar
  pendenteDono: [
    "Cérebro > Erros de entrada mostra quem não conseguiu entrar e por quê. Você recebe um aviso no segundo erro seguido e outro quando a entrada trava",
    "Cérebro > E-mails do app mostra se cada e-mail chegou, voltou ou nem foi enviado, com o motivo",
    "Cérebro > Convidar usuário: Copiar link do convite, para mandar você mesmo quando o e-mail não chega",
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
