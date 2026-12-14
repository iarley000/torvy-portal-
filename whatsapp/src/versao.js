// Versão do Torvy. Suba o número (e a mesma constante VERSAO no index.html) a cada atualização:
// na primeira volta do agendador depois de Implantar, o servidor avisa o dono e os convidados uma vez só
// (WhatsApp dentro da janela de 24 h, notificação no celular, e-mail e conversa do app).
export const VERSAO = "1.20";
export const NOVIDADES = {
  data: "14/12/2026",
  novo: [
    "Assessor do mês em Finanças: diz se o mês fecha no azul e quanto dá para gastar por dia",
    "Contas a receber, filtros de contas (fixas, parceladas, do cartão) e saldo dos cartões",
    "Site começa vazio: cada parte aparece quando você preenche",
    "O que você grava ou apaga pelo WhatsApp aparece igual no app (e o contrário)",
    "Avisos e lembretes saem sozinhos, mesmo com o app fechado",
    "Pergunta de apagar legível no tema escuro",
  ],
  testar: [
    "Abra o app e confira em Ajustes: Versão 1.20",
    "Finanças: toque em + A receber e cadastre o salário",
    "Crie um lembrete para daqui a 3 minutos e feche o app",
  ],
  // Só para o dono: o que falta configurar
  pendenteDono: [
    "Conferir em /saude: avisos automáticos OK, criptografia LIGADA, e-mail pronto",
  ],
};
export function textoVersao(dono) {
  const N = NOVIDADES, l = (t, a) => (a?.length ? `\n\n*${t}*\n` + a.map((x) => "- " + x).join("\n") : "");
  return `*Torvy atualizado: versão ${VERSAO}* (${N.data})` + l("Novidades", N.novo) + l("Para testar", N.testar) + (dono ? l("Falta você conferir", N.pendenteDono) : "") +
    "\n\nSe o app já estava aberto, feche e abra de novo. Achou erro? Responda aqui contando o que aconteceu.";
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
      const res = await dispararAviso(env, k, S, texto, agoraMs);
      let mail = 0;
      if (env.RESEND_API_KEY) for (const e of await destinosRelatorio(env, k, S, emailDaConta)) mail += (await enviarEmail(env, e, `Torvy atualizado: versão ${VERSAO}`, emailHtml(`Versão ${VERSAO} no ar`, texto.replace(/\*/g, ""), "Abrir o Torvy", (env.APP_URL || "https://torvy.com.br/").replace(/#.*$/, ""), ""), texto.replace(/\*/g, ""))) ? 1 : 0;
      feitos.push({ k, zap: res.zap, push: res.push, mail });
    } catch (e) { console.error("aviso de versão", k, e?.message); }
  }
  return feitos;
}
