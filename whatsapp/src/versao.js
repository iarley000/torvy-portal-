// Versão do Torvy. Suba o número (e a mesma constante VERSAO no index.html) a cada atualização:
// na primeira volta do agendador depois de Implantar, o servidor avisa o dono e os convidados uma vez só
// (notificação no celular, e-mail e conversa do app).
export const VERSAO = "2.14";
export const NOVIDADES = {
  data: "30/12/2026",
  novo: [
    "A planilha com a fatura num valor só e as compras em outra aba entra compra por compra, com a loja de cada uma e o mesmo total por mês",
    "Pergunte no chat quanto você gasta com moradia, alimentação ou qualquer categoria: o app soma cada uma, deste mês e dos próximos, e a IA responde com o número pronto",
    "Importar planilha ficou muito mais preciso: lê todas as abas, entende quando cada conta começa e acaba, não conta duas vezes o que só repete o total e avisa se a soma não bater",
    "Comunicados do Torvy: avisos importantes chegam por notificação e e-mail e ficam guardados em Notificações. Dá para desligar em Plugins > Lembretes e notificações",
    "Três pontinhos em tudo o que você cria à mão, com Editar, Reagendar e Excluir",
    "Contas e salário pedem a data e se repetem (até 24 vezes): ficam em dia até o vencimento",
    "Criar conta só com o link do app: a pessoa preenche nome, e-mail e senha e confirma com um código de 6 números que chega no e-mail",
    "O assistente sabe explicar o Torvy inteiro: como criar conta, convidar, importar, receber avisos e o que tem em cada página",
    "Corrigido o erro que fazia o assistente responder pelo caminho reserva",
    "O chat faz na hora o que você pede do seu jeito: gasto, conta, compromisso, lembrete e tarefa. Se faltar o dia ou o valor, ele pergunta",
    "Importar entrega o resumo pronto: para onde foi o dinheiro, os próximos meses e o que fazer",
    "Um chat só, que sabe de tudo: histórico das conversas, busca, fixadas, projetos e memória, com um agente para cada assunto",
    "Tarefas em segundo plano: peça um plano ou uma análise, continue usando o app e receba um aviso quando ficar pronto",
  ],
  testar: [
    "No chat, pergunte \"quais são meus gastos com moradia, alimentação e os demais?\"",
    "Em Importar, escolha a sua planilha de contas e confira na prévia as abas lidas e o total de cada mês",
    "Saia do app, toque em \"Criar conta\" na tela de entrar e faça o cadastro com outro e-mail seu",
    "No chat, pergunte \"qual o processo que meus convidados passam para criar uma conta?\"",
    "No chat, escreva \"gastei 20 no uber e me lembra de pagar a luz amanhã às 9h\"",
    "No chat, escreva \"analise meu mês em segundo plano\", feche a conversa e espere o aviso",
  ],
  // Só para o dono: novidades da área do administrador
  novoDono: [
    "Cérebro resumido em blocos com setinha: Pessoas, Agentes, Comunicados, Saúde do app e IA do app",
    "Toque num agente do funil para falar com ele: ele sabe os erros registrados na área dele",
    "Comunicados: converse com a IA, veja o aviso pronto no padrão Torvy e toque em Publicar",
  ],
  // Só para o dono: o que falta configurar
  pendenteDono: [
    "Ative as notificações no aparelho (Plugins), para o aviso de tarefa pronta chegar com o app fechado",
  ],
};
export function textoVersao(dono) {
  const N = NOVIDADES, l = (t, a) => (a?.length ? `\n\n*${t}*\n` + a.map((x) => "- " + x).join("\n") : "");
  return `*Torvy atualizado: versão ${VERSAO}* (${N.data})` + l("Novidades", N.novo) + (dono ? l("No Cérebro", N.novoDono) : "") + l("Para testar", N.testar) + (dono ? l("Falta você conferir", N.pendenteDono) : "") +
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
