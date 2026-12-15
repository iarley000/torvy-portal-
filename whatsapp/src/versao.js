// Versão do Torvy. Suba o número (e a mesma constante VERSAO no index.html) a cada atualização:
// na primeira volta do agendador depois de Implantar, o servidor avisa o dono e os convidados uma vez só
// (notificação no celular, e-mail e conversa do app; nunca pelo WhatsApp, que é só para o que a pessoa pede).
export const VERSAO = "1.21";
export const NOVIDADES = {
  data: "15/12/2026",
  novo: [
    "WhatsApp anota certo: valores (1.200, 2 mil), datas (ontem, 13/12), compras parceladas em 1 lançamento por mês e nada duplicado",
    "Foto, print e PDF lidos por inteiro (compra em 2x vira parcelada); também Word, Excel, PowerPoint, áudio, localização e contato",
    "Cartão sem cadastro: \"gastei 50 no cartão Visa do João\" já guarda o cartão",
    "Cada especialista responde e grava só a sua parte: Torvy (finanças), Rafael (treino), Marina (dieta), Bruno (rotina e agenda)",
    "Relatório em Word com a marca Torvy em cada página do app, no WhatsApp (\"relatório financeiro\") e todo dia no seu horário",
    "App mais limpo: um campo só para acrescentar, igual ao WhatsApp",
    "Avisos na hora exata e alerta forte no iPhone e Android (Pushover)",
  ],
  testar: [
    "Mande no WhatsApp: relatório todo dia às 7h",
    "Mande um print de uma compra parcelada e confira em Finanças",
    "No app, abra Finanças e toque em Exportar relatório",
  ],
  // Só para o dono: o que falta configurar
  pendenteDono: [
    "Criar o segredo QSTASH_TOKEN (Upstash, grátis) para os avisos na hora exata",
    "Opcional: PUSHOVER_TOKEN para o alerta forte",
    "Conferir em /saude: avisos automáticos OK",
  ],
};
export function textoVersao(dono) {
  const N = NOVIDADES, l = (t, a) => (a?.length ? `\n\n*${t}*\n` + a.map((x) => "- " + x).join("\n") : "");
  return `*Torvy atualizado: versão ${VERSAO}* (${N.data})` + l("Novidades", N.novo) + l("Para testar", N.testar) + (dono ? l("Falta você conferir", N.pendenteDono) : "") +
    "\n\nSe o app já estava aberto, feche e abra de novo. Achou erro? Responda aqui contando o que aconteceu.";
}
// Uma vez por versão (a marca no banco segura duas voltas do agendador ao mesmo tempo).
export async function avisarVersaoNova(env, { lerEstado, gravar, dispararAviso, enviarEmail, emailDaConta, destinosRelatorio, emailHtml, maxChat = 200, agoraMs = Date.now(), limite = +env.AVISOS_POR_VOLTA || 10 }) {
  const feito = await env.DB.prepare("SELECT v FROM dados WHERE k = 'versao:avisada'").first().catch(() => null);
  if (feito?.v === VERSAO) return [];
  const r = await env.DB.prepare("SELECT k FROM dados WHERE k = 'estado' OR (k >= 'estado:' AND k < 'estado;')").all(), feitos = [];
  if (!(r.results || []).length) return []; // ninguém ainda: avisa na próxima volta
  // Marca por conta (uma vez por versão, mesmo com duas voltas ao mesmo tempo) e no máximo "limite" contas por volta:
  // no plano grátis do Cloudflare cada volta só pode chamar 50 endereços de fora. O resto vai nas voltas seguintes.
  for (const { k } of r.results || []) {
    if (feitos.length >= limite) { feitos.resta = true; break; }
    const ins = await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u WHERE dados.v <> excluded.v").bind("vav:" + k, VERSAO, agoraMs).run().catch(() => null);
    if (!(ins?.meta?.changes > 0)) continue;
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
      // Regras da Meta: aviso de versão não é pedido pela pessoa, então NÃO vai pelo WhatsApp (só app, notificação e e-mail)
      const res = await dispararAviso(env, k, { ...S, cfg: { ...(S.cfg || {}), notif: { ...(S.cfg?.notif || {}), canal: "push" } } }, texto, agoraMs);
      let mail = 0;
      if (env.RESEND_API_KEY) for (const e of await destinosRelatorio(env, k, S, emailDaConta)) mail += (await enviarEmail(env, e, `Torvy atualizado: versão ${VERSAO}`, emailHtml(`Versão ${VERSAO} no ar`, texto.replace(/\*/g, ""), "Abrir o Torvy", (env.APP_URL || "https://torvy.com.br/").replace(/#.*$/, ""), ""), texto.replace(/\*/g, ""))) ? 1 : 0;
      feitos.push({ k, zap: res.zap, push: res.push, mail });
    } catch (e) { console.error("aviso de versão", k, e?.message); }
  }
  if (!feitos.resta) await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES ('versao:avisada', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind(VERSAO, agoraMs).run().catch(() => {});
  return feitos;
}
