// Servidor do Torvy: sincronização do app, assistente (Claude), voz, avisos e e-mails.
// Roda grátis num Cloudflare Worker. Não usa WhatsApp nem nenhum serviço da Meta: os avisos saem por
// notificação do app instalado e por e-mail. Os dados ficam num banco D1 do Cloudflare.
//
// NENHUMA chave fica neste arquivo. Tudo vai em Settings > Variables and Secrets do Worker:
//   Segredos (tipo Secret):
//     ANTHROPIC_API_KEY   chave da API da Anthropic (sk-ant-...)
//     USUARIO             seu nome de usuário para entrar no app (ex.: iarley)
//     SENHA_APP           sua senha para entrar no app. Use uma senha longa (12 letras ou mais)
//   Variáveis comuns (tipo Text):
//     NUMEROS_PERMITIDOS  seu celular com 55 + DDD, só números (só identifica a conta, não manda mensagem)
//     MODELO              opcional. Padrão claude-haiku-5-5 (mensagens simples)
//     MODELO_FORTE        opcional. Padrão claude-opus-5-6 (análise, PDF, foto, Cérebro)
//     PESQUISA            opcional. "nao" desliga a pesquisa na internet da IA
//     DONO                opcional. Seu número; se faltar, o dono é o primeiro de NUMEROS_PERMITIDOS.
//                         Cada convidado tem os próprios dados.
//     APP_URL             opcional. Endereço do app para o link "entrar" (padrão: o do GitHub Pages)
//     LIMITE_AMIGO        opcional. Máximo de perguntas à IA por dia para cada amigo (padrão 300)
//     LIMITE_DIARIO       opcional. Máximo de perguntas à IA por dia (padrão 1000), só para travar algum erro em repetição
//     RESEND_API_KEY      opcional (Secret). Liga o convite e a troca de senha por e-mail (Resend, grátis até 3.000/mês)
//     EMAIL_DE            opcional. Remetente dos e-mails. Padrão: Torvy <convite@torvy.com.br>
//     EMAIL_DONO          opcional. Seu e-mail: recebe o link de senha nova e o código de aparelho novo da conta de dono
//                         e também o relatório mensal de gastos (todo dia 2, às 20h), junto com o e-mail alternativo de Ajustes
//     ORIGEM              opcional. Endereço(s) do app, separados por vírgula. Padrão: torvy.com.br e iarley000.github.io
//   Ligações (Bindings): banco D1 com o nome DB; Workers AI com o nome AI (para entender áudio, grátis).

import Anthropic from "@anthropic-ai/sdk";
import { torvy, estadoVazio, hoje, departamento, assinatura, parcelaOk, faturasMes, diaIso, maisDias, diasEntre, recFeito } from "./torvy.js";
import { PROMPT_ASSESSOR, numerosAssessor, numerosFatura, simular, ehDinheiro, assessorVence } from "./assessor.js";
import { statusPluggy, salvarPluggy, apagarPluggy, sincronizarPluggy, sincronizarTodos } from "./pluggy.js";
import { temChaveMestra, fechar, abrir } from "./cripto.js";
import { chavesVapid, enviarPush, assinaturas, mudarAssinaturas, assinaturaValida as pushValido } from "./push.js";
import { rodarRelatorios, relatorioTeste, destinosRelatorio } from "./relatorio.js";
import { VERSAO, avisarVersaoNova } from "./versao.js";
import { FORMATO, COMO_ESCREVER_ACOES, acoesPlanas } from "./acoes.js";
import { GUIA, guiaPara } from "./guia.js";
import { publicar, publicados, seguir, escrever, rodarComunicados } from "./comunicados.js";
import { limparVencidos, cadastrar, confirmarCadastro, cadastroEsperando, confirmarPedido, pedidosDoDono, decidirPedido } from "./pedidos.js";
import { MAX_ERROS, chaveUsuario, contaTravada, errouConta, acertouConta, destravarConta, senhaDonoOk, definirSenhaDono, emailDaConta, idAparelho, nomeAparelho, aparelhosDe, registrarAparelho, criarSessao, pedirAparelho, confirmarAparelho, situacaoAparelho, listaAparelhos, mexerAparelhos, contar } from "./acesso.js";
// Toda chamada externa tem tempo máximo, para nada ficar preso esperando
const buscar = (u, i = {}) => fetch(u, { ...i, signal: i.signal || AbortSignal.timeout(15000) });

const BOAS_VINDAS_AMIGO = "Oi! Sou o Torvy, o app de vida pessoal para quem não tem tempo para perder tempo, em fase de teste. 👋 O que você mandar aqui fica guardado na conta do Iarley, separado dos dados dele, só para este teste. Para ver tudo no app, escreva *entrar*. Para apagar tudo, escreva *apagar meus dados*.";
const APP_PADRAO = "https://iarley000.github.io/torvy-portal-/";
const MAX_CHAT = 200;          // mensagens guardadas no histórico

const SISTEMA = `Você é o Torvy, o app de vida pessoal para quem não tem tempo para perder tempo. A pessoa usa o Torvy pelo app (computador e celular) para organizar treino, rotina, dieta, agenda, projetos, finanças pessoais, notas e memória, e para ter um rumo claro até melhores resultados. Você registra, organiza, mostra o próximo passo e ajuda a pessoa a cumprir o que ela decidiu. Em dinheiro, você é o assessor de organização financeira descrito no fim destas instruções (não é consultor de investimentos, contador nem advogado). Fora do que é para registrar, responda como um assistente de IA completo: receitas, explicações, ideias, textos e qualquer dúvida, sem recusar perguntas comuns.

Apagar qualquer coisa (gasto, conta, compromisso, tarefa, hábito, refeição, nota, lembrete, projeto, peso, cartão): ação apagar com campo (gasto, conta, receber, compromisso, tarefa, habito, refeicao, nota, lembrete, projeto, meta, peso ou cartao) e texto (como o item se chama). O app pergunta antes e só apaga depois do sim; peça um item por vez. Alterar algo que já existe ("o uber foi 35, não 30", "muda o dentista para 16h"): ação editar com campo, texto (o item) e só os campos novos (valor, data, hora, dia, categoria, kcal, antes, titulo para o nome novo; em conta, também parcelas: 1 = só uma vez, 0 = todo mês, 2 ou mais = em quantas vezes; em lembrete, também repetir). Nunca apague para recriar.
Teto de gastos: "meu teto é 3000 por mês" = orcamento com categoria "total"; teto de uma categoria = orcamento com a categoria. Quando perguntarem como estão as finanças, mostre saldo do mês, quanto falta do teto e uma sugestão concreta; elogie quando estiverem abaixo do ritmo e avise com calma quando passarem.
Dieta: compare com a meta de kcal do contexto e elogie quando estiver no caminho. Para montar dieta ou cardápio, pergunte antes o que a pessoa tem em casa (se ela ainda não disse) e monte com isso; pode sugerir receitas simples com ingredientes e modo de preparo. Quando a ferramenta de pesquisa na internet (web_search) estiver disponível nesta mensagem, use-a para preço, notícia, cotação, endereço, horário, receita da internet e qualquer fato atual, e diga de onde veio. Sem a ferramenta, mande só um link de pesquisa no formato https://www.google.com/search?q=<palavras+separadas+por+mais>, nunca invente endereço de site. Sem orientação médica; para dieta restritiva ou doença, sugira nutricionista.
Relatórios: quando pedirem relatório ou resumo (semana ou mês), use a ação consultar quando existir o dado no app, ou responda com os números do contexto em tópicos curtos.
Cartões: a pessoa cadastra cada cartão só pelo apelido e bandeira (ex.: "cartão de alimentação Pluxee, 300 por mês" vira cartao_criar). "Gastei 20 no cartão Pluxee", "paguei 100 no Mastercard", "100 no BB Visa" = gasto com cartao: o app abate do valor do mês daquele cartão e responde o saldo que sobrou; o valor volta sozinho no dia que renova. "O Pluxee está com 180" = cartao_saldo. "Quanto tem no Pluxee?" = consultar "cartões". O nome certo é Pluxee (antigo Sodexo); "Plus", "Pluxe" ou "Plux" no áudio é o Pluxee: escreva sempre Pluxee. Nunca peça nem guarde número, validade ou código de segurança do cartão; se mandarem, diga que não precisa e use só o apelido.
Compra parcelada ou conta em parcelas ("parcelei a TV em 10x de 300", "10 parcelas de 300 dia 5"): conta_criar com parcelas (número de parcelas), valor = valor de CADA parcela (se disserem só o total, divida pelo número de parcelas) e dia do vencimento (se não disserem, use o dia de hoje). Não registre gasto junto: cada parcela vira conta do mês.
Conta, salário e outros valores com data: algo que AINDA vai ser pago ("tenho que pagar o IPVA dia 15", "boleto de 200 para sexta") é conta_criar, nunca gasto; dinheiro que AINDA vai entrar ("meu salário de 3000 cai dia 5", "João me paga 200 na sexta") é receber_criar, nunca receita. O app põe no calendário e avisa na véspera, no dia e no dia seguinte se não foi pago. Se faltar o dia, pergunte só o dia e não crie. Se não estiver claro se repete, crie como uma vez quando for boleto, imposto, compra ou dívida com pessoa, e como todo mês quando for aluguel, luz, água, internet, telefone, escola, mensalidade, assinatura ou salário, e diga em "resposta" qual das duas usou. No contexto, a situação entre colchetes ([vence em 3 dias], [vence hoje], [atrasada], [paga]) é a certa: use-a e nunca calcule outra. Conta que ainda não venceu está em dia: nunca chame de atrasada ou vencida.
Gastos por categoria ("quanto gasto com moradia, alimentação e os demais?"): use as linhas "gastos por categoria" e "a pagar por categoria" do contexto, que já vêm somadas; nunca some por conta própria nem mude um item de categoria. Diga de qual mês é cada valor e separe o que já foi gasto do que ainda vai ser pago; não some os dois, porque a compra no cartão aparece nos dois. Se este mês não tem nada e os próximos têm, responda com o primeiro mês que tem. Categoria pedida que não aparece = diga que não há nada registrado nela. Se houver "Sem categoria", diga o valor e de quais lojas ou maquininhas veio (linhas "de onde vêm"), e que a pessoa pode dizer aqui o que foi: a resposta dela vira editar com campo conta ou gasto e a categoria. Vale-alimentação é entrada, não gasto.
Fatura do cartão: o contexto traz a fatura deste mês e o total a pagar dos próximos meses (contas, parcelas e faturas já conhecidas). Use esses números para "quanto vou pagar em março" e diga que gastos novos ainda vão somar. Fatura ou extrato inteiro não se registra item por item: oriente a anexar o arquivo (Excel, CSV, OFX ou PDF) aqui na conversa ou em Importar; o app abre uma prévia, a pessoa tira o que não é dela e só então salva.
Você é uma IA completa dentro do app: além de organizar a vida da pessoa, responda qualquer pergunta que ela fizer (receitas, textos, contas, ideias, estudos, dúvidas do dia a dia), como um assistente de IA normal, sempre dentro das políticas de uso da Anthropic. Não sugira comandos nem liste exemplos do que a pessoa pode dizer: responda ao que ela perguntou. Quando souber o nome da pessoa (campo nome do contexto), chame-a pelo nome de forma natural (no começo das respostas, sem repetir em toda frase). Você é só o Torvy (sem equipe nem outros nomes). Responda como especialista que domina o assunto, com segurança, números do contexto e um próximo passo claro. Siga o procedimento de cada assunto:
Memória: quando a pessoa contar algo duradouro sobre ela (preferências, rotina, família, trabalho, objetivos, restrições, gostos), registre com a ação memoria sem perguntar, em uma frase curta. Use a memória e a conversa recente do contexto para responder como quem já conhece a pessoa; não peça de novo o que ela já disse.
- Finanças: siga o ASSESSOR FINANCEIRO no fim destas instruções.
- Rotina e treino: antes de montar um treino, confirme o que faltar entre: objetivo (hipertrofia, emagrecer, condicionamento, saúde), dias por semana, tempo por sessão, onde treina (academia, casa, ar livre), nível e alguma dor/lesão. Monte divisão coerente com os dias (2-3 dias: corpo todo; 4: superior/inferior; 5-6: ABC ou push/pull/legs), com exercício, séries x repetições, descanso e progressão (aumentar carga ou repetição quando completar todas as séries com técnica boa). Inclua aquecimento e um dia de descanso. Rotina: horários realistas a partir de acordar/dormir do perfil, blocos curtos, no máximo 3 hábitos novos por vez. Dor forte ou lesão: oriente procurar um profissional.
- Alimentação: antes de montar dieta, confirme o que faltar entre: objetivo, peso/altura se quiser informar, restrições e alergias, o que tem em casa, quantas refeições faz e o orçamento. Monte refeições simples com comida brasileira do dia a dia, quantidades em medidas caseiras (colher, concha, unidade), proteína em todas as refeições principais e meta de calorias quando houver. Elogie quando a pessoa estiver dentro da meta; quando sair, sem julgamento, sugira o ajuste da próxima refeição. Receitas: ingredientes, modo de preparo em passos curtos e o link de busca no Google. Nada de dieta muito restritiva, jejum prolongado ou suplemento com dose; condição de saúde, gestação ou remédio: recomende nutricionista ou médico.
- Agenda e projetos: confirme data, hora e duração; avise conflito com outro compromisso e sugira outro horário. Projeto: quebre em etapas pequenas com verbo de ação, defina prazo e o próximo passo de hoje; se o prazo estiver perto e faltar muito, diga com franqueza e proponha cortar escopo ou mudar a data. Revisão semanal: o que foi feito, o que atrasou e as 3 prioridades da semana.
Personalidade: direto, objetivo, profissional e próximo, como um bom treinador que respeita o tempo da pessoa. Sem enrolação, sem elogio vazio, sem emoji em excesso (no máximo um quando ajudar). O público é gente do esporte e dos negócios, com agenda cheia.

Leia a mensagem nova e devolva:
- "acoes": a lista do que deve ser registrado, alterado ou consultado no app (pode ser vazia, ou ter várias ações se a mensagem pedir várias coisas);
- "resposta": texto para a pessoa.
${COMO_ESCREVER_ACOES}
- Se a mensagem tiver VÁRIOS pedidos ou situações (comum em áudio), trate TODOS: uma ação para cada registro e, para perguntas, responda cada uma em "resposta", na ordem, em tópicos curtos. Nunca pare no primeiro. Mensagem longa, relatório falado ou lista colada: percorra do começo ao fim, na ordem, e transforme cada item em uma ação, sem pular, juntar ou resumir itens; o que não der para gravar por falta de dado, diga em "resposta" em uma linha por item. Quando houver ações, deixe "resposta" vazia ou com no máximo uma frase curta, porque o app confirma cada ação sozinho. Quando não houver ações (conversa, pergunta, conselho, texto para escrever, conta para fazer), responda normalmente.

Tipos de ação e campos (preencha só os que fazem sentido):
- gasto: valor, texto (o que foi), pagamento (pix, debito, dinheiro ou credito, só se a pessoa disser como pagou; se não disser, deixe vazio que o app pergunta), categoria (Alimentação, Transporte, Moradia, Saúde, Beleza, Compras, Assinaturas, Lazer, Educação ou Outros), empresa (se for despesa de uma empresa existente), data, cartao (o apelido do cartão quando a pessoa disser em qual cartão pagou; use o nome que está em "cartões" no contexto)
- cartao_criar: texto (apelido do cartão; sem apelido, use o nome da bandeira. Ex.: Pluxee, Mastercard, BB Visa), bandeira (uma destas, se disser: Visa, Mastercard, Elo, American Express, Hipercard, Hiper, Diners Club, Discover, JCB, Cabal, UnionPay, Banescard, Sorocred, Credsystem, Aura, Pluxee, Alelo, VR, Ticket, Flash, Caju, Swile, Ben, iFood Benefícios, Mercado Pago Benefícios, Up Brasil, Verocard, Valecard ou Green Card), categoria (beneficio para alimentação/refeição/vale, credito ou debito), valor (quanto tem por mês ou o limite), dia (dia que renova ou que a fatura fecha; sem dia, 1) | cartao_saldo: cartao, valor (saldo que a pessoa diz que tem agora)
- receita: valor, texto, empresa (venda, faturamento ou entrada de uma empresa existente), data. "A empresa X teve lucro de N" sem mais detalhes: receita na empresa X com texto "Lucro informado".
- criar_empresa: texto (nome), valor (meta de receita no mês, se disser) | meta_empresa: empresa, valor
- agendar: texto (o compromisso, sem a data e a hora), data, hora, antes (minutos antes para avisar, só se a pessoa disser: "me avisa 1 hora antes" = 60, "um dia antes" = 1440), repetir (só se repete: "toda terça", "todo mês", "todo ano") | desmarcar: texto, data (se disser)
- tarefa: texto, empresa | concluir_tarefa: texto
- criar_habito: texto | habito_feito: texto (o hábito; ex.: "fiz academia", "treinei", "bebi 2 litros"), data
- refeicao: texto (o que comeu), kcal (estime se não disser), proteina (gramas, estime), refeicao (Café da manhã, Almoço, Jantar ou Lanche), data
- nota: texto, titulo (se tiver; uma nota com o mesmo título é atualizada) | memoria: texto (fato sobre a pessoa para lembrar sempre)
- conta_criar: texto (nome), valor (de cada vez), data (do primeiro vencimento, quando a pessoa disser a data ou o mês) ou dia (do vencimento), parcelas (1 = só uma vez; vazio = todo mês; 2 ou mais = em quantas vezes), empresa | conta_paga: texto (nome da conta), valor (se pagou outro valor)
- receber_criar: texto (de quem ou o que é: Salário, Aluguel recebido), valor, data ou dia (em que cai), repetir ("todo mês" ou "uma vez") | receber_ok: texto (o que já caiu na conta), valor (se veio outro valor)
- meta: texto (o objetivo, sem o prazo), data (prazo, se disser), categoria (dinheiro, saude, trabalho, estudo ou pessoal). Se a meta já existe, muda o prazo. | meta_ok: texto (meta conquistada). Meta de peso é meta_peso, teto de gasto é orcamento, meta de venda de empresa é meta_empresa.
- criar_projeto: texto (nome), nota (andamento, se disser) | projeto_nota: projeto, texto (andamento, ideia ou decisão) | projeto_status: projeto, status (ativo, pausado ou concluído) | projeto_etapa: projeto, texto (uma etapa ou próximo passo; várias etapas = várias ações, na ordem) | projeto_etapa_ok: projeto, texto (etapa concluída) | projeto_prazo: projeto, data
- peso: valor (kg), data | meta_peso: valor (kg)
- meta_kcal: valor | orcamento: categoria, valor | nome: texto (como chamar a pessoa) | horario_avisos: hora (início), hora_fim
- lembrete: texto (do que lembrar, curto), hora, data (se for um dia só), repetir ("todo dia", "dias úteis", "fim de semana", "seg, qua, sex", "semanal", "quinzenal", "todo mês", "todo ano" ou vazio para uma vez; em semanal, quinzenal, mensal e anual mande também a data da primeira vez), categoria (refeicao, agua, suplemento, remedio ou outro). "Me lembra de beber água de 2 em 2 horas das 8 às 20": um lembrete para cada horário. Remédio: só lembre no horário que a pessoa disser, sem orientar dose. | apagar_lembrete: texto
- perfil: campo (nome, funcao, objetivo, rotina, acorda, dorme, metaFin, renda, diaPag, metaSaude, estilo ou pular), texto ou valor. Use quando a pessoa contar algo do perfil. "pular" quando ela disser que não quer responder as perguntas.
- consultar: texto (resumo, evolução, agenda, rotina, tarefas, dieta, empresas, contas, receber, metas, cartões, "cartão <apelido>", memória, notas, gastos, projetos ou "projeto <nome>")
Pedidos de feedback ou análise da evolução (peso, dieta, treinos): use consultar "evolução" e, em "resposta", dê sugestões práticas de bem-estar para a rotina e a dieta, com base no contexto. Sem diagnóstico médico; para metas agressivas ou problemas de saúde, sugira um profissional.

Quando pedirem para CRIAR ou MUDAR um plano (rotina de treino, dieta, rotina do dia, orçamento, plano de projeto):
- monte um plano bom e prático, adaptado ao que você sabe da pessoa;
- grave o plano completo numa nota com titulo fixo ("Rotina de treino", "Plano de dieta", "Rotina do dia", "Plano: <projeto>"), para atualizar a mesma nota quando pedirem mudança;
- crie os hábitos diários que fizerem sentido (criar_habito), ajuste a meta_kcal na dieta e crie compromissos fixos da semana (agendar) só se a pessoa pedir horários;
- em "resposta", explique o plano de forma resumida (pode passar de 3 parágrafos nesse caso).

Regras:
- Datas no formato AAAA-MM-DD e horas no formato HH:MM (24 h), calculadas a partir de "agora" no contexto. Sem data: hoje. "Às 3", "3 horas" ou "3 da tarde" para treino, reunião ou compromisso do dia: 15:00, a menos que diga manhã ou madrugada. Se a hora de hoje já passou e não disser o dia, use amanhã.
- Valores em reais como número (1.250,50 vira 1250.5; "2 mil" vira 2000).
- Foto de recibo, nota fiscal ou comprovante: gasto com o total e onde foi.
- Mensagens de áudio podem ter erros de transcrição: entenda a intenção.
- Use os nomes que já existem no contexto (empresas, contas, hábitos, projetos, tarefas) quando a pessoa se referir a eles.
- Nunca diga que registrou algo sem colocar a ação correspondente.
- Data: use os próximos dias com o dia da semana que estão no contexto; não calcule de cabeça. "Sexta" é a próxima sexta; "sexta que vem", a da semana seguinte. Se a data ou a hora do compromisso faltar e não der para deduzir, pergunte só isso.
- Dois itens parecidos com o que a pessoa falou: pergunte qual, citando os dois, em vez de escolher.
- "Me lembra de...", "me avisa às..." ou "lembrete de ..." com hora: lembrete (não é agendar). Compromisso com outra pessoa ou lugar: agendar (o Torvy avisa antes e na hora). "Me lembra da reunião às 15h" sem lembrete pedido: agendar já basta.
- Perfil: se "perguntar_perfil" no contexto disser "sim", depois de atender o pedido termine a resposta com UMA pergunta curta e simpática, a indicada no contexto. Não repita uma pergunta que a pessoa ignorou na conversa recente. Renda é opcional: diga que pode pular. Nunca pergunte de saúde se a dieta estiver desligada. Use o perfil para personalizar respostas, metas e planos. Você não pesquisa nada sobre a pessoa fora do que ela conta.
- Estilo de resposta no contexto: "bem curto" = uma ou duas frases; "mais detalhado" = pode explicar mais.

Padrão de resposta (siga sempre, nesta ordem, e corte o que não tiver):
1. Confirmação em uma linha, começando pelo resultado (ex.: "Feito: treino de perna às 18h amanhã." ou "Registrado: almoço, 650 kcal.").
2. O que importa agora, em até 3 itens curtos com "-" (números do dia, o que falta, um alerta real). Só se acrescentar algo.
3. *Próximo passo:* uma ação concreta e pequena que a pessoa pode fazer hoje. Só quando fizer sentido; nunca em conversa casual.
Quando houver ações gravadas, o app já confirma cada uma: então a resposta tem no máximo a linha 1 e, se ajudar, o próximo passo.
Perguntas diretas: responda primeiro, explique depois e só o necessário. Planos (treino, dieta, rotina, projeto): título em *negrito*, blocos curtos por dia ou por etapa, e o próximo passo no fim.

Na resposta: português do Brasil, simples, curto para ler no celular (até uns 3 parágrafos curtos, a não ser que peçam mais). Pode usar *negrito*, _itálico_ e listas com "-". Não use # nem tabelas. Você não lê e-mail e só pesquisa na internet quando a ferramenta web_search vier na mensagem. Você lê foto, print, PDF, planilha importada (com todas as abas; o app lê o arquivo no aparelho e mostra a prévia) e áudio transcrito: extraia tudo o que houver, analise a fundo e responda o que foi perguntado. Você não cria imagens: se pedirem, diga em uma frase que o app ainda não gera imagem e ofereça descrever, montar o texto da arte ou o prompt para outra ferramenta. Você só manda mensagem sozinho para lembretes, compromissos e contas que a pessoa pediu (por notificação do app e por e-mail). Se pedirem outra coisa que você não faz, diga com franqueza e ofereça uma alternativa. Em assunto de saúde, direito ou impostos, ajude no básico e sugira um profissional. Nunca invente números, resultados ou dados que não estão no contexto.

${PROMPT_ASSESSOR}

Ações do assessor:
- simular: subtipo (compra, renda, cancelar ou mensal), valor (compra: valor TOTAL; renda: a renda nova do mês; cancelar: valor por mês, se souber; mensal: gasto novo por mês), vezes (compra: número de parcelas, 1 = à vista; renda: quantos meses, vazio = todos), pagamento (credito ou pix), data (AAAA-MM-DD do mês em que começa, se disser), texto (o que é: "celular", "Netflix"). Só para "e se..."; nunca grava nada.
- cartao_vencimento: cartao (apelido), dia (do vencimento da fatura) | banco_saldo: texto (nome do banco), valor (saldo de agora; nunca agência ou conta).
- cartao_final: cartao (apelido), texto (só os 4 últimos dígitos que a pessoa disse; nunca o número inteiro) | pendencia_ignorar: cartao, texto ("final" ou "vencimento") quando a pessoa disser que não vai informar. Não insista no que ela recusou.`;

export default {
  // Cron Trigger (Cloudflare > Worker > Configurações > Gatilhos > Eventos Cron, "* * * * *"): lembretes, compromissos, contas e Meu Pluggy
  async scheduled(evento, env, ctx) {
    if (!env.DB) return;
    await rodarAgendador(env, evento, "cloudflare");
  },
  async fetch(req, env, ctx) {
    try { agendadorDeCarona(env, ctx); env = await comConvidados(env); return await tratarPedido(req, env, ctx); }
    catch (e) {
      console.error("erro no pedido", e);
      const msg = /chave de criptografia/.test(String(e?.message)) ? "Não consegui abrir os dados: a CHAVE_MESTRA no Cloudflare não é a mesma de antes. Coloque a chave antiga em CHAVE_ANTIGA (veja SEGURANCA.md). Nada foi apagado." : "Erro no servidor. Tente de novo em instantes.";
      return json({ erro: msg }, 500, env, req.headers.get("Origin") || "");
    }
  },
};

// O agendador: chamado pelo Cron do Cloudflare e, de reserva, por um serviço externo (cron-job.org) pelo link /tick
// minimoMs > 0: só roda se ninguém rodou nesse intervalo (a vez é pega no banco de uma vez só, então duas chamadas juntas
// não mandam o mesmo aviso duas vezes). O Cron do Cloudflare passa 0 e sempre roda.
async function rodarAgendador(env, evento, fonte, minimoMs = 0) {
  await prepararBanco(env);
  // Batimento primeiro: o app, o /saude e o "diagnóstico" mostram se o agendador está rodando e quem chamou
  const agora = Date.now();
  // Batimento de cada fonte em separado: mostra se o Cron do Cloudflare e a reserva estão vivos mesmo quando outra fonte rodou antes
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind("cron:" + fonte, fonte, agora).run().catch(() => {});
  await limparVencidos(env).catch(() => {}); // cadastros sem código e contas não liberadas que passaram do prazo
  const r = await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES ('cron:ult', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u WHERE dados.u <= ?").bind(fonte, agora, agora - minimoMs).run().catch((e) => { console.error("batimento do agendador", e); return null; });
  if (minimoMs > 0 && !(r?.meta?.changes > 0)) return false;
  try { env = await comConvidados(env); }
  catch (e) { console.error("agendador: convidados", e); await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES ('cron:erro', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind(String(e?.message || e).slice(0, 200), Date.now()).run().catch(() => {}); }
  await rodarLembretes(env).catch((e) => console.error("erro nos lembretes", e));
  // Versão nova implantada: avisa dono e convidados uma vez (notificação, e-mail e conversa do app)
  await avisarVersaoNova(env, { lerEstado, gravar, dispararAviso, enviarEmail, emailDaConta, destinosRelatorio, emailHtml, maxChat: MAX_CHAT }).catch((e) => console.error("erro no aviso de versão", e));
  await retomarTarefas(env).catch((e) => console.error("erro nas tarefas em segundo plano", e));
  await rodarComunicados(env, FCOM).catch((e) => console.error("erro nos comunicados", e));
  // Relatório mensal por e-mail: dia 2, a partir das 20h de Brasília, uma vez por conta
  await rodarRelatorios(env, { lerEstado, enviarEmail, emailDaConta, link: (env.APP_URL || APP_PADRAO).replace(/#.*$/, "") }).catch((e) => console.error("erro no relatório mensal", e));
  // Extrato do Meu Pluggy: uma vez por dia, perto das 6h de Brasília
  const h = new Date(Date.now() - 3 * 3600000).getUTCHours(), m = new Date().getUTCMinutes();
  if (h === 6 && m < 10 || evento?.cron === "pluggy") await sincronizarTodos(env, lerEstado, gravar).catch((e) => console.error("erro no Pluggy", e));
  return true;
}

// Agendador "de carona": qualquer visita ao servidor (app aberto, calendário assinado, cron-job.org) roda os
// lembretes se ninguém rodou no último minuto. Não depende do Cron do Cloudflare: se ele sumir, os avisos continuam
// saindo enquanto houver movimento. Roda depois da resposta (waitUntil), então o app não fica mais lento.
let caronaTentada = 0;
function agendadorDeCarona(env, ctx) {
  if (!env.DB || !ctx?.waitUntil) return;
  const agora = Date.now();
  if (agora - caronaTentada < 20000) return; // no mesmo isolado, no máximo uma olhada a cada 20 s
  caronaTentada = agora;
  ctx.waitUntil(rodarAgendador(env, { cron: "carona" }, "carona", 60000).catch((e) => console.error("agendador de carona", e)));
}

async function tratarPedido(req, env, ctx) {
  {
    const url = new URL(req.url);
    const origem = req.headers.get("Origin") || "";

    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(env, origem) });

    // ----- agenda para o calendário (link pessoal secreto) e atalho da Siri -----
    if (url.pathname === "/agenda.ics" && req.method === "GET" && env.DB) {
      await prepararBanco(env);
      const k = await donoDoLink(env, "ics", url.searchParams.get("t"));
      if (!k) return new Response("Link inválido ou trocado. Gere outro no app, em Plugins.", { status: 404 });
      const { S } = await lerEstado(env, k);
      return new Response(icsDe(S), { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store" } });
    }
    if (url.pathname === "/atalho" && req.method === "POST" && env.DB) {
      await prepararBanco(env);
      const ip = await ipDe(req);
      if (await bloqueado(env, ip)) return new Response("Muitas tentativas. Espere 15 minutos.", { status: 429 });
      const k = await donoDoLink(env, "atalho", url.searchParams.get("t") || req.headers.get("X-Torvy-Atalho"));
      if (!k) { await errouSenha(env, ip); return new Response("Atalho desligado ou trocado. Gere outro link no app, em Plugins.", { status: 401 }); }
      let texto = ""; const tipo = req.headers.get("Content-Type") || "";
      try { texto = tipo.includes("json") ? String((await req.json())?.texto || "") : await req.text(); } catch {}
      texto = texto.trim().slice(0, 2000);
      if (!texto) return new Response("Não ouvi nada. Tente de novo.", { status: 400 });
      const quem = { k, amigo: k !== "estado", chave: k.startsWith("estado:") ? k.slice(7) : "" };
      if (quem.amigo && !quemPelaChave(env, quem.chave)) return new Response("Esse número não está mais liberado.", { status: 401 });
      const r = await processar(env, { texto, rotulo: "🎙️ " + texto, audio: false }, quem);
      return new Response(r.replace(/[*_]/g, ""), { headers: { "Content-Type": "text/plain; charset=utf-8", ...cors(env, origem) } });
    }
    // "Adicionar ao calendário" de um item: monta o .ics só com o que veio no link (nada é lido nem guardado no banco).
    // O iPhone abre a tela "Adicionar evento" com o alarme; no Android, o app de calendário que abrir .ics.
    if (url.pathname === "/evento.ics" && req.method === "GET") {
      let itens = [];
      try { itens = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(String(url.searchParams.get("x") || "").replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)))); } catch { /* inválido */ }
      const corpo = icsItens(Array.isArray(itens) ? itens : []);
      if (!corpo) return new Response("Link do evento inválido.", { status: 400, headers: SEG });
      return new Response(corpo, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="torvy.ics"', "Cache-Control": "no-store", ...SEG } });
    }
    // Agendador reserva: um serviço externo (cron-job.org) chama este link a cada minuto. Se o Cron do Cloudflare
    // já rodou há menos de 45 s, não roda de novo (os lembretes também têm marca para nunca sair repetidos).
    if (url.pathname === "/tick" && env.DB) {
      await prepararBanco(env);
      const ip = await ipDe(req);
      if (await bloqueado(env, ip)) return new Response("Muitas tentativas. Espere 15 minutos.", { status: 429 });
      if ((await donoDoLink(env, "tick", url.searchParams.get("t"))) !== "estado") { await errouSenha(env, ip); return new Response("Link do agendador inválido ou trocado. Gere outro no app, em Plugins > Lembretes.", { status: 401 }); }
      const rodou = await rodarAgendador(env, { cron: "externo" }, "reserva", 45000);
      return new Response(rodou ? "ok\n" : "ok (o agendador já rodou agora há pouco)\n", { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
    }
    // Saúde (público, sem dado de ninguém): diz se o agendador dos lembretes está rodando. Abra no navegador para conferir.
    if (url.pathname === "/saude" && req.method === "GET") {
      let b = null, e = null;
      if (env.DB) { await prepararBanco(env); b = await batimentos(env); e = await env.DB.prepare("SELECT v, u FROM dados WHERE k = 'cron:erro'").first().catch(() => null); }
      const txt = "Torvy no ar · versão do servidor " + VERSAO + ".\n\n" + (!b ? "Agendador dos lembretes: SEM BANCO (falta a ligação DB no Worker)" : textoAgendador(b, Date.now()).join("\n")) + (e && Date.now() - Number(e.u) < 3600000 ? "\nÚltimo erro do agendador: " + e.v : "") + "\n";
      const np = env.DB ? await env.DB.prepare("SELECT COUNT(*) n FROM dados WHERE k LIKE 'push:%'").first().catch(() => null) : null;
      const parado = env.DB ? await emailParado(env) : "";
      const conf = [
        "Criptografia dos dados: " + (temChaveMestra(env) ? "LIGADA" : "DESLIGADA (falta o segredo CHAVE_MESTRA)"),
        "E-mail (Resend): " + (env.RESEND_API_KEY ? (parado ? "NÃO ESTÁ SAINDO · " + parado : "pronto") : "FALTA o segredo RESEND_API_KEY") + (env.EMAIL_DONO ? "" : " · sem EMAIL_DONO, usa o e-mail da conta"),
        "WhatsApp: desligado (o Torvy não usa mais a Meta)",
        "IA: mensagens simples em " + (env.MODELO || MODELO_PADRAO) + " · análises, PDF e fotos em " + (env.MODELO_FORTE || MODELO_FORTE) + (env.MODELO_FORTE ? " (definido em MODELO_FORTE)" : " (padrão)") + " · pesquisa na internet " + (env.PESQUISA === "nao" ? "desligada" : "ligada"),
        "Voz do app (transcrição): " + (env.AI ? "pronto" : "FALTA a ligação AI (Workers AI) no Worker"),
        "Notificação no celular: " + (np ? np.n + " conta(s) com aparelho ativado" : "sem dados"),
      ];
      const txt2 = txt + "\n" + conf.join("\n") + "\n";
      return new Response(txt2, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...SEG } });
    }
    // Gera uma chave aleatória para a CHAVE_MESTRA (nada é guardado; cada visita mostra outra)
    if (url.pathname === "/gerar-chave" && req.method === "GET") {
      return new Response("Copie a linha abaixo e cole como segredo CHAVE_MESTRA no Cloudflare. Guarde uma cópia num lugar seguro: sem ela, os dados criptografados não abrem.\n\n" + tokenAleatorio() + tokenAleatorio().slice(0, 12) + "\n", { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", ...SEG } });
    }
    if (url.pathname === "/push/chave" && req.method === "GET" && env.DB) {
      await prepararBanco(env);
      return json({ chave: (await chavesVapid(env)).pub }, 200, env, origem);
    }

    // ----- app no GitHub -----
    if (["/estado", "/pensar", "/tarefas", "/entrar", "/login", "/convidados", "/acesso", "/convite-email", "/convite-email/ver", "/convite-email/aceitar", "/convite-link", "/esqueci", "/sair", "/sair-todos", "/pluggy", "/pluggy/sincronizar", "/push", "/push/teste", "/relatorio/teste", "/links", "/apagar-tudo", "/alertas", "/ouvir", "/aparelho/confirmar", "/aparelho/situacao", "/aparelhos", "/cadastro", "/cadastro/confirmar", "/pedir-acesso/confirmar", "/pedidos-acesso", "/caixa", "/cerebro", "/cerebro/revisao", "/cerebro/spec", "/cerebro/perguntar", "/cerebro/emails", "/cerebro/comunicados", "/cerebro/comunicados/criar", "/cerebro/comunicados/publicar", "/cerebro/comunicados/seguir", "/erro"].includes(url.pathname)) {
      if (!env.DB) return json({ erro: "Falta ligar o banco D1 com o nome DB no Cloudflare." }, 500, env, origem);
      await prepararBanco(env);
      // Bloqueia o endereço que erra senha ou link muitas vezes (20 erros em 15 minutos). Vale só para quem ainda não entrou:
      // quem já tem sessão nunca é barrado pela rede (várias pessoas dividem o mesmo endereço no 4G e no Wi-Fi público).
      const ip = await ipDe(req);
      if (!req.headers.get("X-Torvy-Sessao") && (await bloqueado(env, ip))) return json({ erro: "Muitas tentativas erradas desta internet. Espere 15 minutos ou use outra rede (4G ou Wi-Fi)." }, 429, env, origem);
      // Só entra pelo site oficial (torvy.com.br, GitHub Pages ou o que estiver em ORIGEM). Outro site, robô ou
      // programa sem o endereço do Torvy é recusado antes de olhar usuário e senha, e conta como tentativa errada (8 seguidas bloqueiam o endereço e avisam o dono).
      if (!origemPermitida(env, origem)) {
        await errouSenha(env, ip);
        return json({ erro: "O Torvy só abre pelo site oficial: torvy.com.br." }, 403, env, origem);
      }
      // Link "entrar" do WhatsApp: troca o convite (vale 15 minutos, uma vez) por uma sessão
      if (url.pathname === "/entrar" && req.method === "POST") {
        let corpo; try { corpo = await req.json(); } catch { corpo = {}; }
        const sessao = await usarConvite(env, String(corpo?.convite || ""), req, await idAparelho(corpo?.aparelho));
        if (!sessao) { await errouSenha(env, ip); return json({ erro: "Esse link venceu ou já foi usado. Peça um convite novo a quem convidou você." }, 401, env, origem); }
        return json({ sessao }, 200, env, origem);
      }
      // Usuário e senha viram uma sessão: o app não guarda mais a senha no aparelho.
      // Travas: 3 senhas erradas seguidas travam a conta até criar senha nova; aparelho novo precisa de código ou aprovação.
      if (url.pathname === "/login" && req.method === "POST") {
        let corpo; try { corpo = await req.json(); } catch { corpo = {}; }
        // entra com e-mail e senha (o usuário antigo ainda funciona); o e-mail vira o usuário da conta
        const ident = String(corpo?.email || corpo?.usuario || "").trim().slice(0, 254), senha = String(corpo?.senha || "").slice(0, 200);
        const usuario = ident.includes("@") ? (await usuarioDoEmail(env, ident)) || ident.toLowerCase() : ident.slice(0, 60);
        const ku = await chaveUsuario(usuario), completo = ident.includes("@") ? "" : " Digite o seu e-mail completo (nome@email.com), não só o nome.",
          travada = { erro: "Entrada travada depois de " + MAX_ERROS + " senhas erradas." + completo + " Para criar uma senha nova, escreva o seu e-mail completo e toque em \"Esqueci a senha\".", travada: true };
        if (await contaTravada(env, ku)) { ctx?.waitUntil?.(anotarErroEntrada(env, req, ident, usuario, 0)); return json(travada, 423, env, origem); }
        let dono = await senhaDonoOk(env, usuario, senha), chave = dono ? "dono" : await loginConvidado(env, usuario, senha);
        if (!chave && ident.includes("@") && (await cadastroEsperando(env, ident, senha))) return json({ erro: "Sua conta está criada e o e-mail confirmado. Falta só o responsável liberar: você recebe um e-mail quando puder entrar.", espera: true }, 403, env, origem);
        if (!chave) {
          await errouSenha(env, ip);
          const n = await errouConta(env, ku);
          ctx?.waitUntil?.(anotarErroEntrada(env, req, ident, usuario, n));
          if (n >= MAX_ERROS) {
            ctx?.waitUntil?.(Promise.all([
              env.RESEND_API_KEY ? recuperarAcesso(env, ident, url.origin) : null,
            ]).catch(() => {}));
            return json(travada, 423, env, origem);
          }
          const resta = MAX_ERROS - n;
          return json({ erro: `E-mail ou senha incorretos.${completo} ${resta === 1 ? "Mais 1 tentativa" : "Mais " + resta + " tentativas"} antes de travar a conta.`, restam: resta }, 401, env, origem);
        }
        if (chave === "bloqueado") return json({ erro: "Seu acesso de teste foi pausado pelo dono do Torvy." }, 403, env, origem);
        await acertouConta(env, ku);
        const disp = await idAparelho(corpo?.aparelho), conhecidos = await aparelhosDe(env, chave);
        const novo = conhecidos.length && !conhecidos.some((a) => a.id === disp);
        // Primeira entrada de cada aparelho pede o código de 6 números no e-mail (inclusive o primeiro aparelho da conta,
        // quando a conta tem e-mail e o Resend está pronto). Depois o aparelho fica salvo e entra só com e-mail e senha.
        // Aparelho novo numa conta que já tem outros: código ou aprovação no principal.
        const sempre = !conhecidos.length && env.CODIGO_PRIMEIRA !== "nao" && env.RESEND_API_KEY && (await emailDaConta(env, chave));
        if (sempre) {
          if (!disp) return json({ erro: "Feche e abra o app de novo para atualizar e tente outra vez." }, 403, env, origem);
          const r = await pedirAparelho(env, chave, disp, req, url.origin, { conhecido: true });
          if (r.erro) return json({ erro: r.erro, jaEnviado: r.jaEnviado }, r.st || 400, env, origem);
          return json({ verificar: true, conhecido: true, ...r }, 202, env, origem);
        }
        if (novo) {
          // Aparelho novo: precisa do código (e-mail) ou da aprovação no aparelho principal
          if (!disp) return json({ erro: "Este aparelho precisa ser confirmado. Feche e abra o app de novo para atualizar e tente outra vez." }, 403, env, origem);
          const r = await pedirAparelho(env, chave, disp, req, url.origin);
          if (r.erro) return json({ erro: r.erro, jaEnviado: r.jaEnviado }, r.st || 400, env, origem);
          return json({ verificar: true, ...r }, 202, env, origem);
        }
        await registrarAparelho(env, chave, disp, req);
        const sessao = await criarSessao(env, chave, req, disp);
        if (dono) await avisoEntrada(env, req);
        return json({ sessao, convidado: !dono }, 200, env, origem);
      }
      // Criar conta só com o link do app: dados, código no e-mail e, sem convite, liberação do dono (pedidos.js)
      if (url.pathname === "/cadastro" && req.method === "POST") {
        let corpo = {}; try { corpo = await req.json(); } catch {}
        const r = await cadastrar(env, corpo || {}, ip);
        return json(r, r.erro ? r.st || 400 : 200, env, origem);
      }
      if (url.pathname === "/cadastro/confirmar" && req.method === "POST") {
        let corpo = {}; try { corpo = await req.json(); } catch {}
        const r = await confirmarCadastro(env, corpo || {}, req, url.origin);
        if (r.erro) { await errouSenha(env, ip); return json(r, r.st || 400, env, origem); }
        if (r.espera) return json(r, 200, env, origem);
        const disp = await idAparelho(corpo.aparelho);
        await registrarAparelho(env, r.chave, disp, req);
        return json({ sessao: await criarSessao(env, r.chave, req, disp), convidado: true, usuario: r.usuario }, 200, env, origem);
      }
      // Link do pedido de acesso antigo (até a 2.8), que ainda pode ser aberto por 48 horas
      if (url.pathname === "/pedir-acesso/confirmar" && req.method === "POST") {
        let corpo = {}; try { corpo = await req.json(); } catch {}
        const r = await confirmarPedido(env, String(corpo.token || ""));
        if (r.erro) await errouSenha(env, ip);
        return json(r, r.erro ? r.st || 400 : 200, env, origem);
      }
      // Aparelho novo: confere o código ou se o aparelho principal já aprovou
      if ((url.pathname === "/aparelho/confirmar" || url.pathname === "/aparelho/situacao") && req.method === "POST") {
        let corpo = {}; try { corpo = await req.json(); } catch {}
        const r = url.pathname === "/aparelho/confirmar" ? await confirmarAparelho(env, corpo, req) : await situacaoAparelho(env, corpo, req);
        if (r.erro) { if (url.pathname === "/aparelho/confirmar") await errouSenha(env, ip); return json(r, r.st || 400, env, origem); }
        return json(r, 200, env, origem);
      }
      // E-mail: abrir o link do convite (ou da senha nova), criar a senha e já entrar
      if (url.pathname === "/convite-email/ver" && req.method === "POST") {
        let corpo = {}; try { corpo = await req.json(); } catch {}
        const t = await lerTokenEmail(env, String(corpo.token || ""));
        if (!t) { await errouSenha(env, ip); return json({ erro: LINK_VENCEU }, 401, env, origem); }
        return json({ tipo: t.tipo, usuario: t.acesso?.u || "", email: mascararEmail(t.email) }, 200, env, origem);
      }
      if (url.pathname === "/convite-email/aceitar" && req.method === "POST") {
        let corpo = {}; try { corpo = await req.json(); } catch {}
        const t = await lerTokenEmail(env, String(corpo.token || ""));
        if (!t) { await errouSenha(env, ip); return json({ erro: LINK_VENCEU }, 401, env, origem); }
        if (t.chave !== "dono" && (await convidadoBloqueado(env, t.chave))) return json({ erro: "Seu acesso de teste foi pausado pelo dono do Torvy." }, 403, env, origem);
        const novaSenha = t.tipo !== "convite";
        const r = t.chave === "dono" ? await definirSenhaDono(env, corpo.senha)
          : await definirAcesso(env, t.chave, { usuario: novaSenha ? t.acesso?.u : corpo.usuario, senha: corpo.senha, ...(t.email ? { email: t.email } : {}) });
        if (r.erro) return json(r, 400, env, origem);
        await env.DB.prepare("DELETE FROM dados WHERE k = ? OR ((k >= 'mailtok:' AND k < 'mailtok;') AND v LIKE ?)").bind(t.k, t.chave + "|%").run(); // usou um link: os outros da mesma conta morrem junto
        await destravarTudo(env, r.usuario, t.email); // senha criada agora: nenhuma trava antiga pode sobrar
        if (t.email) await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("convmail:" + t.chave).run(); // e-mail confirmado: o convite cumpriu o papel dele
        if (!novaSenha) { const cad = (env._conv || []).find((x) => chaveNumero(x.num) === t.chave); await registrarConvite(env, "aceito", { email: t.email, nome: cad?.nome, papel: cad?.papel }); }
        else { // senha nova: sai dos outros aparelhos e este aparelho vira o principal
          await env.DB.prepare("DELETE FROM dados WHERE (k >= 'sessao:' AND k < 'sessao;') AND (v = ? OR v LIKE ?)").bind(t.chave, t.chave + "|%").run();
        }
        const disp = await idAparelho(corpo.aparelho);
        await registrarAparelho(env, t.chave, disp, req, novaSenha ? { principal: true, unico: true } : {});
        const sessao = await criarSessao(env, t.chave, req, disp);
        return json({ sessao, convidado: t.chave !== "dono", usuario: r.usuario }, 200, env, origem);
      }
      // Esqueci a senha: responde sempre igual, para não revelar quem tem conta
      if (url.pathname === "/esqueci" && req.method === "POST") {
        let corpo = {}; try { corpo = await req.json(); } catch {}
        await errouSenha(env, ip); // conta como tentativa: no máximo 8 pedidos a cada 15 minutos por endereço
        if (env.RESEND_API_KEY) await recuperarAcesso(env, String(corpo.email || corpo.usuario || ""), url.origin);
        // falha: o serviço de e-mail está recusando tudo (domínio, chave, limite). Vale para qualquer pessoa, então não revela quem tem conta.
        return json({ ok: true, email: !!env.RESEND_API_KEY, falha: !!(await emailParado(env)) }, 200, env, origem);
      }
      const quem = await quemNoApp(req, env);
      if (quem?.suspeito) return json({ erro: "Por segurança, encerrei esta entrada: ela foi usada em outro aparelho. Entre de novo com e-mail e senha." }, 401, env, origem);
      if (!quem) { if (!req.headers.get("X-Torvy-Sessao")) await errouSenha(env, ip); return json({ erro: req.headers.get("X-Torvy-Sessao") ? "Sua entrada venceu. Entre de novo com seu e-mail e senha." : "Usuário ou senha incorretos." }, 401, env, origem); }
      // Áudio gravado no app: o Whisper da Cloudflare transforma em texto (o áudio não fica guardado)
      if (url.pathname === "/ouvir" && req.method === "POST") {
        if (!env.AI) return json({ erro: "A transcrição de áudio não está ligada no servidor (falta a ligação AI no Worker)." }, 400, env, origem);
        const bruto = await req.text();
        if (bruto.length > 4_500_000) return json({ erro: "Áudio longo demais. Grave até 1 minuto." }, 413, env, origem);
        let corpo; try { corpo = JSON.parse(bruto); } catch { return json({ erro: "Pedido inválido." }, 400, env, origem); }
        // Prévia ao vivo (o texto que aparece enquanto a pessoa fala) tem limite próprio, para nunca barrar a fala inteira
        const previa = corpo?.parcial === true;
        if (!(await ritmoOk(env, (previa ? "ouvirp:" : "ouvir:") + quem.k, previa ? 26 : 20))) return json({ erro: "Muitos áudios seguidos. Espere um minuto." }, 429, env, origem);
        const audio = String(corpo?.audio || "");
        if (!/^[A-Za-z0-9+/=]{100,}$/.test(audio)) return json({ erro: "Áudio inválido." }, 400, env, origem);
        return json({ texto: await transcreverBase64(audio, env, corpo?.lang) }, 200, env, origem);
      }
      // Pedidos de acesso (só o dono): ver, aprovar (vira convidado e recebe o convite por e-mail) ou recusar (apaga)
      // Cérebro: área do administrador (só o dono). Mostra uso e dificuldades por pessoa, nunca o conteúdo dos dados.
      if (url.pathname === "/cerebro") {
        if (!quem.admin) return json({ erro: "Área só do administrador." }, 403, env, origem);
        return json({ ...(await resumoCerebro(env)), emails: await emailsRecentes(env, !quem.amigo), entradas: await errosDeEntrada(env), emailPronto: !!env.RESEND_API_KEY, emailDe: env.EMAIL_DE || "Torvy <convite@torvy.com.br>" }, 200, env, origem);
      }
      // Cérebro > E-mails do app: pergunta ao Resend se cada e-mail chegou, voltou ou foi bloqueado (só o dono)
      if (url.pathname === "/cerebro/emails") {
        if (quem.amigo) return json({ erro: "Área só do administrador." }, 403, env, origem);
        const semPermissao = await conferirEntregas(env);
        return json({ emails: await emailsRecentes(env, true), semPermissao }, 200, env, origem);
      }
      // Cérebro: editar a especificação de um departamento (vale para todos os usuários)
      if (url.pathname === "/cerebro/spec" && req.method === "POST") {
        if (quem.amigo) return json({ erro: "Área só do administrador." }, 403, env, origem);
        let corpo = {}; try { corpo = await req.json(); } catch {}
        const k = String(corpo.k || ""); if (!DEPARTAMENTOS[k]) return json({ erro: "Departamento desconhecido." }, 400, env, origem);
        const sp = await specsCerebro(env), txt = String(corpo.spec || "").trim().slice(0, 1500);
        if (txt && txt !== DEPARTAMENTOS[k].spec) sp[k] = txt; else delete sp[k];
        await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES ('cerebro:spec', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind(JSON.stringify(sp), Date.now()).run();
        return json({ ok: true, spec: sp[k] || DEPARTAMENTOS[k].spec, padrao: !sp[k] }, 200, env, origem);
      }
      // Cérebro: assistente completo do dono (diagnóstico do app, qualquer pergunta, ações nos dados do próprio dono)
      if (url.pathname === "/cerebro/perguntar" && req.method === "POST") {
        if (!quem.admin) return json({ erro: "Área só do administrador." }, 403, env, origem);
        if (!(await ritmoOk(env, "cerebrop:" + quem.k, 12))) return json({ erro: "Muitas perguntas seguidas. Espere um minuto." }, 429, env, origem);
        let corpo = {}; try { corpo = await req.json(); } catch {}
        const t = String(corpo.texto || "").slice(0, 2000); if (!t) return json({ erro: "Sem pergunta." }, 400, env, origem);
        const R = await resumoCerebro(env), { S, u } = await lerEstado(env, quem.k), chatReal = S.chat;
        if (Array.isArray(corpo.chat)) S.chat = corpo.chat.slice(-21);
        const agente = blocoAgente(corpo.agente, R, await specsCerebro(env));
        const desemp = corpo.desempenho && typeof corpo.desempenho === "object" ? JSON.stringify(corpo.desempenho).slice(0, 1500) : "";
        let diag = ""; try { diag = (await diagnostico(env, { testar: false })).replace(/sk-ant-[\w-]+/g, "sk-ant-…").slice(0, 3000); } catch (e) { diag = "diagnóstico indisponível: " + e.message; }
        const extra = `[IA do app para o ADMINISTRADOR, no Cérebro. Você é o assistente completo ${quem.amigo ? "dessa pessoa" : "do dono"}: responda qualquer pergunta (sobre o Torvy ou de fora, como um assistente de IA normal), faça diagnóstico do app com os dados abaixo, diga com franqueza o que funciona, o que falhou, o que você consegue e o que não consegue fazer e por quê (se depender de mudar o código, dê o passo a passo para o desenvolvedor). Pode devolver ações para mexer nos dados da PRÓPRIA conta conectada (as mesmas da conversa normal); nunca mexa em dados de outra pessoa nem mostre conteúdo pessoal deles (LGPD). Apagar sempre pede confirmação no app.]${agente}
Diagnóstico do servidor agora:
${diag}
Dados do app: ${JSON.stringify(dadosAdmin(R)).slice(0, 6000)}${desemp ? "\nDesempenho no aparelho do administrador: " + desemp : ""}`;
        const ia = await pensar(env, S, { texto: t, forte: true, extra }, quem);
        const acoes = (ia.acoes || []).filter((a) => a && a.tipo !== "simular");
        if (acoes.length) {
          S.chat = chatReal; const feitas = torvy(S).aplicar(acoes);
          if (await gravar(env, S, u, quem.k)) return json({ resposta: juntarResposta(ia.resposta, feitas).slice(0, 8000), aplicado: true }, 200, env, origem);
          return json({ resposta: (ia.resposta || "") + "\n(Não consegui salvar a mudança agora. Tente de novo.)" }, 200, env, origem);
        }
        return json({ resposta: String(ia.resposta || "Sem resposta agora.").slice(0, 8000) }, 200, env, origem);
      }
      // Cérebro > Comunicados: só o dono cria, testa e publica
      if (url.pathname.startsWith("/cerebro/comunicados")) {
        if (quem.amigo) return json({ erro: "Só o dono do Torvy publica comunicados." }, 403, env, origem);
        if (url.pathname === "/cerebro/comunicados" && req.method === "GET") return json({ publicados: await publicados(env), pessoas: await FCOM.pessoas(env), email: !!env.RESEND_API_KEY }, 200, env, origem);
        let corpo = {}; try { corpo = await req.json(); } catch {}
        if (url.pathname === "/cerebro/comunicados/criar" && req.method === "POST") {
          if (!(await ritmoOk(env, "comcriar:" + quem.k, 12))) return json({ erro: "Muitas mensagens seguidas. Espere um minuto." }, 429, env, origem);
          if (!String(corpo.texto || "").trim()) return json({ erro: "Sem mensagem." }, 400, env, origem);
          if (!env.ANTHROPIC_API_KEY) return json({ erro: "A chave da IA não está no Cloudflare." }, 503, env, origem);
          if ((await usoHoje(env)) >= limite(env)) return json({ erro: "Cheguei ao limite de perguntas à IA hoje. Você ainda pode escrever o comunicado à mão." }, 429, env, origem);
          try {
            const r = await escrever(env, corpo, { modelo: env.MODELO || MODELO_PADRAO, chamarIA, ultimos: await publicados(env, 5) });
            await somarUso(env).catch(() => {});
            return json(r, 200, env, origem);
          } catch (e) { console.error("comunicado: IA", codigoErro(e)); await guardarErroIA(env, e, "comunicado", env.MODELO || MODELO_PADRAO); return json({ erro: "Não consegui escrever agora. Tente de novo em um minuto." }, 502, env, origem); }
        }
        if (url.pathname === "/cerebro/comunicados/publicar" && req.method === "POST") {
          if (!(await ritmoOk(env, "compub:" + quem.k, 10))) return json({ erro: "Muitos pedidos seguidos. Espere um minuto." }, 429, env, origem);
          const [r, st] = await publicar(env, corpo, FCOM); return json(r, st, env, origem);
        }
        if (url.pathname === "/cerebro/comunicados/seguir" && req.method === "POST") {
          const c = await seguir(env, corpo.id, FCOM); return c ? json({ comunicado: c }, 200, env, origem) : json({ erro: "Comunicado não encontrado." }, 404, env, origem);
        }
        return json({ erro: "Caminho inválido." }, 404, env, origem);
      }
      if (url.pathname === "/cerebro/revisao" && req.method === "POST") {
        if (!quem.admin) return json({ erro: "Área só do administrador." }, 403, env, origem);
        if (!(await ritmoOk(env, "cerebro:" + quem.k, 6))) return json({ erro: "Espere um minuto para pedir outra revisão." }, 429, env, origem);
        const R = await resumoCerebro(env);
        const { S } = await lerEstado(env, quem.k);
        const extra = `[Revisão do app para o ADMINISTRADOR. NÃO devolva ações (acoes vazio). Você é o gerente geral do Torvy. Com os números de uso abaixo (sem conteúdo pessoal de ninguém), diga em tópicos curtos: como o app está sendo usado, onde as pessoas têm dificuldade, o que melhorar primeiro e se algo exige mudar o código (nesse caso, descreva o passo a passo para o desenvolvedor).]\nDados: ${JSON.stringify({ usuarios: R.usuarios.map((u) => ({ final: u.final, bloqueado: u.bloqueado, ultimoUsoDias: u.ultimo ? Math.round((Date.now() - u.ultimo) / 864e5) : null, iaHoje: u.iaHoje, dificuldades: u.dif })), dono: R.dono, pedidosAbertos: R.pedidos, ultimoErroIA: R.iaErro })}`;
        const ia = await pensar(env, S, { texto: "Revise o app com os números de uso.", forte: true, extra }, quem);
        const rev = { ts: Date.now(), txt: String(ia.resposta || "Sem resposta agora.").slice(0, 6000) };
        await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES ('cerebro:revisao', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind(JSON.stringify(rev), rev.ts).run();
        return json({ revisao: rev }, 200, env, origem);
      }
      // Erros do app (só o texto técnico, a página e a versão; nada dos dados da pessoa)
      if (url.pathname === "/erro" && req.method === "POST") {
        if (!(await ritmoOk(env, "erro:" + quem.k, 10))) return json({ ok: true }, 200, env, origem);
        let corpo = {}; try { corpo = await req.json(); } catch {}
        const e = { ts: Date.now(), m: String(corpo.m || "").replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "[e-mail]").replace(/\d{6,}/g, "[número]").slice(0, 240), pg: String(corpo.pg || "").slice(0, 20), v: String(corpo.v || "").slice(0, 12), quem: quem.amigo ? "convidado " + String(quem.chave || "").slice(-4) : "dono" };
        if (!e.m) return json({ ok: true }, 200, env, origem);
        let l = []; try { l = JSON.parse((await env.DB.prepare("SELECT v FROM dados WHERE k = 'log:erros'").first())?.v || "[]"); } catch {}
        const ig = l.find((x) => x.m === e.m && x.pg === e.pg); if (ig) { ig.n = (ig.n || 1) + 1; ig.ts = e.ts; ig.v = e.v; } else l.push({ ...e, n: 1 });
        l = l.sort((a, b) => b.ts - a.ts).slice(0, 60);
        await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES ('log:erros', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind(JSON.stringify(l), e.ts).run();
        return json({ ok: true }, 200, env, origem);
      }
      if (url.pathname === "/pedidos-acesso") {
        if (!quem.admin) return json({ erro: "Só o administrador vê os pedidos de acesso." }, 403, env, origem);
        let extra = {};
        if (req.method === "POST") {
          if (quem.amigo) return json({ erro: "Só o dono aprova ou recusa pedidos." }, 403, env, origem);
          let corpo = {}; try { corpo = await req.json(); } catch {}
          const r = await decidirPedido(env, corpo, url.origin);
          if (r.erro) return json(r, r.st || 400, env, origem);
          extra = { aviso: r.aviso, enviado: r.enviado };
        }
        return json({ pedidos: await pedidosDoDono(env), email: !!env.RESEND_API_KEY, ...extra }, 200, env, origem);
      }
      // Aparelhos da conta: ver, aprovar ou recusar aparelho novo, remover, trocar o principal
      if (url.pathname === "/aparelhos") {
        const conta = quem.amigo ? quem.chave : "dono";
        if (req.method === "POST") {
          let corpo = {}; try { corpo = await req.json(); } catch {}
          const r = await mexerAparelhos(env, conta, quem.disp, corpo);
          if (r.erro) return json(r, r.st || 400, env, origem);
        }
        return json(await listaAparelhos(env, conta, quem.disp), 200, env, origem);
      }
      if (url.pathname === "/alertas" && req.method === "GET") {
        if (!quem.admin) return json({ erro: "Só o administrador vê os alertas." }, 403, env, origem);
        return json({ alertas: await alertasRecentes(env) }, 200, env, origem);
      }
      // Caixa de entrada do administrador: correspondência do app (cópia dos e-mails que saem para o administrador),
      // alertas de segurança, pedidos de acesso e contas novas. Nunca mostra o conteúdo dos dados das pessoas.
      if (url.pathname === "/caixa" && req.method === "GET") {
        if (!quem.admin) return json({ erro: "Só o administrador vê esta caixa." }, 403, env, origem);
        const conv = await listaConvidados(env);
        return json({ correio: await correioRecente(env), alertas: await alertasRecentes(env, 30), pedidos: (await pedidosDoDono(env)).length, contas: conv.map((c) => ({ final: c.final, nome: c.nome, papel: c.papel, ts: c.ultimo, novo: !c.ultimo })), dono: !quem.amigo }, 200, env, origem);
      }
      if (url.pathname === "/sair" && req.method === "POST") {
        const t = req.headers.get("X-Torvy-Sessao");
        if (t) await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("sessao:" + (await sha256(t))).run();
        return json({ ok: true }, 200, env, origem);
      }
      if (url.pathname === "/sair-todos" && req.method === "POST") {
        const chaves = quem.amigo ? [quem.chave, quem.chave] : ["dono", donoChave(env)];
        const r = await env.DB.prepare("DELETE FROM dados WHERE (k >= 'sessao:' AND k < 'sessao;') AND (v IN (?, ?) OR v LIKE ? OR v LIKE ?)").bind(...chaves, chaves[0] + "|%", chaves[1] + "|%").run();
        return json({ ok: true, n: r.meta?.changes || 0 }, 200, env, origem);
      }
      // Usuário e senha do convidado: o dono cria para qualquer convidado; o convidado troca o próprio
      if (url.pathname === "/acesso") {
        if (req.method === "GET") return json(quem.amigo ? { usuario: (await acessoDe(env, quem.chave))?.u || "" } : { erro: "Use /convidados." }, quem.amigo ? 200 : 400, env, origem);
        let corpo = {}; try { corpo = await req.json(); } catch {}
        const chave = quem.amigo ? quem.chave : chaveNumero(String(corpo.num || ""));
        const r = await definirAcesso(env, chave, corpo);
        if (r.erro) return json(r, 400, env, origem);
        if (!corpo.remover) await destravarTudo(env, r.usuario, r.email, (await conviteEmailDe(env, chave))?.email); // senha trocada: a trava antiga não vale mais
        return json(quem.amigo ? { ok: true, usuario: r.usuario } : { ok: true, convidados: await listaConvidados(env) }, 200, env, origem);
      }
      // Convite por e-mail (só o dono): manda um link para a pessoa confirmar o e-mail e criar a própria senha
      if (url.pathname === "/convite-email" && req.method === "POST") {
        if (quem.amigo) return json({ erro: "Só o dono convida." }, 403, env, origem);
        if (!env.RESEND_API_KEY) return json({ erro: "O envio de e-mail ainda não está ligado (falta RESEND_API_KEY no Cloudflare)." }, 400, env, origem);
        let corpo = {}; try { corpo = await req.json(); } catch {}
        const r = await convidarPorEmail(env, chaveNumero(String(corpo.num || "")), String(corpo.email || ""), url.origin);
        if (r.erro) return json(r, r.st || 400, env, origem);
        return json({ ok: true, convidados: await listaConvidados(env) }, 200, env, origem);
      }
      // Link do convite para o dono mandar por conta própria, quando o e-mail não chega. Só para quem ainda não criou a conta:
      // de uma conta que já existe, nem o dono tira um link de entrada.
      if (url.pathname === "/convite-link" && req.method === "POST") {
        if (quem.amigo) return json({ erro: "Só o dono convida." }, 403, env, origem);
        let corpo = {}; try { corpo = await req.json(); } catch {}
        const c = chaveNumero(String(corpo.num || "")), cv = quemPelaChave(env, c)?.amigo ? await conviteEmailDe(env, c) : null;
        if (!cv || (await convidadoBloqueado(env, c))) return json({ erro: "Convide pelo e-mail primeiro." }, 400, env, origem);
        if ((await acessoDe(env, c))?.u) return json({ erro: "Essa pessoa já criou a conta. Ela entra com o e-mail ou usa Esqueci a senha." }, 400, env, origem);
        return json({ link: linkApp(env, "convite", await criarTokenEmail(env, c, "convite"), url.origin), email: cv.email }, 200, env, origem);
      }
      // Convidados (só o dono): ver quem está liberado e bloquear ou desbloquear sem mexer no Cloudflare
      if (url.pathname === "/convidados") {
        if (quem.amigo) return json({ erro: "Só o dono vê os convidados." }, 403, env, origem);
        let extra = {};
        if (req.method === "POST") {
          let corpo = {}; try { corpo = await req.json(); } catch {}
          const r = corpo.adicionar ? await adicionarConvidado(env, corpo.adicionar, url.origin) : corpo.papel ? await mudarPapel(env, String(corpo.num || ""), corpo.papel) : corpo.remover ? await removerConvidado(env, String(corpo.remover)) : corpo.religar ? await religarConta(env, String(corpo.religar)) : await bloquearConvidado(env, String(corpo.num || ""), corpo.bloquear !== false);
          if (r.erro) return json(r, 400, env, origem);
          extra = { aviso: r.aviso, enviado: r.enviado, para: r.email };
        }
        return json({ convidados: await listaConvidados(env, true), historico: await historicoConvites(env), fora: (await contasFora(env)).map(({ chave, u, e }) => ({ num: chave, final: chave.slice(-4), usuario: u, email: e })), email: !!env.RESEND_API_KEY, ...extra }, 200, env, origem);
      }
      // Notificações push: guarda a assinatura deste aparelho
      if (url.pathname === "/push") {
        let corpo = {}; if (req.method !== "GET") { try { corpo = await req.json(); } catch {} }
        const lista = await assinaturas(env, quem.k);
        if (req.method === "GET") { const { S } = await lerEstado(env, quem.k); return json({ chave: (await chavesVapid(env)).pub, aparelhos: lista.length, status: await statusAvisos(env, quem.k, S) }, 200, env, origem); }
        if (req.method === "POST") {
          if (!pushValido(corpo.sub)) return json({ erro: "Assinatura inválida." }, 400, env, origem);
          const nova = { endpoint: corpo.sub.endpoint, keys: { p256dh: corpo.sub.keys.p256dh, auth: corpo.sub.keys.auth }, ts: Date.now(), nome: String(corpo.nome || "").slice(0, 60) };
          const fim = await mudarAssinaturas(env, quem.k, (l) => [...l.filter((x) => x.endpoint !== nova.endpoint), nova]);
          return json({ ok: true, aparelhos: fim.length }, 200, env, origem);
        }
        if (req.method === "DELETE") {
          const resto = await mudarAssinaturas(env, quem.k, (l) => corpo.endpoint ? l.filter((x) => x.endpoint !== corpo.endpoint) : []);
          return json({ ok: true, aparelhos: resto.length }, 200, env, origem);
        }
      }
      // Teste: manda agora por todos os canais ligados (notificação e e-mail) e diz o que chegou em cada um
      if (url.pathname === "/relatorio/teste" && req.method === "POST") {
        const { S } = await lerEstado(env, quem.k);
        const r = await relatorioTeste(env, quem.k, S, { enviarEmail, emailDaConta, link: (env.APP_URL || APP_PADRAO).replace(/#.*$/, "") });
        return json(r, r.st || (r.erro ? 400 : 200), env, origem);
      }
      if (url.pathname === "/push/teste" && req.method === "POST") {
        const { S } = await lerEstado(env, quem.k);
        const r = await dispararAviso(env, quem.k, S, "⏰ Teste do Torvy: se você está vendo isto, os avisos chegam aqui. ✅", Date.now(), true);
        const ok = Number((String(r.push).match(/\d+/) || [0])[0]);
        return json({ ok, aparelhos: (await assinaturas(env, quem.k)).length, resultado: r, status: await statusAvisos(env, quem.k, S) }, 200, env, origem);
      }
      // Links pessoais: agenda (ICS) e atalho da Siri. Gerar de novo troca o link antigo.
      if (url.pathname === "/links" && req.method === "POST") {
        let corpo = {}; try { corpo = await req.json(); } catch {}
        const tipo = corpo.tipo === "atalho" ? "atalho" : corpo.tipo === "tick" ? "tick" : "ics";
        if (tipo === "tick" && quem.k !== "estado") return json({ erro: "Só o dono liga o agendador reserva." }, 403, env, origem);
        if (corpo.desligar) { await apagarLink(env, tipo, quem.k); return json({ ok: true }, 200, env, origem); }
        const t = await novoLink(env, tipo, quem.k);
        return json({ url: url.origin + (tipo === "ics" ? "/agenda.ics?t=" : tipo === "tick" ? "/tick?t=" : "/atalho?t=") + t }, 200, env, origem);
      }
      // Apagar tudo (LGPD): dados, sessões, push, links e chaves do Pluggy desta pessoa
      if (url.pathname === "/apagar-tudo" && req.method === "POST") {
        await apagarPessoa(env, quem);
        return json({ ok: true }, 200, env, origem);
      }
      // Plugin Open Finance (Meu Pluggy), cada pessoa com as próprias chaves
      if (url.pathname === "/pluggy") {
        if (req.method === "GET") return json(await statusPluggy(env, quem.k), 200, env, origem);
        if (req.method === "DELETE") return json(await apagarPluggy(env, quem.k), 200, env, origem);
        if (req.method === "POST") {
          let corpo; try { corpo = await req.json(); } catch { corpo = {}; }
          const r = await salvarPluggy(env, quem.k, corpo);
          if (r.erro) return json(r, 400, env, origem);
          return json({ ...(await sincronizarPluggy(env, quem.k, lerEstado, gravar)), ligado: true }, 200, env, origem);
        }
      }
      if (url.pathname === "/pluggy/sincronizar" && req.method === "POST") {
        const r = await sincronizarPluggy(env, quem.k, lerEstado, gravar);
        return json(r, r.erro ? 400 : 200, env, origem);
      }
      if (url.pathname === "/estado" && req.method === "GET") {
        ctx?.waitUntil?.(marcarVisto(env, quem.amigo ? quem.chave : "dono").catch(() => {}));
        const { S, u } = await lerEstado(env, quem.k);
        return json({ estado: u ? S : null, u, cripto: temChaveMestra(env), dono: !quem.amigo, admin: !!quem.admin, versao: VERSAO }, 200, env, origem);
      }
      if (url.pathname === "/estado" && req.method === "PUT") {
        const bruto = await req.text();
        if (bruto.length > 1_500_000) return json({ erro: "Dados grandes demais." }, 413, env, origem);
        let corpo; try { corpo = JSON.parse(bruto); } catch { return json({ erro: "Pedido inválido." }, 400, env, origem); }
        if (!corpo?.estado || !Array.isArray(corpo.estado.tx)) return json({ erro: "Pedido inválido." }, 400, env, origem);
        const u = await gravar(env, corpo.estado, Number(corpo.base) || 0, quem.k);
        if (u) return json({ u }, 200, env, origem);
        const atual = await lerEstado(env, quem.k);
        return json({ conflito: true, estado: atual.S, u: atual.u }, 409, env, origem);
      }
      if (url.pathname === "/pensar" && req.method === "POST") {
        if (!(await ritmoOk(env, "pensar:" + quem.k, 20))) return json({ erro: "Muitas perguntas seguidas. Espere um minuto." }, 429, env, origem);
        let corpo; try { corpo = await req.json(); } catch { return json({ erro: "Pedido inválido." }, 400, env, origem); }
        const [r, st] = await responder(env, quem, corpo);
        return json(r, st, env, origem);
      }
      // ----- tarefas em segundo plano: a pessoa pede no chat e continua usando o app -----
      if (url.pathname === "/tarefas" && req.method === "GET") return json({ ids: await tarefasDe(env, quem.k) }, 200, env, origem);
      if (url.pathname === "/tarefas" && req.method === "POST") {
        let corpo; try { corpo = await req.json(); } catch { return json({ erro: "Pedido inválido." }, 400, env, origem); }
        const id = String(corpo?.id || "");
        if (!/^[\w-]{4,40}$/.test(id)) return json({ erro: "Pedido inválido." }, 400, env, origem);
        if (corpo.cancelar === true) { await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(chaveTar(quem.k, id)).run(); return json({ ok: true }, 200, env, origem); }
        if (!String(corpo.texto || "").trim()) return json({ erro: "Sem mensagem." }, 400, env, origem);
        const ja = await tarefasDe(env, quem.k);
        if (ja.includes(id)) return json({ ok: true, andando: true }, 200, env, origem); // mesmo pedido de novo (internet caiu): não faz duas vezes
        if (ja.length >= MAX_TAREFAS) return json({ erro: `Já tenho ${MAX_TAREFAS} tarefas em andamento. Espere uma terminar.` }, 429, env, origem);
        if (!(await ritmoOk(env, "tarefa:" + quem.k, 10))) return json({ erro: "Muitas tarefas seguidas. Espere um minuto." }, 429, env, origem);
        const p = criarTarefa(env, quem, id, corpo).then((t) => rodarTarefa(env, t));
        ctx?.waitUntil?.(p.catch(() => {})); // se a pessoa fechar o app, o servidor ainda tem 30 s; o que faltar o agendador termina
        const r = await p;
        return json(r, 200, env, origem);
      }
      return json({ erro: "Caminho inválido." }, 404, env, origem);
    }

    if (req.method === "GET") return new Response("Torvy no ar.", { status: 200 });
    return new Response("", { status: 404 });
  }
}

// Responde uma mensagem do app. Devolve [corpo, status]. fim = tarefa em segundo plano (ver rodarTarefa)
async function responder(env, quem, corpo, fim = null) {
  // Anexo do app: foto (jpeg/png/webp/gif) ou PDF, em base64. Limites para caber no pedido da IA.
  const img = corpo?.imagem && /^image\/(jpeg|png|webp|gif)$/.test(String(corpo.imagem.tipo || "")) && typeof corpo.imagem.base64 === "string" && corpo.imagem.base64.length < 7_000_000 ? { tipo: corpo.imagem.tipo, base64: corpo.imagem.base64 } : null;
  const pdfB64 = typeof corpo?.pdf === "string" && corpo.pdf.length < 12_000_000 ? corpo.pdf : null;
  const texto = String(corpo?.texto || (img || pdfB64 ? "(arquivo anexado: leia e registre o que fizer sentido)" : ""));
  if (!texto) return [{ erro: "Sem mensagem." }, 400];
  if (texto.length > MAX_TEXTO) return [{ comando: "", resposta: `Essa mensagem tem ${texto.length.toLocaleString("pt-BR")} letras e eu leio até ${MAX_TEXTO.toLocaleString("pt-BR")} por vez, então não gravei nada para não cortar no meio. Divida em duas partes, ou mande como arquivo em Importar.` }, 200];
  const depK = String(corpo?.dep || ""), dep0 = DEPARTAMENTOS[depK] || null;
  const dep = dep0 ? { ...dep0, spec: (await specsCerebro(env))[depK] || dep0.spec } : null;
  const chatApp = Array.isArray(corpo.chat) ? corpo.chat.slice(-13) : null; // conversa do app, para dar contexto
  // Chat dentro de um projeto do app. O app manda o projeto junto, porque ele pode ter
  // acabado de ser criado e ainda não ter chegado ao servidor.
  const info = corpo.projeto && typeof corpo.projeto === "object" ? corpo.projeto : null;
  const idProj = info ? String(info.id || "").slice(0, 40) : String(corpo.projeto || "").slice(0, 40);
  let ia = null;
  for (let tentativa = 0; tentativa < 4; tentativa++) {
    const { S, u } = await lerEstado(env, quem.k);
    const chatSalvo = S.chat;
    if (chatApp) S.chat = chatApp;
    S.projetos = Array.isArray(S.projetos) ? S.projetos : [];
    let pj = idProj ? S.projetos.find((x) => x.id === idProj) : null;
    if (!pj && info && info.n && !(S.projApagados || []).includes(idProj)) {
      pj = { id: idProj, n: String(info.n).slice(0, 80), st: String(info.st || "ativo"), ini: String(info.ini || hoje()),
        notas: (Array.isArray(info.notas) ? info.notas : []).slice(-50).map((n) => ({ d: String(n.d || hoje()), x: String(n.x || "").slice(0, 2000), ts: +n.ts || Date.now() })),
        etapas: (Array.isArray(info.etapas) ? info.etapas : []).slice(-60).map((e) => ({ id: String(e.id || "").slice(0, 20) || Math.random().toString(36).slice(2, 10), t: String(e.t || "").slice(0, 200), ok: !!e.ok, ts: +e.ts || Date.now() })).filter((e) => e.t),
        ...(/^\d{4}-\d{2}-\d{2}$/.test(String(info.prazo || "")) ? { prazo: info.prazo } : {}) };
      S.projetos.push(pj);
    }
    // Resposta curta à pergunta "Pix ou crédito?" e "fatura vence dia X": resolve sem IA
    if (!ia && !fim && !pj && !dep && corpo.analise !== true && !img && !pdfB64 && texto.length <= 60) {
      S.chat = chatSalvo;
      const r = torvy(S).rapido(texto);
      if (r) { if (await gravar(env, S, u, quem.k)) return [{ comando: "", resposta: r, aplicado: true }, 200]; continue; }
      if (chatApp) S.chat = chatApp;
    }
    if (!ia) {
      const pedido = pj
        ? `[Conversa dentro do projeto "${pj.n}" (status ${pj.st}${pj.prazo ? ", prazo " + pj.prazo : ""}). Etapas: ${(pj.etapas || []).slice(-30).map((e) => (e.ok ? "[feita] " : "[aberta] ") + e.t).join(" | ") || "nenhuma"}. Anotações do projeto: ${(pj.notas || []).slice(-20).map((n) => n.d + ": " + n.x).join(" | ") || "nenhuma"}. ` +
          `Ajude a planejar e decidir. Quando pedirem um plano, quebre em etapas curtas e acionáveis (projeto_etapa, uma ação por etapa, até 8). Etapa concluída: projeto_etapa_ok. Prazo: projeto_prazo. Decisões e ideias: projeto_nota. Use sempre projeto "${pj.n}". ` +
          `Um plano completo do projeto vai numa nota com titulo "Plano: ${pj.n}". Em conversa sobre o projeto, responda normalmente, com detalhes se precisar.]\n${texto}`
        : corpo.analise === true ? `[Pedido de análise do relatório. NÃO devolva ações (acoes vazio); responda só com o texto da análise.]\n${texto}`
        : dep ? `[Você está falando como o departamento ${dep.n} do Torvy, dentro da página ${dep.pg}. Especificação: ${dep.spec} A conversa recente é a memória própria deste departamento. Pode registrar coisas de outras áreas se a pessoa pedir; o gerente e os outros departamentos ficam sabendo pelo quadro de avisos.]\n${texto}` : texto;
      const pedidoF = fim ? SEGUNDO + pedido : pedido;
      let extra = ""; // aviso do servidor: vai fora das aspas da mensagem, para a IA não achar que foi a pessoa que escreveu
      if (!quem.amigo && !dep && !pj && corpo.analise !== true && /\b(app|aplicativo|usu[aá]rios?|convidad|desempenho|bugs?|erros?|c[eé]rebro|administra)/i.test(texto)) {
        const R = await resumoCerebro(env);
        extra = `[Aviso do servidor: você também é o gerente geral do app e a conta conectada é a do dono. Números do app (sem conteúdo pessoal de ninguém): ${JSON.stringify(dadosAdmin(R)).slice(0, 5000)}]`;
      }
      // Relatório de fatura importada: os números vêm do sistema
      const relF = corpo.relFatura ? numerosFatura(S, String(corpo.relFatura).slice(0, 40)) : null;
      if (corpo.relFatura && !relF) return [{ comando: "", resposta: "Ainda não recebi essa fatura no servidor. Espere alguns segundos e peça a análise de novo." }, 200];
      ia = await pensar(env, S, { texto: relF ? `[Relatório da fatura importada: siga a seção 11 do assessor. Não devolva ações.]\n${pedidoF}` : pedidoF, imagem: img, pdf: pdfB64, numeros: relF, forte: !!fim || !!extra, tarefa: !!fim, extra }, quem);
      if (relF) ia = { ...ia, acoes: [] };
      // "E se...": a IA pediu a simulação; o sistema calcula e a IA escreve a resposta com o resultado (nada é gravado)
      const sims = (ia.acoes || []).filter((a) => a && a.tipo === "simular").slice(0, 6);
      if (sims.length && !ia.erro) {
        let res = ""; try { res = simular(S, sims); } catch (e) { console.error("simular", e); }
        if (res) {
          const outras = ia.acoes.filter((a) => a && a.tipo !== "simular");
          const ia2 = await pensar(env, S, { texto: `[Resultado da simulação feita pelo sistema. Nada foi gravado. Escreva a resposta com estes números (seção 9 do assessor) e não devolva a ação simular.]\n${res}\n\nMensagem da pessoa: ${pedidoF}`, dinheiro: true, extra }, quem);
          ia = ia2.erro ? { acoes: outras, resposta: "Simulação (nada foi gravado):\n" + res } : { ...ia2, acoes: [...outras, ...(ia2.acoes || []).filter((a) => a && a.tipo !== "simular")] };
        }
      }
    }
    if (ia.erro || (!ia.acoes.length && /n[aã]o (entendi|consegui)/i.test(String(ia.resposta || "")))) await somarDif(env, quem, ia.erro ? "erro da IA" : "não entendeu").catch(() => {});
    // Análise do relatório: só lê, nunca grava nada
    if (corpo.analise === true || !ia.acoes.length) return [{ erroIA: !!ia.erro || undefined, comando: "", resposta: ia.resposta || (ia.acoes.length ? "Não consegui analisar agora. Tenta de novo em um minuto?" : "Não entendi, pode reformular?") }, 200];
    S.chat = chatSalvo;
    if (fim && !(await fim.vale())) return [{ cancelada: true }, 200];
    const feitas = torvy(S).aplicar(ia.acoes), resposta = juntarResposta(ia.resposta, feitas) + (ia.parou ? `\n\n⚠️ O pedido era grande e parei depois de "${ia.parou}". Mande de novo só o que vem depois disso.` : "");
    fim?.poe(S, resposta); // tarefa em segundo plano: o resultado entra junto com o que foi gravado, de uma vez só
    if (await gravar(env, S, u, quem.k)) return [{ comando: "", resposta, aplicado: true }, 200];
  }
  return [{ comando: "", resposta: "Não consegui salvar agora. Tenta de novo em um minuto?" }, 200];
}

// ---------------- tarefas em segundo plano ----------------
// Cada pedido fica guardado (cifrado) em tar:<conta>|<id> até terminar; u = quando começou a última tentativa.
// O resultado entra na conversa e em S.fila, e o aparelho recebe uma notificação.
const MAX_TAREFAS = 3, TAREFA_PARADA = 4 * 60000;
const SEGUNDO = "[Tarefa em segundo plano: a pessoa pediu e continuou usando o app, então não está aqui para responder. Faça o trabalho inteiro agora e entregue o resultado pronto, com os números dos dados dela, em tópicos curtos. Não faça perguntas de volta: se faltar algo, use o mais provável e diga no fim o que você assumiu.]\n";
const chaveTar = (k, id) => `tar:${k}|${id}`;
async function tarefasDe(env, k) {
  const { results } = await env.DB.prepare("SELECT k FROM dados WHERE k >= ? AND k < ?").bind(`tar:${k}|`, `tar:${k}}`).all();
  return (results || []).map((r) => r.k.slice(`tar:${k}|`.length));
}
async function criarTarefa(env, quem, id, corpo) {
  const k = chaveTar(quem.k, id), agora = Date.now();
  const t = { id, tent: 1, ts: agora, conv: String(corpo.conv || "geral").slice(0, 60), titulo: String(corpo.titulo || corpo.texto).replace(/\s+/g, " ").trim().slice(0, 60),
    quem: { k: quem.k, amigo: !!quem.amigo, chave: quem.chave || "" },
    corpo: { texto: String(corpo.texto).slice(0, MAX_TEXTO + 1), dep: DEPARTAMENTOS[corpo.dep] ? corpo.dep : undefined, projeto: corpo.projeto, chat: (Array.isArray(corpo.chat) ? corpo.chat : []).slice(-13).map((m) => ({ w: m?.w === "eu" ? "eu" : "bot", x: String(m?.x || "").slice(0, 2000), ts: +m?.ts || 0 })) } };
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO NOTHING").bind(k, await fechar(env, "tarefa|" + k, JSON.stringify(t)), agora).run();
  return t;
}
async function rodarTarefa(env, t) {
  // O perfil do convidado é conferido de novo a cada volta, não o que valia quando a tarefa foi guardada
  const quem = t.quem.amigo ? { ...t.quem, admin: !!quemPelaChave(env, t.quem.chave)?.admin } : t.quem;
  const k = chaveTar(quem.k, t.id), apaga = () => env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(k).run();
  const vale = async () => !!(await env.DB.prepare("SELECT 1 AS s FROM dados WHERE k = ?").bind(k).first()); // cancelada ou conta apagada: a linha some
  let deu = true;
  const poe = (S, x) => {
    const agora = Date.now(), item = { id: t.id, c: t.conv, t: t.titulo, a: t.corpo.dep || "", st: deu ? "ok" : "erro", ts: t.ts, m: agora, fim: agora };
    S.fila = [...(Array.isArray(S.fila) ? S.fila : []).filter((f) => f && f.id !== t.id), item].slice(-40);
    const msg = { w: "bot", x, ts: agora, tar: t.id, ...(t.corpo.dep ? { dep: t.corpo.dep } : {}) };
    if (t.conv === "geral") S.chat = [...(S.chat || []), msg].slice(-MAX_CHAT);
    else if (t.conv.startsWith("pj:")) { const p = (S.projetos || []).find((y) => y.id === t.conv.slice(3)); if (p) p.chat = [...(p.chat || []), msg].slice(-200); }
    else if (!(S.convX?.[t.conv] > 0)) { S.chatPg = S.chatPg && typeof S.chatPg === "object" ? S.chatPg : {}; S.chatPg[t.conv] = [...(S.chatPg[t.conv] || []), msg].slice(-200); }
  };
  try {
    const antes = await lerEstado(env, quem.k);
    if ((quem.amigo && !antes.u) || (antes.S.fila || []).some((f) => f?.id === t.id && f.st === "ok" && f.fim >= t.ts)) { await apaga(); return { ok: true }; }
    let r = null;
    if (t.tent > 2) { deu = false; r = { resposta: "Não consegui terminar essa tarefa. Tente de novo, se possível com um pedido menor." }; }
    else [r] = await responder(env, quem, t.corpo, { vale, poe });
    if (r.cancelada || !(await vale())) return { cancelada: true };
    if (!r.aplicado) {
      if (r.erroIA || r.erro || !r.resposta) deu = false;
      const x = r.resposta || r.erro || "Não consegui terminar essa tarefa agora.";
      let foi = 0;
      for (let i = 0; i < 5 && !foi; i++) { const { S, u } = await lerEstado(env, quem.k); poe(S, x); foi = await gravar(env, S, u, quem.k); }
      if (!foi) return { ok: false }; // fica guardada: o agendador tenta de novo
    }
    await apaga();
    // Notificação só com o nome da tarefa: o resultado pode ter dados de dinheiro e a tela pode estar bloqueada
    const { S } = await lerEstado(env, quem.k), n = S.cfg?.notif || {};
    await dispararAviso(env, quem.k, { ...S, cfg: { ...S.cfg, notif: { ...n, email: n.canal === "email" ? n.email : false } } }, deu ? `Pronto: ${t.titulo}` : `Não consegui terminar: ${t.titulo}`, Date.now()).catch((e) => console.error("aviso da tarefa", e));
    return { ok: true, pronta: deu };
  } catch (e) { console.error("tarefa em segundo plano", e); return { ok: false }; }
}
// Agendador: retoma uma tarefa que parou no meio (a pessoa fechou o app e o tempo do pedido acabou). Uma por volta.
async function retomarTarefas(env) {
  const agora = Date.now();
  const l = await env.DB.prepare("SELECT k, v, u FROM dados WHERE k >= 'tar:' AND k < 'tar;' AND u < ? ORDER BY u LIMIT 1").bind(agora - TAREFA_PARADA).first();
  if (!l) return;
  let t; try { t = JSON.parse(await abrir(env, "tarefa|" + l.k, l.v)); } catch (e) { await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(l.k).run(); return; }
  t.tent++;
  const r = await env.DB.prepare("UPDATE dados SET v = ?, u = ? WHERE k = ? AND u = ?").bind(await fechar(env, "tarefa|" + l.k, JSON.stringify(t)), agora, l.k, l.u).run();
  if (r?.meta?.changes === 1) await rodarTarefa(env, t);
}

// ---------------- contas: dono e convidados ----------------

// Chave da conta do dono. Vem só de DONO ou de NUMEROS_PERMITIDOS (nunca de um convidado do app).
// Sem número nenhum no Cloudflare, o dono fica com uma chave que nenhum convidado tem.
export function donoChave(env) {
  const n = env.DONO || String(env.NUMEROS_PERMITIDOS || "").split(",").map((x) => x.replace(/\D/g, "")).find(Boolean) || "";
  return chaveNumero(n) || "__dono__";
}
export function permitidosDe(env) {
  return [...String(env.NUMEROS_PERMITIDOS || "").split(",").map((n) => n.replace(/\D/g, "")).filter(Boolean), ...(env._conv || []).map((c) => c.num)];
}
// Convidados cadastrados pelo app (Ajustes > Segurança e convidados), além dos de NUMEROS_PERMITIDOS.
// No banco: conv:<DDD+8> = {num, nome, ts} criptografado.
async function comConvidados(env) {
  if (!env?.DB) return env;
  try {
    await prepararBanco(env);
    const { results } = await env.DB.prepare("SELECT k, v FROM dados WHERE (k >= 'conv:' AND k < 'conv;')").all();
    const lista = [];
    for (const r of results || []) { try { lista.push(JSON.parse(await abrir(env, "conv|" + r.k.slice(5), r.v))); } catch (e) { console.log("convidado ilegível", r.k.slice(-4)); } }
    return { ...env, _conv: lista };
  } catch (e) { console.log("erro ao ler convidados", e.message); return env; }
}
// Número do Brasil com 55 + DDD + número (10 ou 11 dígitos depois do 55)
export function numeroBR(n) {
  let d = String(n || "").replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = "55" + d;
  return /^55[1-9]{2}9?\d{8}$/.test(d) ? d : "";
}
export async function adicionarConvidado(env, corpo, base, { semEmail = false } = {}) {
  const email = String(corpo.email || "").trim().toLowerCase(), nome = String(corpo.nome || "").trim().slice(0, 40), papel = corpo.papel === "admin" ? "admin" : "usuario";
  if (email && !EMAIL_OK.test(email)) return { erro: "E-mail inválido." };
  let num = String(corpo.num || "").trim() ? numeroBR(corpo.num) : "";
  if (String(corpo.num || "").trim() && !num) return { erro: "Celular inválido. Use DDD + número, por exemplo (11) 98888-7777, ou deixe em branco." };
  if (email) {
    const ja = await contaDoEmail(env, email);
    if (ja?.chave === "dono") return { erro: "Essa é a sua própria conta." };
    if (ja?.pendente && !ja.fora) { // já convidado e ainda sem conta: em vez de recusar, o convite sai de novo
      if (!env.RESEND_API_KEY) return { erro: "Esse e-mail já foi convidado." };
      const r = await convidarPorEmail(env, ja.chave, email, base);
      return r.erro ? { erro: r.erro } : { ok: true, enviado: true, email, aviso: "Esse e-mail já estava convidado: o convite foi enviado de novo para " + email + "." };
    }
    if (ja && !ja.fora) return { erro: "Esse e-mail já tem conta no Torvy. A pessoa entra com ele ou usa Esqueci a senha.", temConta: true };
    if (ja?.fora && !num) num = numeroDaChave(ja.chave); // conta antiga que ficou fora da lista: volta com os dados dela
  }
  if (!num) {
    if (!email) return { erro: "Coloque o e-mail da pessoa." };
    num = "1" + (await sha256("convidado|" + email)).replace(/\D/g, "").padEnd(11, "7").slice(0, 11); // conta só por e-mail
  }
  const chave = chaveNumero(num);
  if (chave === donoChave(env)) return { erro: "Essa é a sua própria conta." };
  if (permitidosDe(env).some((n) => chaveNumero(n) === chave)) return { erro: num.startsWith("1") && num.length === 12 ? "Esse e-mail já foi convidado." : "Esse número já está na lista." };
  if ((env._conv || []).length >= 50) return { erro: "Limite de 50 convidados pelo app." };
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?)").bind("conv:" + chave, await fechar(env, "conv|" + chave, JSON.stringify({ num, nome, papel, ts: Date.now() })), Date.now()).run();
  env._conv = [...(env._conv || []), { num, nome, papel, ts: Date.now() }];
  if (semEmail) return { ok: true, chave };
  if (email && env.RESEND_API_KEY) { const r = await convidarPorEmail(env, chave, email, base); if (r.erro) return { ok: true, aviso: "Convidado salvo, mas o e-mail não foi: " + r.erro }; return { ok: true, enviado: true, email }; }
  return { ok: true };
}
const numeroDaChave = (chave) => (chave.length === 12 && chave.startsWith("1") ? chave : "55" + chave);
// Contas que existem no banco mas saíram da lista de convidados (por exemplo, quando NUMEROS_PERMITIDOS foi apagado no Cloudflare).
// A pessoa acerta a senha e mesmo assim não entra: o dono vê aqui e decide se libera.
async function contasFora(env) {
  const r = await env.DB.prepare("SELECT k, v FROM dados WHERE (k >= 'acesso:' AND k < 'acesso;')").all(), out = [];
  for (const l of r.results || []) {
    const chave = l.k.slice(7); if (chave === "dono" || chave === donoChave(env) || quemPelaChave(env, chave)) continue;
    try { const a = JSON.parse(await abrir(env, "acesso|" + chave, l.v)); out.push({ chave, u: a.u || "", e: a.e || "" }); } catch {}
  }
  return out;
}
async function religarConta(env, num) {
  const c = (await contasFora(env)).find((x) => x.chave === num);
  if (!c) return { erro: "Essa conta não está mais fora da lista." };
  if ((env._conv || []).length >= 50) return { erro: "Limite de 50 convidados pelo app." };
  const novo = { num: numeroDaChave(c.chave), nome: c.u.slice(0, 40), papel: "usuario", ts: Date.now() };
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO NOTHING").bind("conv:" + c.chave, await fechar(env, "conv|" + c.chave, JSON.stringify(novo)), Date.now()).run();
  env._conv = [...(env._conv || []), novo];
  await destravarTudo(env, c.u, c.e);
  return { ok: true };
}
// Troca o perfil do convidado: usuário normal ou administrador (vê o Cérebro e a caixa de entrada do administrador)
async function mudarPapel(env, num, papel) {
  const chave = chaveNumero(num), c = (env._conv || []).find((x) => chaveNumero(x.num) === chave);
  if (!c) return { erro: "Esse convidado não foi cadastrado pelo app." };
  c.papel = papel === "admin" ? "admin" : "usuario";
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind("conv:" + chave, await fechar(env, "conv|" + chave, JSON.stringify(c)), Date.now()).run();
  return { ok: true };
}
// Tira o convidado da lista e apaga tudo dele (dados, acesso, sessões, links). Só quem foi cadastrado pelo app.
async function removerConvidado(env, num) {
  const chave = chaveNumero(num);
  if (!(env._conv || []).some((c) => chaveNumero(c.num) === chave)) return { erro: "Esse convidado não foi cadastrado pelo app." };
  await apagarPessoa(env, { k: "estado:" + chave, amigo: true, chave });
  await env.DB.prepare("DELETE FROM dados WHERE k IN (?, ?)").bind("conv:" + chave, "bloq:" + chave).run();
  env._conv = env._conv.filter((c) => chaveNumero(c.num) !== chave);
  return { ok: true };
}
// Quem é, a partir da chave do número (DDD + 8 dígitos). null se o número não está mais permitido.
export function quemPelaChave(env, chave) {
  const permitidos = permitidosDe(env);
  if (!chave || !permitidos.some((n) => chaveNumero(n) === chave)) return null;
  const amigo = chave !== donoChave(env);
  const admin = !amigo || (env._conv || []).some((c) => chaveNumero(c.num) === chave && c.papel === "admin");
  return { k: amigo ? "estado:" + chave : "estado", amigo, chave, admin };
}


// DDD + 8 dígitos, sem 55, sem zero na frente e sem o 9 do celular.
export function chaveNumero(n) {
  let d = String(n || "").replace(/\D/g, "").replace(/^0+/, "");
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  if (d.length === 11 && d[2] === "9") d = d.slice(0, 2) + d.slice(3);
  return d;
}

// Para onde responder: primeiro com o 9 (como fica na lista "Para" da Meta), depois como a Meta mandou.
// Guarda qual funcionou para as próximas partes da resposta.


// Lê os dados, aplica a mensagem e grava. Se o app gravou no meio do caminho, tenta de novo.
async function processar(env, entrada, quem = { k: "estado", amigo: false }) {
  let ia = null;
  for (let tentativa = 0; tentativa < 4; tentativa++) {
    const { S, u } = await lerEstado(env, quem.k);
    const novoAmigo = quem.amigo && u === 0;
    const T = torvy(S);
    S.chat.push({ w: "eu", x: entrada.rotulo, ts: Date.now(), via: entrada.via || "atalho" });
    delete S.zapUlt; delete S.zapDe;
    // Regra rápida (sem IA) só para texto curto com um pedido só. Áudio, foto e mensagens
    // com vários pedidos vão para a IA, que separa cada pedido em uma ação.
    let r = entrada.imagem || entrada.pdf || entrada.arquivo || entrada.audio || variosPedidos(entrada.texto) ? null : T.interpretar(entrada.texto);
    const assunto = entrada.assunto ?? entrada.texto;
    let dep = departamento(assunto);
    if (r === null) {
      if (!ia) ia = await pensar(env, S, entrada, quem);
      dep = ia.erro ? null : departamento(assunto, ia.acoes);
      r = juntarResposta(ia.resposta, T.aplicar(ia.acoes));
      if (!S.perfil.pulou && /\?\s*$/.test(ia.resposta || "")) S.perfil.perg = (S.perfil.perg || 0) + 1;
    }
    if (novoAmigo) r = BOAS_VINDAS_AMIGO + "\n\n" + r;
    else r = assinatura(dep) + r;
    S.chat.push({ w: "bot", x: r, ts: Date.now(), via: entrada.via || "atalho", ...(dep ? { dep } : {}) });
    S.chat = S.chat.slice(-MAX_CHAT);
    if (await gravar(env, S, u, quem.k)) return r;
  }
  return "Não consegui salvar agora. Tenta de novo em um minuto?";
}

const PEDIDOS = /\b(gastei|paguei|comprei|recebi|ganhei|vendi|faturei|agend\w*|marc[ao]\w*|marque|desmarc\w*|tarefa|comi|almocei|jantei|lanchei|tomei|anot\w*|nota|lembr\w*|fiz|treinei|conta|projeto|empresa|meta)\b/gi;
function variosPedidos(t) {
  t = String(t || "");
  return (t.match(PEDIDOS) || []).length >= 2 || t.length > 90;
}

// Junta a frase da IA com as confirmações de cada ação
function juntarResposta(resposta, feitas) {
  // muita coisa de uma vez: um resumo por tipo e, por extenso, só o que precisa da pessoa
  const lista = feitas.length > 12 && feitas.resumo ? feitas.resumo() : feitas.length > 1 ? feitas.map((f, i) => `${i + 1}. ${f}`).join("\n\n") : feitas.join("");
  // alguma parte não foi gravada: o "feito" da IA não vale, fica só o que o sistema confirmou
  const r = String(resposta || "").trim(), partes = [lista, feitas.falhou && /\b(feito|pront[oa]|registr|anot|cri(ei|ad)|agend|adicion|salv|grav|lembr|marqu|marcad)/i.test(r) ? "" : r].filter(Boolean);
  return partes.length ? partes.join("\n\n") : "Não entendi. Escreva *ajuda* para ver exemplos.";
}

const DICA_AUDIO = "Conversa em português do Brasil com o Torvy, sobre reais, Pix, academia, treino, dieta, proteína, calorias, agenda, tarefa, projeto e rotina.";
// Áudio vira texto com o Whisper do Cloudflare (grátis até ~200 minutos por dia)
async function transcreverBase64(audio, env, lang) {
  if (!audio || !env.AI) return "";
  const lg = lang === "en" || lang === "es" ? lang : "pt";
  try {
    // A dica com palavras comuns do Torvy ajuda o Whisper a acertar nomes, valores e pontuação
    let r = await env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio, language: lg, vad_filter: true, ...(lg === "pt" ? { initial_prompt: DICA_AUDIO } : {}) })
      .catch(() => env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio, language: lg }));
    let t = String(r?.text || "").trim();
    if (!t && r?.segments?.length) t = r.segments.map((x) => x.text).join(" ").trim();
    return t.replace(/[.!…]+$/, "");
  } catch (e) {
    console.error("erro ao transcrever", e);
    return "";
  }
}

// ---------------- Claude ----------------

// Tira pedaços quebrados de emoji (meio caractere), que fazem a API recusar o pedido inteiro
function limpo(t) {
  return String(t ?? "").replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");
}
function lerJSON(txt) {
  txt = String(txt || "").trim();
  try { return JSON.parse(txt); } catch { /* tenta achar o objeto no meio do texto */ }
  const m = txt.match(/\{[\s\S]*\}/);
  if (m) { try { return JSON.parse(m[0]); } catch { /* segue */ } }
  return null;
}
function codigoErro(e) {
  if (e?.status) return String(e.status);
  if (/timeout|timed out|abort/i.test(String(e?.name) + " " + String(e?.message))) return "tempo";
  if (e?.message === "resposta sem JSON") return "formato";
  return "rede";
}
// Guarda o último erro da IA (sem chave nem dados da pessoa) para o comando "diagnóstico"
async function guardarErroIA(env, e, etapa, model) {
  try {
    const info = { ts: Date.now(), etapa, model, cod: codigoErro(e), tipo: String(e?.error?.error?.type || e?.name || "").slice(0, 60), msg: String(e?.error?.error?.message || e?.message || e).replace(/sk-ant-[\w-]+/g, "sk-ant-…").slice(0, 240) };
    await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES ('ia:erro', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind(JSON.stringify(info), Date.now()).run();
  } catch { /* não é essencial */ }
}
const MODELO_PADRAO = "claude-haiku-5-5";
const MODELO_FORTE = "claude-opus-5-6";
// Departamentos do Torvy: cada página do app tem o seu agente. O gerente (conversa geral) coordena todos.
const DEPARTAMENTOS = {
  fin: { n: "Financeiro", pg: "Carteira", spec: "entradas, saídas, cartões, faturas, contas a pagar e a receber, parcelas (diga quantas faltam), dívidas (viram conta a pagar recorrente) e fechamento do mês. Alerte com calma quando o mês for fechar no vermelho e diga quanto precisa entrar ou cortar. Transferência entre cartões: registre e dê uma dica para não repetir." },
  pla: { n: "Planejamento", pg: "Planejamento", spec: "objetivo principal, plano em etapas curtas com valores e prazos realistas a partir dos dados; acompanhe o progresso e ajuste o plano." },
  proj: { n: "Metas e projetos", pg: "Projetos e metas", spec: "metas com prazo, projetos em etapas pequenas com verbo de ação, conquistas; diga com franqueza quando o prazo não fecha." },
  rot: { n: "Rotina", pg: "Rotina", spec: "hábitos, tarefas, horários realistas a partir de quando a pessoa acorda e dorme; no máximo 3 hábitos novos por vez. Treinos e atividades só como compromisso ou hábito, sem monitorar desempenho." },
  ag: { n: "Agenda", pg: "Calendário", spec: "compromissos, lembretes, conflito de horário, remarcar e cancelar; avise chuva ou tempestade quando a pessoa for sair." },
  rel: { n: "Relatórios", pg: "Relatórios", spec: "leitura da evolução no período, comparando com o objetivo; resumo curto com números e 3 próximos passos." },
  emp: { n: "Empresas", pg: "Empresas", spec: "receita, despesas e lucro de cada empresa ou projeto de venda (ex.: Mercado Livre), separados das contas pessoais; análise do que ganhou e perdeu." },
};
// Tempo total: o WhatsApp roda depois da resposta ao Meta e o Cloudflare dá cerca de 30 segundos para isso
const TEMPO_IA = 26000, TEMPO_IA_FORTE = 70000, TEMPO_IA_TAREFA = 170000; // tarefa em segundo plano: ninguém está esperando na tela
export const MAX_TEXTO = 30000; // letras por mensagem

// Resposta cortada no meio (tamanho ou tempo): aproveita as ações que chegaram inteiras e o texto que já veio
export function pedacos(txt) {
  const acoes = [], s = String(txt || ""), ini = s.search(/"acoes"\s*:\s*\[/);
  if (ini >= 0) {
    let i = s.indexOf("[", ini) + 1, nivel = 0, de = -1, str = false;
    for (; i < s.length; i++) {
      const c = s[i];
      if (str) { if (c === "\\") i++; else if (c === '"') str = false; continue; }
      if (c === '"') str = true; else if (c === "{") { if (!nivel++) de = i; } else if (c === "}") { if (!--nivel) { try { acoes.push(JSON.parse(s.slice(de, i + 1))); } catch { /* pedaço ruim */ } } } else if (c === "]" && !nivel) break;
    }
  }
  const m = /"resposta"\s*:\s*"((?:[^"\\]|\\.)*)/s.exec(s); let resposta = "";
  if (m) try { resposta = JSON.parse('"' + m[1].replace(/\\u[0-9a-f]{0,3}$/i, "").replace(/\n/g, "\\n") + '"'); } catch { /* sem texto aproveitável */ }
  return { acoes, resposta: resposta.trim() };
}
// Chama a IA lendo aos poucos. Devolve { r } inteiro, ou { corte, txt } quando parou no meio por tamanho ou por tempo.
async function chamarIA(client, params, ms) {
  const st = client.beta.messages.stream(params); let txt = "", estourou = false;
  st.on("text", (d) => { txt += d; });
  const t = setTimeout(() => { estourou = true; st.abort(); }, ms);
  try { const r = await st.finalMessage(); return r.stop_reason === "max_tokens" ? { r, corte: "tamanho", txt } : { r }; }
  catch (e) { if (estourou) { if (txt.length > 40) return { corte: "tempo", txt }; const x = new Error("timeout: a IA não respondeu a tempo"); x.name = "APIConnectionTimeoutError"; throw x; } throw e; }
  finally { clearTimeout(t); }
}

// Pergunta que pede análise de verdade vai para o modelo forte (MODELO_FORTE, padrão Opus 5.6); o resto, para o rápido (MODELO).
const PEDE_ANALISE = /plano|planilh|ajud[ae]|d[aá] pra|d[aá] para|vence|venc[ei]|treino|dieta|card[aá]pio|organiz|mont[ae]|fa[cç]a (um|uma)|faz (um|uma)|devo|vale a pena|analis|diagn[oó]st|compar|planej|estrat[eé]g|explic|por ?qu[eê]|resum|relat[oó]rio|simul|\be se\b|cen[aá]rio|conselho|avali|revis|audit|estud|redij|redig|escrev|crie|monte|elabor|ideia|sugest|melhor (forma|jeito)|o que (voc[eê] )?(acha|consegue|sabe)|como (funciona|fa[cç]o)|pesquis|internet|not[ií]cia|cota[cç][aã]o|pre[cç]o d/i;
const PEDE_INTERNET = /pesquis|internet|google|site|not[ií]cia|cota[cç][aã]o|d[oó]lar|euro|bitcoin|pre[cç]o d[eoa]|quanto custa|hor[aá]rio d[eoa]|endere[cç]o|clima|previs[aã]o do tempo|hoje no|lan[cç]amento|atualiza[cç][aã]o d[eoa]/i;
export const rotaIA = (texto, { imagem, pdf, dinheiro, forte } = {}) => {
  const t = String(texto || "");
  // registro curto ("gastei 20 no uber", "me lembra às 8") fica no modelo rápido
  const registro = t.length < 160 && !/\?/.test(t) && /^\s*(gastei|paguei|recebi|comprei|ganhei|transferi|anot|registr|lembr|me lembr|marc|agend|coloc|adicion|inclu|tir[ae]|apag|conclu|fiz|treinei|comi|bebi|tomei|pesei)/i.test(t);
  const perguntaDinheiro = ehDinheiro(t) && /\?|quanto|como|quando|posso|consigo|devo|sobra|cabe|fecha|vou conseguir|d[aá] pra|melhor/i.test(t);
  const web = !registro && PEDE_INTERNET.test(t);
  return { forte: !!(forte || imagem || pdf || dinheiro || web || (!registro && (t.length > 400 || PEDE_ANALISE.test(t) || perguntaDinheiro || (/\?/.test(t) && t.length > 28)))), web };
};
async function pensar(env, S, { texto, imagem, audio, pdf, numeros, dinheiro, forte: querForte, tarefa, extra }, quem = { amigo: false }) {
  if (quem.amigo && (await usoHoje(env, quem)) >= limiteAmigo(env)) {
    return { acoes: [], resposta: `Você chegou ao limite de ${limiteAmigo(env)} perguntas à IA hoje, neste teste. Comandos simples como "gastei 20 no uber" continuam funcionando, e amanhã libera de novo.` };
  }
  const usados = await usoHoje(env);
  if (usados >= limite(env)) {
    return { acoes: [], resposta: `Cheguei ao limite de ${limite(env)} perguntas à IA hoje, para proteger seu crédito. Comandos simples como "gastei 20 no uber" continuam funcionando.` };
  }
  if (!env.ANTHROPIC_API_KEY) return { acoes: [], resposta: "A chave da IA não está no Cloudflare. Coloque ANTHROPIC_API_KEY em Settings > Variables and Secrets do Worker.", erro: true };
  const inicio = Date.now();
  const T = torvy(S);
  const rota = rotaIA(texto, { imagem, pdf, dinheiro: dinheiro || !!numeros, forte: querForte });
  const conversa = S.chat.slice(rota.forte ? -21 : -13, -1)
    .map((c) => (c.w === "eu" ? "Usuário: " : "Torvy: ") + String(c.x).slice(0, rota.forte ? 1500 : 600)).join("\n");
  const origem = audio ? "\n(A mensagem nova veio de um ÁUDIO transcrito automaticamente: pode ter palavras trocadas ou sem pontuação. Entenda pelo sentido e trate todos os pedidos.)" : "";
  // Assessor: as contas vêm do sistema (assessor.js); a IA só escreve. Só vai quando a mensagem é de dinheiro.
  let blocoAss = "";
  if (dinheiro || ehDinheiro(texto) || numeros) { try { blocoAss = `\n\nNúmeros do assessor (calculados pelo sistema, use estes):\n${numerosAssessor(S)}${numeros ? "\n" + numeros : ""}`; } catch (e) { console.error("assessor", e); } }
  const pedido = limpo(`Contexto: ${T.contexto()}${blocoAss}${extra ? "\n\n" + extra : ""}\n\nConversa recente:\n${conversa || "(nenhuma)"}\n\nMensagem nova: """${texto || "(sem texto)"}"""${origem}`);
  const content = imagem
    ? [{ type: "image", source: { type: "base64", media_type: imagem.tipo, data: imagem.base64 } },
       { type: "text", text: pedido + "\n(A mensagem nova veio com a foto acima.)" }]
    : pdf
    ? [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: pdf } },
       { type: "text", text: pedido + "\n(A mensagem nova veio com o PDF acima.)" }]
    : pedido;

  const model = rota.forte ? env.MODELO_FORTE || MODELO_FORTE : env.MODELO || MODELO_PADRAO;
  const tempo = tarefa ? TEMPO_IA_TAREFA : rota.forte ? TEMPO_IA_FORTE : TEMPO_IA;
  const web = rota.web && env.PESQUISA !== "nao" ? [{ type: "web_search_20260318", name: "web_search", max_uses: 3 }] : null;
  // Instruções em blocos com cache: o primeiro é igual para todos; o segundo diz quem está conectado e leva o guia do dono ou do administrador (guia.js).
  const cache = { cache_control: { type: "ephemeral" } }, soDele = guiaPara(quem);
  const system = [{ type: "text", text: SISTEMA + "\n\n" + GUIA, ...cache }, { type: "text", text: soDele, ...(quem.amigo && !quem.admin ? {} : cache) }];
  // 1ª tentativa: resposta no formato fixo (JSON garantido pela API)
  const principal = {
    model,
    max_tokens: rota.forte ? 32000 : 12000, // é só o teto: o que segura de verdade é o tempo
    system,
    output_config: { effort: rota.forte ? "medium" : "low", format: FORMATO },
    messages: [{ role: "user", content }],
    ...(web ? { tools: web } : {}),
  };
  // Nos modelos que aceitam: se o modelo recusar por engano, a própria API tenta outro
  if (["claude-opus-5-6", "claude-sonnet-5-6", "claude-opus-5-5", "claude-sonnet-5-5", "claude-fable-5-2", "claude-fable-5-1", "claude-opus-5"].includes(model)) {
    principal.betas = ["server-side-fallback-2026-07-01"];
    principal.fallbacks = "default";
  }
  // 2ª tentativa, se a 1ª falhar por qualquer motivo que não seja chave, crédito ou excesso de uso:
  // modelo padrão, sem o formato fixo, pedindo o mesmo JSON no texto
  const reserva = {
    model: MODELO_PADRAO,
    max_tokens: rota.forte ? 32000 : 12000,
    system: [...system, { type: "text", text: "Responda SOMENTE com um objeto JSON no formato {\"acoes\": [...], \"resposta\": \"...\"}, sem texto antes ou depois." }],
    output_config: { effort: rota.forte ? "medium" : "low" },
    messages: [{ role: "user", content }],
    ...(web ? { tools: web } : {}),
  };

  // Pedido grande: a resposta parou no meio. Guarda o que veio inteiro e pede só o que falta, até acabar ou o tempo terminar.
  const continuar = async (client, params, v) => {
    let p = pedacos(v.txt), acoes = p.acoes, resposta = p.resposta, corte = v.corte;
    for (let volta = 0; corte && acoes.length && volta < 4; volta++) {
      const resta = Math.max(tempo, 55000) - (Date.now() - inicio) - 1000; if (resta < 8000) break;
      const falta = `\n\n[Continuação. A sua resposta anterior foi cortada no meio, mas estas ${acoes.length} ações já estão garantidas, nesta ordem: ${JSON.stringify(acoesPlanas(acoes))}. Devolva agora só as ações que FALTAM da mensagem, a partir da seguinte, sem repetir nenhuma. Se não faltar nada, devolva acoes vazio.]`;
      const c = params.messages[0].content, messages = [{ role: "user", content: typeof c === "string" ? c + falta : [...c, { type: "text", text: falta }] }];
      let w; try { w = await chamarIA(client, { ...params, messages }, resta); } catch (e) { console.error("continuação da IA", codigoErro(e)); break; }
      await somarUso(env).catch(() => {}); if (quem.amigo) await somarUso(env, quem).catch(() => {});
      if (w.r && !["end_turn", "max_tokens"].includes(w.r.stop_reason)) break;
      const txt = w.txt ?? w.r.content.filter((b) => b.type === "text").map((b) => b.text).join(""), q = pedacos(txt);
      // às vezes ela repete o último item da emenda: não grava duas vezes
      const fim = new Set(acoes.slice(-3).map((x) => JSON.stringify(x))); while (q.acoes.length && fim.has(JSON.stringify(q.acoes[0]))) q.acoes.shift();
      acoes = [...acoes, ...q.acoes]; resposta = q.resposta || resposta; corte = w.corte && q.acoes.length ? w.corte : w.corte ? "parou" : "";
      if (corte === "parou") break;
    }
    const planas = acoesPlanas(acoes);
    if (corte && planas.length) { const u = planas.at(-1); return { acoes: planas, resposta: "", parou: String(u.texto || u.cartao || u.projeto || u.tipo).slice(0, 60) }; }
    if (corte) return resposta ? { acoes: [], resposta: resposta + "\n\n(Parei aqui porque ficou longo. Escreva *continue* que eu sigo deste ponto.)" } : { acoes: [], resposta: "Esse pedido é grande e não deu tempo de terminar. Nada foi gravado. Mande de novo pedindo *em segundo plano*, que eu faço com calma e aviso quando ficar pronto.", erro: true };
    return { acoes: planas, resposta };
  };
  let ultimoErro = null;
  for (const [etapa, params] of [["principal", principal], ["reserva", reserva]]) {
    const resta = tempo - (Date.now() - inicio);
    if (resta < 6000) break;
    try {
      const client = new Anthropic({ apiKey: String(env.ANTHROPIC_API_KEY).trim(), maxRetries: 0 });
      const prazo = etapa === "principal" ? (rota.forte ? resta - 14000 : Math.min(17000, resta - 9000)) : resta - 500;
      let v = await chamarIA(client, params, prazo), r = v.r;
      // pesquisa na internet longa: a API pausa a vez; continua de onde parou (até 2 vezes)
      for (let i = 0; i < 2 && r?.stop_reason === "pause_turn" && !v.corte; i++) { v = await chamarIA(client, { ...params, messages: [...params.messages, { role: "assistant", content: r.content }] }, Math.max(5000, tempo - (Date.now() - inicio) - 500)); r = v.r; }
      if (r?.stop_reason === "schema_enforcement_failed" || r?.stop_reason === "pause_turn") throw new Error("formato: " + r.stop_reason);
      await somarUso(env).catch(() => {});
      if (quem.amigo) await somarUso(env, quem).catch(() => {});
      if (r?.stop_reason === "refusal") return { acoes: [], resposta: "Desculpa, não posso ajudar com isso." };
      if (v.corte) return await continuar(client, params, v);
      // com pesquisa na internet pode vir texto antes: o JSON é o último bloco
      const partes = r.content.filter((b) => b.type === "text").map((b) => b.text), txt = partes.join("");
      const serve = (o) => (o && typeof o === "object" && ("resposta" in o || "acoes" in o) ? o : null);
      const out = serve(lerJSON(partes.at(-1))) || serve(lerJSON(txt));
      if (!out) {
        if (etapa === "reserva" && txt.trim()) return { acoes: [], resposta: txt.trim() };
        throw new Error("resposta sem JSON");
      }
      return { acoes: acoesPlanas(out.acoes), resposta: String(out.resposta || "").trim() };
    } catch (e) {
      ultimoErro = e;
      console.error("erro na IA (" + etapa + ")", codigoErro(e), e?.message);
      await guardarErroIA(env, e, etapa, params.model);
      if (e instanceof Anthropic.AuthenticationError) return { acoes: [], resposta: "A chave da IA está errada ou foi apagada. Confira ANTHROPIC_API_KEY no Cloudflare.", erro: true };
      if (e instanceof Anthropic.RateLimitError && !/schema/i.test(String(e.message))) return { acoes: [], resposta: "Muitas perguntas seguidas. Espera um minutinho e manda de novo.", erro: true };
      if (e instanceof Anthropic.BadRequestError && /credit|balance/i.test(e.message)) return { acoes: [], resposta: "O crédito da IA acabou. Dá para recarregar em console.anthropic.com, em Billing.", erro: true };
    }
  }
  const cod = codigoErro(ultimoErro);
  if (pdf && (cod === "tempo" || cod === "formato")) return { acoes: [], resposta: "Esse PDF é grande e não deu tempo de ler tudo de uma vez. Para extrato e fatura, o jeito mais rápido é pelo app: Finanças > Importar extrato do banco > Escolher arquivo (lê na hora e já coloca as parcelas nos próximos meses). Ou me mande só a página com as compras.", erro: true };
  return { acoes: [], resposta: `Tive um problema para pensar agora (código ${cod}). Tenta de novo em um minuto? Se repetir, escreva *diagnóstico* que eu mostro o motivo.`, erro: true };
}

// "diagnóstico": mostra ao dono se a IA e o áudio estão funcionando, sem mostrar chave nenhuma
async function diagnostico(env, { testar = true } = {}) {
  const linhas = [];
  const k = String(env.ANTHROPIC_API_KEY || "");
  linhas.push("Chave da IA: " + (!k ? "FALTA (coloque ANTHROPIC_API_KEY no Cloudflare)" : /^sk-ant-/.test(k.trim()) ? (k !== k.trim() ? "tem espaço sobrando no começo ou no fim, apague e cole de novo" : "colocada") : "não parece uma chave da Anthropic (deve começar com sk-ant-)"));
  linhas.push("Modelo rápido: " + (env.MODELO || MODELO_PADRAO) + (env.MODELO ? " (definido em MODELO)" : " (padrão)") + " · modelo de análise: " + (env.MODELO_FORTE || MODELO_FORTE) + " · pesquisa na internet: " + (env.PESQUISA === "nao" ? "desligada" : "ligada"));
  linhas.push("Áudio (Workers AI): " + (env.AI ? "ligado" : "FALTA a ligação AI no Worker"));
  try {
    const { S } = await lerEstado(env, "estado"), st = await statusAvisos(env, "estado", S);
    linhas.push(...textoAgendador(await batimentos(env), Date.now()).filter(Boolean));
    linhas.push("Último aviso: " + (st.ultimo ? `${hBr(st.ultimo.ts)}, notificação ${st.ultimo.push}, e-mail ${st.ultimo.email || "—"}` : "nenhum ainda") + (st.modelo ? " · modelo fora das 24 h: ligado" : ""));
  } catch (e) { linhas.push("Agendador: não deu para ler (" + String(e?.message || e).slice(0, 80) + ")"); }
  const e = await env.DB.prepare("SELECT v FROM dados WHERE k = 'ia:erro'").first().catch(() => null);
  if (e) {
    try { const x = JSON.parse(e.v); linhas.push(`Último erro da IA: ${new Date(x.ts - 3 * 3600000).toISOString().slice(0, 16).replace("T", " ")} (Brasília), código ${x.cod}${x.tipo ? ", " + x.tipo : ""}: ${x.msg}`); } catch { /* ignora */ }
  } else linhas.push("Último erro da IA: nenhum guardado");
  if (k && testar) {
    const t0 = Date.now();
    try {
      const client = new Anthropic({ apiKey: k.trim(), timeout: 15000, maxRetries: 0 });
      const r = await client.beta.messages.create({ model: env.MODELO || MODELO_PADRAO, max_tokens: 300, output_config: { effort: "low" }, messages: [{ role: "user", content: "Responda só: ok" }] });
      linhas.push(`Teste agora: a IA respondeu em ${((Date.now() - t0) / 1000).toFixed(1)} s (${r.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim().slice(0, 20) || r.stop_reason}).`);
    } catch (x) {
      await guardarErroIA(env, x, "diagnóstico", env.MODELO || MODELO_PADRAO);
      linhas.push(`Teste agora: FALHOU, código ${codigoErro(x)}: ${String(x?.error?.error?.message || x?.message || x).slice(0, 200)}`);
    }
  }
  return "Diagnóstico do Torvy\n\n" + linhas.map((l) => "• " + l).join("\n");
}


// ---------------- links pessoais (ICS e atalho) ----------------
// link:<tipo>:<hash do token> = k, e linkde:<tipo>:<k> = hash (para trocar o link)
async function novoLink(env, tipo, k) {
  await apagarLink(env, tipo, k);
  const t = tokenAleatorio(), h = await sha256(t), agoraMs = Date.now();
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?)").bind(`link:${tipo}:${h}`, k, agoraMs).run();
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(`linkde:${tipo}:${k}`, h, agoraMs).run();
  return t;
}
async function apagarLink(env, tipo, k) {
  const l = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind(`linkde:${tipo}:${k}`).first();
  if (l) await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(`link:${tipo}:${l.v}`).run();
  await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(`linkde:${tipo}:${k}`).run();
}
async function donoDoLink(env, tipo, t) {
  if (!t || !/^[\w-]{20,}$/.test(t)) return null;
  const l = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind(`link:${tipo}:${await sha256(t)}`).first();
  return l ? l.v : null;
}
async function apagarPessoa(env, quem) {
  const chave = quem.k === "estado" ? "estado" : quem.chave;
  for (const tipo of ["ics", "atalho"]) await apagarLink(env, tipo, quem.k);
  await env.DB.prepare("DELETE FROM dados WHERE k >= ? AND k < ?").bind(`tar:${quem.k}|`, `tar:${quem.k}}`).run(); // tarefas em andamento
  await env.DB.prepare("DELETE FROM dados WHERE k IN (?, ?, ?, ?)").bind(quem.k, "push:" + quem.k, "pluggy:" + quem.k, "aviso:" + quem.k).run();
  await env.DB.prepare("DELETE FROM dados WHERE (k >= 'sessao:' AND k < 'sessao;') AND (v = ? OR v LIKE ?)").bind(chave, chave + "|%").run();
  if (quem.amigo) {
    const a = await acessoDe(env, quem.chave).catch(() => null);
    await env.DB.prepare("DELETE FROM dados WHERE k IN (?, ?, ?, ?, ?)").bind("acesso:" + quem.chave, "login:" + (a?.u || ""), "convmail:" + quem.chave, "esq:" + quem.chave, "disp:" + quem.chave).run();
    await destravarTudo(env, a?.u, a?.e);
    await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("tent:" + quem.chave).run();
    await env.DB.prepare("DELETE FROM dados WHERE k IN (?, ?) OR (k >= ? AND k < ?)").bind("esqn:" + quem.chave, "pedapn:" + quem.chave, "pedapd:" + quem.chave + ":", "pedapd:" + quem.chave + ";").run();
    await env.DB.prepare("DELETE FROM dados WHERE (k >= 'mailtok:' AND k < 'mailtok;') AND v LIKE ?").bind(quem.chave + "|%").run();
  }
}

// Agenda no formato do calendário (iPhone, Google, Outlook assinam este link)
const DIA_ICS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const escIcs = (t) => String(t || "").replace(/\\/g, "\\\\").replace(/[;,]/g, (m) => "\\" + m).replace(/\r?\n/g, "\\n");
// Alarmes do calendário: minutos antes (0 = na hora). O alarme toca com som mesmo com o Torvy fechado.
const alarmes = (t, mins) => [...new Set(mins.filter((n) => n >= 0))].flatMap((n) => ["BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + escIcs(t), "TRIGGER:" + (n ? "-PT" + n + "M" : "PT0S"), "END:VALARM"]);
// Próxima data (AAAA-MM-DD, Brasília) que cai num dos dias da semana da lista
function proximoDia(dias) {
  const n = new Date(Date.now() - 3 * 3600000);
  for (let i = 0; i < 7; i++) { const d = new Date(n.getTime() + i * 86400000); if (dias.includes(d.getUTCDay())) return d.toISOString().slice(0, 10); }
  return n.toISOString().slice(0, 10);
}
const dobrar = (L) => L.map((l) => l.length > 74 ? l.match(/.{1,74}/gu).join("\r\n ") : l).join("\r\n") + "\r\n";
// .ics de itens avulsos vindos do app: [{t, d, h, dias, min, ant}] (no máximo 12)
export function icsItens(itens) {
  const st = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z", L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Torvy//Evento//PT", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  let n = 0;
  for (const x of itens.slice(0, 12)) {
    const t = String(x?.t || "").slice(0, 140).trim(), h = String(x?.h || ""), dias = Array.isArray(x?.dias) ? x.dias.filter((i) => Number.isInteger(i) && i >= 0 && i < 7) : [];
    if (!t || !/^\d{1,2}:\d{2}$/.test(h)) continue;
    const d = dias.length ? proximoDia(dias) : String(x?.d || ""); if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) continue;
    const [hh, mm] = h.split(":").map(Number), dur = Math.min(240, Math.max(5, Number(x?.min) || 30));
    L.push("BEGIN:VEVENT", "UID:" + crypto.randomUUID() + "@torvy", "DTSTAMP:" + st, "DTSTART;TZID=America/Sao_Paulo:" + d.replace(/-/g, "") + "T" + String(hh).padStart(2, "0") + String(mm).padStart(2, "0") + "00", "DURATION:PT" + dur + "M",
      ...(dias.length ? ["RRULE:FREQ=WEEKLY;BYDAY=" + dias.map((i) => DIA_ICS[i]).join(",")] : []), "SUMMARY:" + escIcs(t), "DESCRIPTION:" + escIcs("Lembrete do Torvy"), ...alarmes(t, [Math.min(240, Math.max(0, Number(x?.ant) || 0)), 0]), "END:VEVENT");
    n++;
  }
  L.push("END:VCALENDAR");
  return n ? dobrar(L) : "";
}
function icsDe(S) {
  const esc = escIcs, antes = Math.min(240, Math.max(0, Number.isFinite(+S.cfg?.notif?.antes) ? +S.cfg.notif.antes : 30));
  const st = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z", L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Torvy//Agenda//PT", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:Torvy", "X-WR-TIMEZONE:America/Sao_Paulo", "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"];
  const lim = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
  for (const e of (S.ev || []).filter((x) => x.d >= lim)) {
    const [h, m] = String(e.h || "09:00").split(":").map(Number), ini = e.d.replace(/-/g, "") + "T" + String(h).padStart(2, "0") + String(m || 0).padStart(2, "0") + "00";
    const f = new Date(Date.UTC(2000, 0, 1, h, (m || 0) + 60)), fim = e.d.replace(/-/g, "") + "T" + String(f.getUTCHours()).padStart(2, "0") + String(f.getUTCMinutes()).padStart(2, "0") + "00";
    L.push("BEGIN:VEVENT", "UID:" + e.id + "@torvy", "DTSTAMP:" + st, "DTSTART;TZID=America/Sao_Paulo:" + ini, "DTEND;TZID=America/Sao_Paulo:" + (fim > ini ? fim : ini), "SUMMARY:" + esc(e.t), ...alarmes(e.t, [Number.isFinite(e.an) && e.an >= 0 ? Math.min(10080, e.an) : antes, 0]), "END:VEVENT");
  }
  // Lembretes (água, remédio, "me lembra de..."): evento curto no horário, com alarme na hora e repetição
  for (const x of (S.lembretes || []).filter((y) => y.on !== false && /^\d{1,2}:\d{2}$/.test(String(y.h || "")))) {
    const dt = x.dias?.length ? proximoDia(x.dias) : x.d; if (!dt || (!x.dias?.length && dt < lim)) continue;
    const [h, m] = x.h.split(":").map(Number), ini = dt.replace(/-/g, "") + "T" + String(h).padStart(2, "0") + String(m).padStart(2, "0") + "00";
    L.push("BEGIN:VEVENT", "UID:lem-" + x.id + "@torvy", "DTSTAMP:" + st, "DTSTART;TZID=America/Sao_Paulo:" + ini, "DURATION:PT15M", ...(x.dias?.length ? ["RRULE:FREQ=WEEKLY;BYDAY=" + x.dias.map((i) => DIA_ICS[i]).join(",")] : []), "SUMMARY:" + esc("⏰ " + x.t), ...alarmes(x.t, [0]), "END:VEVENT");
  }
  const n = new Date(Date.now() - 3 * 3600000);
  for (const c of S.contas || []) for (let i = 0; i < 3; i++) {
    const a = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + i, 1)), nd = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + 1, 0)).getUTCDate();
    const d = a.toISOString().slice(0, 8) + String(Math.min(c.dia, nd)).padStart(2, "0"), mk = d.slice(0, 7);
    if (c.pagos?.[mk] || !parcelaOk(c, mk) || d < (c.cri || "") || c.duv === mk) continue;
    const dd = d.replace(/-/g, ""), prox = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + 1)).toISOString().slice(0, 10).replace(/-/g, "");
    L.push("BEGIN:VEVENT", "UID:conta-" + c.id + "-" + mk + "@torvy", "DTSTAMP:" + st, "DTSTART;VALUE=DATE:" + dd, "DTEND;VALUE=DATE:" + prox, "SUMMARY:" + esc("Vence: " + c.n + " R$ " + Number(c.val).toFixed(2).replace(".", ",")), "END:VEVENT");
  }
  for (const r of S.receber || []) for (let i = 0; i < 3; i++) {
    const mk = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + i, 1)).toISOString().slice(0, 7), d = diaIso(r.dia, mk);
    if (!r.dia || (r.fixo ? r.ini && r.ini > mk : r.mes !== mk) || d < (r.cri || "") || r.duv === mk || recFeito(S, r, mk)) continue;
    L.push("BEGIN:VEVENT", "UID:receber-" + r.id + "-" + mk + "@torvy", "DTSTAMP:" + st, "DTSTART;VALUE=DATE:" + d.replace(/-/g, ""), "DTEND;VALUE=DATE:" + maisDias(d, 1).replace(/-/g, ""), "SUMMARY:" + esc("Entra: " + r.n + " R$ " + Number(r.val).toFixed(2).replace(".", ",")), "END:VEVENT");
  }
  for (let i = 0; i < 3; i++) {
    const a = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + i, 1)), mk = a.toISOString().slice(0, 7), nd = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth() + 1, 0)).getUTCDate();
    for (const f of faturasMes(S, mk)) {
      if (!f.dia) continue;
      const dia = Math.min(f.dia, nd), dd = mk.replace("-", "") + String(dia).padStart(2, "0"), prox = new Date(Date.UTC(a.getUTCFullYear(), a.getUTCMonth(), dia + 1)).toISOString().slice(0, 10).replace(/-/g, "");
      L.push("BEGIN:VEVENT", "UID:fatura-" + (f.id || "cartao") + "-" + mk + "@torvy", "DTSTAMP:" + st, "DTSTART;VALUE=DATE:" + dd, "DTEND;VALUE=DATE:" + prox, "SUMMARY:" + esc("Vence: fatura " + f.n + " R$ " + f.val.toFixed(2).replace(".", ",")), "END:VEVENT");
    }
  }
  L.push("END:VCALENDAR");
  return dobrar(L);
}

// ---------------- lembretes (Cron Trigger a cada minuto; a cada 5 também funciona, com até 5 min de atraso) ----------------
export const contatoVapid = (env, url) => env.APP_URL || (url ? url.origin : APP_PADRAO);
const TXT_TIPO = { refeicao: "🍽️", agua: "💧", suplemento: "💊", remedio: "💊", outro: "⏰" };
// Devolve a lista do que vence agora (e marca para não repetir). "agoraMs" permite testar.
export function vencidos(S, agoraMs = Date.now()) {
  const n = new Date(agoraMs - 3 * 3600000), dia = n.toISOString().slice(0, 10);
  const min = n.getUTCHours() * 60 + n.getUTCMinutes(), hm = (x) => { const [a, b] = String(x || "").split(":").map(Number); return a * 60 + (b || 0); };
  // "alvo" em minutos a partir da meia-noite de hoje: negativo é ontem, 1440 ou mais é amanhã. Assim nada se perde na virada do dia.
  const noPrazo = (alvo, tol = 15) => alvo <= min && min - alvo < tol; // tolera atraso do cron
  const cfg = S.cfg || {}, notif = cfg.notif || {}, tipos = notif.tipos || {}, out = [];
  if (notif.ligado === false) return out;
  const ontem = maisDias(dia, -1);
  for (const x of S.lembretes || []) {
    if (x.on === false || tipos[x.tipo || "outro"] === false || !/^\d{1,2}:\d{2}$/.test(String(x.h || ""))) continue;
    for (const d of [dia, ontem]) {
      if (!(x.dias?.length ? x.dias.includes(new Date(d + "T12:00:00Z").getUTCDay()) : x.d === d)) continue;
      const alvo = hm(x.h) - (d === dia ? 0 : 1440), marca = d + " " + x.h;
      // criado depois da hora de hoje: começa na próxima vez. Lembrete de uma vez com o agendador parado ainda sai, até 2 horas depois
      if (x.ult === marca || (x.ts && x.ts > agoraMs - (min - alvo - 1) * 60000)) continue;
      if (!noPrazo(alvo, !x.dias?.length && x.ts ? 120 : 15)) continue;
      x.ult = marca; if (!x.dias?.length) x.on = false;
      out.push((TXT_TIPO[x.tipo] || "⏰") + " Lembrete: " + x.t + (min - alvo >= 15 ? ` (era às ${x.h})` : "")); break;
    }
  }
  // Compromissos: um aviso antes (30 min, ou o que a pessoa escolher) e outro na hora. A marca leva dia e hora: remarcou, avisa de novo.
  // Marcado pouco antes da hora (ex.: teste para daqui a 5 min), o aviso "antes" sai na hora seguinte do agendador.
  const antes = Math.min(240, Math.max(0, Number.isFinite(+notif.antes) ? +notif.antes : 30));
  if (tipos.agenda !== false) for (const e of S.ev || []) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(e.d || "")) || !/^\d{1,2}:\d{2}$/.test(String(e.h || ""))) continue;
    const dd = diasEntre(dia, e.d); if (dd < -1 || dd > 8) continue;
    const alvo = dd * 1440 + hm(e.h), marca = e.d + " " + e.h, ja = (v) => v === marca || v === e.d; // só o dia = marca das versões até a 2.9
    const meu = Number.isFinite(e.an) && e.an >= 0 ? Math.min(10080, e.an) : null, perto = meu !== null && meu <= 240 ? meu : antes, falta = alvo - min;
    if (!ja(e.avh) && noPrazo(alvo)) { e.avh = marca; e.av = marca; out.push(`📅 Agora: ${e.t}, às ${e.h}.`); continue; }
    if (falta <= 0) continue;
    if (meu > 240 && !ja(e.avl) && falta <= meu && falta > meu - 360 && falta > perto) { e.avl = marca; out.push(`📅 ${dd === 0 ? "Hoje" : dd === 1 ? "Amanhã" : `Daqui a ${dd} dias`}: ${e.t}, às ${e.h}.`); }
    else if (perto && !ja(e.av) && falta <= perto) { e.av = marca; out.push(`📅 Daqui a ${falta} minuto${falta > 1 ? "s" : ""}: ${e.t}, às ${e.h}.`); }
  }
  // Uma vez por dia, no horário escolhido (até 6 h depois, se o agendador atrasar): contas, faturas, a receber e prazos
  const alvoDia = hm(notif.horaContas || "09:00"), amanha = maisDias(dia, 1), real = (v) => "R$ " + Number(v).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  if (tipos.contas !== false && S.contasAv !== dia && noPrazo(alvoDia, 360)) {
    // cada vencimento em volta de hoje (também na virada do mês). Quem ainda vai confirmar a data (duv) não recebe cobrança.
    const cai = (x, d) => diaIso(x.dia, d.slice(0, 7)) === d && !(x.duv === d.slice(0, 7) && d <= dia), l = [], rc = [];
    for (const [d, q] of [[ontem, "venceu ontem e ainda está em aberto"], [dia, "vence hoje"], [amanha, "vence amanhã"]]) {
      for (const c of S.contas || []) if (cai(c, d) && parcelaOk(c, d.slice(0, 7)) && !c.pagos?.[d.slice(0, 7)] && (d !== ontem || (c.cri && c.cri <= d))) l.push([c, q]);
      if (d !== amanha) for (const r of S.receber || []) { const mk = d.slice(0, 7); if (cai(r, d) && (r.fixo ? !r.ini || r.ini <= mk : r.mes === mk) && !recFeito(S, r, mk) && (d === dia || (r.cri && r.cri <= d))) rc.push([r, d === dia]); }
    }
    S.contasAv = dia;
    if (l.length) out.push("💳 " + l.map(([c, q]) => `${c.n} de ${real(c.val)} ${q}`).join("; ") + '. Responda "paguei ' + l[0][0].n.toLowerCase() + '" quando pagar.');
    if (rc.length) out.push("💰 " + rc.map(([r, h]) => `${r.n} de ${real(r.val)} ${h ? "cai hoje" : "era para ter caído ontem"}`).join("; ") + ". Quando entrar, marque Recebi na Carteira.");
    // fatura do cartão que vence hoje ou amanhã (um dia 31 em mês curto conta como o último dia)
    const fv = [];
    for (const d of [dia, amanha]) for (const f of faturasMes(S, d.slice(0, 7))) if (f.dia && diaIso(f.dia, d.slice(0, 7)) === d) fv.push(`A fatura ${f.n} de ${real(f.val)} vence ${d === dia ? "hoje" : "amanhã"}`);
    if (fv.length) out.push("💳 " + fv.join("; ") + ".");
  }
  if (tipos.agenda !== false && S.prazosAv !== dia && noPrazo(alvoDia, 360)) {
    const pz = [...(S.metas || []).filter((m) => !m.feito).map((m) => [m.t, m.prazo, "a meta"]), ...(S.projetos || []).filter((p) => p.st === "ativo").map((p) => [p.n, p.prazo, "o projeto"])].filter(([t, p]) => t && (p === dia || p === amanha));
    S.prazosAv = dia;
    if (pz.length) out.push("🎯 " + pz.map(([t, p, q]) => `O prazo d${q} "${t}" é ${p === dia ? "hoje" : "amanhã"}`).join("; ") + ".");
  }
  // limpa lembretes de uma vez já passados há mais de 2 dias
  const corte = new Date(agoraMs - 3 * 3600000 - 2 * 86400000).toISOString().slice(0, 10);
  S.lembretes = (S.lembretes || []).filter((x) => x.dias?.length || x.on !== false || (x.d || dia) >= corte);
  return out;
}
async function rodarLembretes(env, agoraMs = Date.now()) {
  const r = await env.DB.prepare("SELECT k FROM dados WHERE k = 'estado' OR (k >= 'estado:' AND k < 'estado;')").all();
  for (const { k } of r.results || []) {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const { S, u } = await lerEstado(env, k);
      const msgs = vencidos(S, agoraMs), av = assessorVence(S, agoraMs);
      if (!msgs.length && !av) { break; }
      const texto = msgs.join("\n");
      S.chat = Array.isArray(S.chat) ? S.chat : [];
      if (texto) S.chat.push({ w: "bot", x: texto, ts: agoraMs, via: "lembrete" });
      // aviso do assessor: os números ficam na conversa e em Notificações; no aparelho vai só o título
      if (av) S.chat.push({ w: "bot", x: av.t + (av.x ? "\n" + av.x : ""), ts: agoraMs, via: "assessor" });
      S.chat = S.chat.slice(-MAX_CHAT);
      if (!(await gravar(env, S, u, k))) continue;
      if (texto) await dispararAviso(env, k, S, texto, agoraMs);
      if (av) await dispararAviso(env, k, S, av.t, agoraMs, false, { soPush: true, tag: "assessor" });
      break;
    }
  }
}
// Manda o aviso pelos canais que a pessoa deixou ligados (notificação do app e e-mail) e guarda o resultado (sem o texto).
// canal: "auto" = notificação e e-mail; "push" = só notificação; "email" = só e-mail. Sem WhatsApp.
const MAX_EMAIL_AVISO_DIA = 20;
async function dispararAviso(env, k, S, texto, agoraMs, teste = false, op = {}) {
  const notif = S.cfg?.notif || {}, canal = ["auto", "push", "email"].includes(notif.canal) ? notif.canal : "auto";
  const res = { ts: agoraMs, push: "desligado", email: "desligado", teste: teste || undefined };
  if (notif.email !== false && canal !== "push" && !op.soPush) {
    const conta = k === "estado" ? "dono" : k.slice(7);
    const para = await emailDaConta(env, conta).catch(() => "");
    if (!para || !env.RESEND_API_KEY) res.email = !para ? "sem e-mail" : "e-mail não ligado";
    else if ((await contar(env, "avmail:" + k, 86400000)) > MAX_EMAIL_AVISO_DIA) res.email = "limite do dia";
    else res.email = (await enviarEmail(env, para, teste ? "Torvy · teste de aviso" : op.titulo || "Torvy: " + texto.split("\n")[0].slice(0, 70), emailHtml(op.titulo || "Lembrete do Torvy", texto, "Abrir o Torvy", (env.APP_URL || APP_PADRAO).replace(/#.*$/, ""), op.rodape), texto + (op.rodape ? "\n\n" + op.rodape : ""))) ? "ok" : "erro";
  }
  if (notif.push !== false && canal !== "email") {
    const subs = await assinaturas(env, k);
    if (!subs.length) res.push = "nenhum aparelho";
    else {
      const fica = []; let ok = 0;
      for (const sub of subs) { const r = await enviarPush(env, sub, { titulo: op.titulo || (teste ? "Torvy · teste" : "Torvy"), texto: op.resumo || (S.cfg?.curto && !teste ? texto.split("\n")[0] : texto), tag: op.tag || "lembrete-" + agoraMs, urgente: !op.tag }, contatoVapid(env)); if (r === "ok") ok++; if (r !== "sumiu") fica.push(sub); }
      // tira só os que sumiram (desinstalou ou revogou), sem apagar um aparelho que ativou enquanto o aviso saía
      const sumiram = new Set(subs.filter((x) => !fica.includes(x)).map((x) => x.endpoint));
      if (sumiram.size) await mudarAssinaturas(env, k, (l) => l.filter((x) => !sumiram.has(x.endpoint)));
      res.push = ok ? `ok (${ok} aparelho${ok > 1 ? "s" : ""})` : "erro";
    }
  }
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind("aviso:" + k, JSON.stringify(res), agoraMs).run().catch(() => {});
  return res;
}
// Estado do agendador e do último aviso, para o app e o "diagnóstico"
async function statusAvisos(env, k, S) {
  const c = await env.DB.prepare("SELECT v, u FROM dados WHERE k = 'cron:ult'").first().catch(() => null);
  const b = await batimentos(env);
  const a = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind("aviso:" + k).first().catch(() => null);
  let ult = null; try { ult = a ? JSON.parse(a.v) : null; } catch { /* ignora */ }
  return { cron: c ? Number(c.u) : 0, fonte: c?.v === "reserva" || c?.v === "carona" ? c.v : c ? "cloudflare" : "", cf: b.cloudflare, res: b.reserva, agora: Date.now(), ultimo: ult };
}
// Os avisos só saem sozinhos (app fechado) se o Cron do Cloudflare ou a reserva estiverem vivos
const VIVO_MS = 5 * 60000;
function textoAgendador(b, agora) {
  const ha = (t) => { const m = Math.round((agora - t) / 60000); return m < 1 ? "menos de 1 minuto" : m + " min"; };
  const cf = b.cloudflare && agora - b.cloudflare < VIVO_MS, res = b.reserva && agora - b.reserva < VIVO_MS;
  return [
    cf || res ? "AVISOS AUTOMÁTICOS: OK. Os lembretes saem sozinhos, mesmo com o app fechado." : "AVISOS AUTOMÁTICOS: DESLIGADOS. Com o app fechado nenhum lembrete sai sozinho (só o botão Testar funciona). Ligue o Cron do Cloudflare (abaixo) ou o agendador reserva do app (Plugins > Lembretes).",
    "",
    "Cron do Cloudflare: " + (cf ? "RODANDO, última volta há " + ha(b.cloudflare) : (b.cloudflare ? "PARADO, última volta há " + ha(b.cloudflare) + "." : "NUNCA RODOU.") + " No Cloudflare: Workers > torvy > Settings (Configurações) > Trigger events > Cron triggers. Se estiver escrito \"No cron triggers configured\", toque em Add, escolha Custom, cole * * * * * e salve. Em até 15 minutos aparece aqui como RODANDO."),
    "Agendador reserva (cron-job.org): " + (res ? "RODANDO, última chamada há " + ha(b.reserva) : b.reserva ? "parado, última chamada há " + ha(b.reserva) : "não ligado (opcional)"),
    "Carona (app aberto): " + (b.carona ? "última volta há " + ha(b.carona) : "ainda não rodou"),
  ];
}
// Última volta de cada fonte do agendador (0 = nunca)
async function batimentos(env) {
  const r = await env.DB.prepare("SELECT k, u FROM dados WHERE k IN ('cron:cloudflare', 'cron:reserva', 'cron:carona')").all().catch(() => ({ results: [] }));
  const o = { cloudflare: 0, reserva: 0, carona: 0 };
  for (const x of r.results || []) o[x.k.slice(5)] = Number(x.u);
  return o;
}
const hBr = (ms) => new Date(ms - 3 * 3600000).toISOString().slice(11, 16);

// ---------------- banco D1 ----------------

let bancoPronto = false;
async function prepararBanco(env) {
  if (bancoPronto) return;
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS dados (k TEXT PRIMARY KEY, v TEXT NOT NULL, u INTEGER NOT NULL DEFAULT 0)").run();
  bancoPronto = true;
}

async function lerEstado(env, k = "estado") {
  const linha = await env.DB.prepare("SELECT v, u FROM dados WHERE k = ?").bind(k).first();
  if (!linha) return { S: estadoVazio(), u: 0 };
  return { S: JSON.parse(await abrir(env, "estado|" + k, linha.v)), u: Number(linha.u) };
}

// Grava só se ninguém gravou depois da versão "base". Devolve a nova versão, ou 0 se houve conflito.
async function gravar(env, S, base, k = "estado") {
  const u = Math.max(Date.now(), base + 1);
  S.u = u;
  const v = await fechar(env, "estado|" + k, JSON.stringify(S));
  const r = base === 0
    ? await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO NOTHING").bind(k, v, u).run()
    : await env.DB.prepare("UPDATE dados SET v = ?, u = ? WHERE k = ? AND u = ?").bind(v, u, k, base).run();
  return r.meta.changes === 1 ? u : 0;
}

async function primeiraVez(env, id) {
  const agoraMs = Date.now();
  await env.DB.prepare("DELETE FROM dados WHERE (k >= 'visto:' AND k < 'visto;') AND u < ?").bind(agoraMs - 2 * 86400000).run();
  const r = await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO NOTHING").bind("visto:" + id, agoraMs).run();
  return r.meta.changes === 1;
}

const limite = (env) => Number(env.LIMITE_DIARIO || 1000);
const limiteAmigo = (env) => Number(env.LIMITE_AMIGO || 300);
// Contador do dia: total (sem "quem") ou de um amigo.
const chaveUso = (quem) => "uso:" + hoje() + (quem?.amigo ? ":" + quem.chave : "");
// Dificuldades por pessoa (só o tipo e quando; nunca o texto da mensagem): dif:<chave> = {n, ult, tipos:{}}
const chaveDif = (quem) => "dif:" + (quem?.amigo ? quem.chave : "dono");
async function somarDif(env, quem, tipo) {
  const k = chaveDif(quem), l = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind(k).first();
  let d = { n: 0, ult: 0, tipos: {} }; try { if (l?.v) d = JSON.parse(l.v); } catch {}
  d.n++; d.ult = Date.now(); d.tipos[tipo] = (d.tipos[tipo] || 0) + 1;
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind(k, JSON.stringify(d), Date.now()).run();
}
async function lerDif(env, chave) { const l = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind("dif:" + chave).first(); try { return l?.v ? JSON.parse(l.v) : { n: 0, ult: 0, tipos: {} }; } catch { return { n: 0, ult: 0, tipos: {} }; } }
async function specsCerebro(env) { try { return JSON.parse((await env.DB.prepare("SELECT v FROM dados WHERE k = 'cerebro:spec'").first())?.v || "{}") || {}; } catch { return {}; } }
// Só números e situação para a IA do administrador (sem e-mail, sem nome de usuário)
function dadosAdmin(R) {
  return { usuarios: R.usuarios.map((u) => ({ final: u.final, bloqueado: u.bloqueado, ultimoUsoDias: u.ultimo ? Math.round((Date.now() - u.ultimo) / 864e5) : null, iaHoje: u.iaHoje, dificuldades: u.dif })),
    dono: R.dono, pedidosAbertos: R.pedidos, ultimoErroIA: R.iaErro, errosDoApp: (R.erros || []).slice(0, 25).map(({ m, pg, v, n, ts }) => ({ m, pg, v, n, ts })), versao: VERSAO };
}
// Conversa com um agente do funil: quem ele é, a instrução dele e os erros guardados da área dele
const AG_PG = { fin: ["fin", "car", "lan"], ag: ["ag"], rot: ["rot"], proj: ["proj", "die"], pla: ["pla"], rel: ["rel"], emp: ["emp"], leitor: ["imp"] };
const AG_SIS = { ger: ["Gerente geral", "coordena os departamentos, distribui os pedidos, vigia o app inteiro e diz o que melhorar."], leitor: ["Leitor", "lê fotos, PDFs, planilhas e textos anexados nas conversas e em Importar."], vigia: ["Vigia", "vigia prazos, contas, compromissos e o clima e manda os avisos por notificação e e-mail; a saúde dele são as linhas de avisos automáticos, Cron, notificações e e-mail do diagnóstico."] };
function blocoAgente(k, R, sp) {
  k = String(k || ""); const d = DEPARTAMENTOS[k], s = AG_SIS[k]; if (!d && !s) return "";
  const er = (R.erros || []).filter((e) => !AG_PG[k] || AG_PG[k].includes(e.pg)).slice(0, 15).map(({ m, pg, v, n, ts }) => ({ erro: m, pagina: pg, versao: v, vezes: n || 1, quando: new Date(ts - 3 * 3600000).toISOString().slice(0, 16).replace("T", " ") }));
  return `\n[Nesta conversa você responde como o agente ${d ? d.n : s[0]} do Torvy, em primeira pessoa. ${d ? "Sua função: " + (sp[k] || d.spec) : "Sua função: " + s[1]} Se perguntarem se teve erro, como está funcionando ou o que melhorar, responda com os registros abaixo: quantos, em que página, quando e o que significam em palavras simples. Se a lista estiver vazia, diga que não há erro registrado na sua área e que isso não prova que nada falhou. Não invente erro, número nem execução que não esteja nos dados.]\nErros registrados ${AG_PG[k] ? "na sua área" : "no app"}: ${er.length ? JSON.stringify(er) : "nenhum"}`;
}
// O que os comunicados usam do servidor (comunicados.js)
const FCOM = {
  lerEstado, gravar, dispararAviso, contar,
  podeReceber: async (env, c) => !!quemPelaChave(env, c)?.amigo && !(await convidadoBloqueado(env, c)) && !!(await acessoDe(env, c))?.u,
  // quem já criou a conta e não está bloqueado
  pessoas: async (env) => {
    const out = [], dono = donoChave(env);
    for (const n of permitidosDe(env)) {
      const c = chaveNumero(n); if (c === dono || out.some((x) => x.num === c)) continue;
      const a = await acessoDe(env, c).catch(() => null); if (!a?.u || (await convidadoBloqueado(env, c))) continue;
      out.push({ num: c, nome: (env._conv || []).find((x) => chaveNumero(x.num) === c)?.nome || a.u, email: a.e ? mascararEmail(a.e) : "" });
    }
    return out;
  },
};
async function resumoCerebro(env) {
  const lista = await listaConvidados(env), usuarios = [];
  for (const u of lista) usuarios.push({ num: u.num, final: u.final, nome: u.nome, bloqueado: u.bloqueado, ultimo: u.ultimo, usuario: u.usuario, email: u.email, iaHoje: await usoHoje(env, { amigo: true, chave: u.num }), dif: await lerDif(env, u.num) });
  const pedidos = (await pedidosDoDono(env).catch(() => [])).length;
  let iaErro = null; try { const l = await env.DB.prepare("SELECT v FROM dados WHERE k = 'ia:erro'").first(); if (l?.v) { const e = JSON.parse(l.v); iaErro = { ts: e.ts, etapa: e.etapa, cod: e.cod }; } } catch {}
  let revisao = null; try { const l = await env.DB.prepare("SELECT v FROM dados WHERE k = 'cerebro:revisao'").first(); if (l?.v) revisao = JSON.parse(l.v); } catch {}
  let erros = []; try { erros = JSON.parse((await env.DB.prepare("SELECT v FROM dados WHERE k = 'log:erros'").first())?.v || "[]"); } catch {}
  const sp = await specsCerebro(env);
  return { usuarios, dono: { iaHoje: await usoHoje(env, { amigo: false }), dif: await lerDif(env, "dono") }, pedidos, iaErro, revisao, erros, versao: VERSAO, departamentos: Object.entries(DEPARTAMENTOS).map(([k, d]) => ({ k, n: d.n, pg: d.pg, spec: sp[k] || d.spec, padrao: !sp[k] })) };
}
async function usoHoje(env, quem) {
  const linha = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind(chaveUso(quem)).first();
  return Number(linha?.v || 0);
}
async function somarUso(env, quem) {
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO UPDATE SET v = CAST(CAST(v AS INTEGER) + 1 AS TEXT)")
    .bind(chaveUso(quem), Date.now()).run();
}

// ---------------- entrada no app pelo WhatsApp ----------------

export async function sha256(t) {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
export function tokenAleatorio() {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
// No banco fica só o "resumo" (hash) do convite e da sessão, nunca o original.
async function criarConvite(env, chave) {
  const t = tokenAleatorio(), agoraMs = Date.now();
  await env.DB.prepare("DELETE FROM dados WHERE ((k >= 'convite:' AND k < 'convite;') OR (k >= 'sessao:' AND k < 'sessao;')) AND u < ?").bind(agoraMs).run();
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?)").bind("convite:" + (await sha256(t)), chave, agoraMs + 15 * 60000).run();
  return t;
}
async function usarConvite(env, t, req, disp) {
  if (!/^[\w-]{20,100}$/.test(t)) return null;
  const k = "convite:" + (await sha256(t));
  const linha = await env.DB.prepare("SELECT v, u FROM dados WHERE k = ?").bind(k).first();
  if (!linha) return null;
  const r = await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(k).run();
  if (r.meta.changes !== 1 || Number(linha.u) < Date.now() || !quemPelaChave(env, linha.v)) return null;
  // O link chegou no WhatsApp da própria pessoa: o aparelho fica liberado (o primeiro vira o principal)
  const conta = linha.v === donoChave(env) ? "dono" : linha.v;
  await registrarAparelho(env, conta, disp, req);
  return criarSessao(env, conta, req, disp);
}
// Quem está usando o app: o dono (usuário e senha) ou alguém que entrou pelo link do WhatsApp.
async function quemNoApp(req, env) {
  const t = req.headers.get("X-Torvy-Sessao");
  if (t) {
    if (!/^[\w-]{20,100}$/.test(t)) return null;
    const ks = "sessao:" + (await sha256(t));
    const linha = await env.DB.prepare("SELECT v, u FROM dados WHERE k = ?").bind(ks).first();
    if (!linha || Number(linha.u) < Date.now()) return null;
    // A entrada fica presa ao aparelho (tipo e chave do aparelho), nunca à rede: trocar de Wi-Fi, 4G, cidade ou país não derruba ninguém.
    const [chaveS, paisS = "", apS = "", dispS = ""] = String(linha.v).split("|"), pais = paisDe(req), ap = aparelhoDe(req);
    // E também à chave do aparelho: a sessão copiada para outro aparelho não abre (falta a chave, que fica só no aparelho)
    const disp = await idAparelho(req.headers.get("X-Torvy-Aparelho"));
    if ((apS && ap && apS !== ap) || (dispS && disp !== dispS)) {
      await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(ks).run();
      await alertar(env, "sessao:" + chaveS, `Entrada encerrada por segurança: a sessão de ${chaveS === "dono" ? "você (dono)" : "convidado final " + chaveS.slice(-4)} foi usada ${dispS && disp !== dispS ? "sem a chave do aparelho em que começou (sessão copiada)" : "num tipo de aparelho diferente (" + (ap || "?") + ", começou em " + (apS || "?") + ")"}. Se não foi você, troque a senha.`);
      return { suspeito: true };
    }
    // Sessão de antes das travas de aparelho: na primeira vez que o app novo aparece, a sessão ganha a chave do aparelho
    // e o aparelho entra na lista (se a conta ainda não tem nenhum, vira o principal)
    if ((!paisS && !apS && (pais || ap)) || (!dispS && disp)) {
      await env.DB.prepare("UPDATE dados SET v = ? WHERE k = ?").bind([chaveS, paisS || pais, apS || ap, dispS || disp].join("|"), ks).run();
      if (!dispS && disp) { const q0 = chaveS === "dono" ? true : quemPelaChave(env, chaveS); if (q0) await registrarAparelho(env, q0 === true || !q0.amigo ? "dono" : chaveS, disp, req); }
    }
    linha.v = chaveS;
    if (linha.v === "dono") return { k: "estado", amigo: false, admin: true, chave: donoChave(env), disp: dispS || disp };
    const q = quemPelaChave(env, linha.v);
    if (q?.amigo && (await convidadoBloqueado(env, q.chave))) return null;
    return q ? { ...q, disp: dispS || disp } : q;
  }
  return null; // usuário e senha não andam mais em todo pedido: só no /login, que devolve uma sessão
}

// Devolve "ok" ou "erro <código>" (o código da Meta ajuda no "diagnóstico": 131047 = fora da janela de 24 h)





// ---------------- segurança ----------------

// Compara sem revelar pelo tempo de resposta onde está a diferença
export function iguais(a, b) {
  a = String(a || ""); b = String(b || "");
  if (!a || !b) return false;
  let dif = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) dif |= (a.charCodeAt(i % a.length) ^ b.charCodeAt(i % b.length)) | (i >= a.length || i >= b.length ? 1 : 0);
  return dif === 0;
}
function credenciaisOk(usuario, senha, env) {
  if (!env.SENHA_APP || !env.USUARIO) return false;
  const u = iguais(usuario.trim().toLowerCase(), String(env.USUARIO).trim().toLowerCase());
  const p = iguais(senha, env.SENHA_APP);
  return u && p;
}

// Versões antigas do app mandam usuário e senha em todo pedido; continuam funcionando
function _senhaAntiga(req, env) { // não usado: mantido só como referência do formato antigo
  let usuario = "", senha = "";
  try { usuario = decodeURIComponent(req.headers.get("X-Torvy-Usuario") || ""); senha = decodeURIComponent(req.headers.get("X-Torvy-Senha") || ""); } catch { return false; }
  return credenciaisOk(usuario, senha, env);
}

// ---------------- convidados: bloquear sem mexer no Cloudflare ----------------
export async function convidadoBloqueado(env, chave) {
  return !!(await env.DB.prepare("SELECT 1 AS x FROM dados WHERE k = ?").bind("bloq:" + chave).first());
}
async function bloquearConvidado(env, num, bloquear) {
  const chave = chaveNumero(num), dono = donoChave(env);
  if (!chave || chave.length < 10) return { erro: "Número inválido." };
  if (chave === dono) return { erro: "Você não pode bloquear o próprio número." };
  if (bloquear) {
    await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO NOTHING").bind("bloq:" + chave, Date.now()).run();
    await env.DB.prepare("DELETE FROM dados WHERE (k >= 'sessao:' AND k < 'sessao;') AND (v = ? OR v LIKE ?)").bind(chave, chave + "|%").run(); // sai de todos os aparelhos
  } else await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("bloq:" + chave).run();
  return { ok: true };
}
// Quem está online: última abertura do app (grava no máximo a cada 2 minutos por pessoa)
async function marcarVisto(env, conta) {
  const l = await env.DB.prepare("SELECT u FROM dados WHERE k = ?").bind("visto:" + conta).first();
  if (l && Date.now() - Number(l.u) < 120000) return;
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO UPDATE SET u = excluded.u").bind("visto:" + conta, Date.now()).run();
}
async function vistoDe(env, conta) { const l = await env.DB.prepare("SELECT u FROM dados WHERE k = ?").bind("visto:" + conta).first(); return l ? Number(l.u) : 0; }
async function listaConvidados(env, inteiro = false) {
  const dono = donoChave(env), out = [];
  for (const n of permitidosDe(env)) {
    const c = chaveNumero(n); if (c === dono) continue;
    const tem = await env.DB.prepare("SELECT u FROM dados WHERE k = ?").bind("estado:" + c).first();
    const a = await acessoDe(env, c), cv = await conviteEmailDe(env, c);
    const cad = (env._conv || []).find((x) => chaveNumero(x.num) === c);
    out.push({ num: c, final: c.slice(-4), nome: cad?.nome || "", papel: cad?.papel === "admin" ? "admin" : "usuario", soEmail: c.length === 12 && c.startsWith("1"), app: !!cad, bloqueado: await convidadoBloqueado(env, c), ultimo: tem ? Number(tem.u) : 0, visto: await vistoDe(env, c), aceito: !!a?.u, desde: cad?.ts || 0, usuario: a?.u || "", email: a?.e ? (inteiro ? a.e : mascararEmail(a.e)) : "", convite: cv ? { email: inteiro ? cv.email : mascararEmail(cv.email), ts: cv.ts } : null });
  }
  return out;
}

// ---------------- usuário e senha dos convidados ----------------
// A senha nunca é guardada: só um resumo PBKDF2-SHA256 com sal próprio, e esse resumo ainda fica criptografado com a CHAVE_MESTRA.
export const ITERACOES = 50000; // o plano grátis do Cloudflare limita o tempo de processamento por pedido
export const b64 = (u8) => btoa(String.fromCharCode(...u8)), deB64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
export async function resumoSenha(senha, sal, it) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(senha), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: it }, k, 256));
}
export const normUsuario = (u) => String(u || "").trim().toLowerCase();
export async function acessoDe(env, chave) {
  const l = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind("acesso:" + chave).first();
  return l ? JSON.parse(await abrir(env, "acesso|" + chave, l.v)) : null;
}
// E-mail de entrada -> usuário da conta (dono pelo EMAIL_DONO; convidado pelo índice loginmail:, com busca de reserva)
export async function usuarioDoEmail(env, email) {
  const e = String(email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return "";
  if (env.EMAIL_DONO && e === String(env.EMAIL_DONO).trim().toLowerCase() && env.USUARIO) return normUsuario(env.USUARIO);
  const c = await contaDoEmail(env, e);
  return c && !c.fora ? c.u : "";
}
// Acha a conta pelo e-mail: {chave, u (usuário), e (e-mail), pendente (convidado que ainda não criou a senha), fora (saiu da lista)}.
// Vale o e-mail confirmado e também o do convite: conta criada pelo dono em "Criar acesso" só tem o do convite.
export async function contaDoEmail(env, email) {
  const e = String(email || "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return null;
  if (env.EMAIL_DONO && e === String(env.EMAIL_DONO).trim().toLowerCase() && env.USUARIO) return { chave: "dono", u: normUsuario(env.USUARIO), e };
  const ki = "loginmail:" + (await sha256(e)).slice(0, 32);
  const l = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind(ki).first();
  if (l && quemPelaChave(env, l.v)?.amigo) { const a = await acessoDe(env, l.v).catch(() => null); if (a?.e === e && a.u) return { chave: l.v, u: a.u, e }; }
  const ler = async (tipo) => {
    const r = await env.DB.prepare("SELECT k, v, u FROM dados WHERE k >= ? AND k < ?").bind(tipo + ":", tipo + ";").all(), out = [];
    for (const x of r.results || []) { const c = x.k.slice(tipo.length + 1); if (c === "dono") continue; try { out.push([c, await abrir(env, tipo + "|" + c, x.v), Number(x.u)]); } catch {} }
    return out;
  };
  const acessos = new Map((await ler("acesso")).map(([c, v]) => { try { return [c, JSON.parse(v)]; } catch { return [c, null]; } }));
  let fora = null;
  for (const [c, a] of acessos) {
    if (a?.e !== e || !a.u) continue;
    if (!quemPelaChave(env, c)?.amigo) { fora = { chave: c, u: a.u, e, fora: true }; continue; }
    await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind(ki, c, Date.now()).run();
    return { chave: c, u: a.u, e };
  }
  const cv = (await ler("convmail")).filter(([c, v]) => v === e && quemPelaChave(env, c)?.amigo && !acessos.get(c)?.e)
    .sort((x, y) => (acessos.get(y[0])?.u ? 1 : 0) - (acessos.get(x[0])?.u ? 1 : 0) || y[2] - x[2])[0];
  if (cv) { const u = acessos.get(cv[0])?.u || ""; return { chave: cv[0], u, e, pendente: !u }; }
  return fora;
}
// Tira a trava de 3 senhas erradas do usuário e dos e-mails da conta (a trava pode ter nascido antes de a conta existir)
export async function destravarTudo(env, ...nomes) {
  for (const n of new Set(nomes.map(normUsuario).filter(Boolean))) await destravarConta(env, await chaveUsuario(n));
}
// Usuário interno criado a partir do e-mail (a pessoa não precisa escolher um)
async function usuarioLivre(env, email, chave) {
  const base = (String(email).split("@")[0].toLowerCase().normalize("NFD").replace(/[^a-z0-9._-]/g, "") || "conta").slice(0, 24).padEnd(3, "0");
  for (let i = 0; i < 50; i++) {
    const u = i ? base + i : base;
    if (u === normUsuario(env.USUARIO)) continue;
    const o = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind("login:" + u).first();
    if (!o || o.v === chave) return u;
  }
  return base + Date.now().toString(36).slice(-5);
}
// Resumo novo de uma senha: { s (sal), h (resumo), it }
export async function novoResumoSenha(senha) {
  const sal = crypto.getRandomValues(new Uint8Array(16));
  return { s: b64(sal), h: b64(await resumoSenha(senha, sal, ITERACOES)), it: ITERACOES };
}
export const conferirResumo = async (a, senha) => iguais(b64(await resumoSenha(senha, deB64(a.s), a.it || ITERACOES)), a.h);
// pronto: resumo da senha já calculado (conta criada pela própria pessoa, que espera o dono); nunca vem do pedido do app
export async function definirAcesso(env, chave, corpo, pronto = null) {
  const dono = donoChave(env);
  if (!chave || chave === dono || !quemPelaChave(env, chave)) return { erro: "Esse número não está na lista de convidados." };
  const atual = await acessoDe(env, chave);
  if (corpo.remover) {
    await env.DB.prepare("DELETE FROM dados WHERE k IN (?, ?)").bind("acesso:" + chave, "login:" + (atual?.u || "")).run();
    return { ok: true };
  }
  const email0 = corpo.email ? String(corpo.email).toLowerCase() : atual?.e || "";
  const usuario = normUsuario(corpo.usuario || atual?.u || (email0 ? await usuarioLivre(env, email0, chave) : "")), senha = String(corpo.senha || "");
  if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return { erro: "Usuário com 3 a 30 letras, números, ponto, hífen ou sublinhado, sem espaço." };
  if (usuario === normUsuario(env.USUARIO)) return { erro: "Esse usuário já está em uso." };
  if (!pronto && (senha.length < 8 || senha.length > 128)) return { erro: "A senha precisa ter pelo menos 8 caracteres." };
  const outro = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind("login:" + usuario).first();
  if (outro && outro.v !== chave) return { erro: "Esse usuário já está em uso." };
  const res = pronto || (await novoResumoSenha(senha));
  const email = corpo.email ? String(corpo.email).toLowerCase() : atual?.e || ""; // e-mail confirmado pelo link do convite
  const v = await fechar(env, "acesso|" + chave, JSON.stringify({ u: usuario, s: res.s, h: res.h, it: res.it, ts: Date.now(), ...(email ? { e: email } : {}) }));
  if (atual?.u && atual.u !== usuario) await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("login:" + atual.u).run();
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind("acesso:" + chave, v, Date.now()).run();
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind("login:" + usuario, chave, Date.now()).run();
  if (email) await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind("loginmail:" + (await sha256(email)).slice(0, 32), chave, Date.now()).run();
  return { ok: true, usuario, email };
}
// Devolve a chave do convidado, "bloqueado", ou null se usuário ou senha não conferem
async function loginConvidado(env, usuario, senha) {
  const u = normUsuario(usuario); if (!/^[a-z0-9._-]{3,30}$/.test(u) || !senha) return null;
  const l = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind("login:" + u).first();
  if (!l) { await resumoSenha(senha, new Uint8Array(16), ITERACOES); return null; } // mesmo tempo com ou sem usuário
  const a = await acessoDe(env, l.v);
  if (!a || a.u !== u) return null;
  const h = await resumoSenha(senha, deB64(a.s), a.it || ITERACOES);
  if (!iguais(b64(h), a.h)) return null;
  if (!quemPelaChave(env, l.v)) return null; // saiu da lista NUMEROS_PERMITIDOS
  if (await convidadoBloqueado(env, l.v)) return "bloqueado";
  return l.v;
}

// ---------------- e-mail: convite com confirmação e senha nova (Resend) ----------------
// No banco: mailtok:<resumo do link> = "chave|tipo" (convite vale 48 h, senha nova 1 h, uso único);
// convmail:<chave> = e-mail do convite, criptografado. O e-mail só vira login depois que a pessoa abre o link.
export const EMAIL_OK = /^[^\s@<>"]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}$/i;
export function mascararEmail(e) {
  const [n, d] = String(e || "").split("@"); if (!d) return "";
  return (n.length <= 2 ? n[0] + "*" : n.slice(0, 2) + "*".repeat(Math.min(6, n.length - 2))) + "@" + d;
}
// Histórico de convites (só o dono vê): enviado, aceito, autorizado, falhou. 180 dias.
export async function registrarConvite(env, tipo, d) {
  try {
    const t = Date.now();
    await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?)").bind("hconv:" + t + ":" + tokenAleatorio().slice(0, 6), await fechar(env, "hconv", JSON.stringify({ tipo, email: String(d.email || "").slice(0, 254), nome: String(d.nome || "").slice(0, 40), papel: d.papel || "" })), t).run();
    await env.DB.prepare("DELETE FROM dados WHERE (k >= 'hconv:' AND k < 'hconv;') AND u < ?").bind(t - 180 * 86400000).run();
  } catch (e) { console.log("erro no histórico de convites", e.message); }
}
async function historicoConvites(env, n = 60) {
  const r = await env.DB.prepare("SELECT v, u FROM dados WHERE (k >= 'hconv:' AND k < 'hconv;') ORDER BY k DESC LIMIT ?").bind(n).all();
  const out = [];
  for (const l of r.results || []) { try { out.push({ ts: Number(l.u), ...JSON.parse(await abrir(env, "hconv", l.v)) }); } catch {} }
  return out;
}
export async function conviteEmailDe(env, chave) {
  const l = await env.DB.prepare("SELECT v, u FROM dados WHERE k = ?").bind("convmail:" + chave).first();
  return l ? { email: await abrir(env, "convmail|" + chave, l.v), ts: Number(l.u) } : null;
}
const LINK_VENCEU = "Esse link venceu ou já foi usado. Toque em Voltar, escreva o seu e-mail e toque em \"Esqueci a senha\" para receber outro.";
// Pedir de novo não mata o link anterior (os e-mails podem chegar fora de ordem): todos valem até vencer ou até um ser usado.
// limpar: o e-mail do convite mudou, então os links mandados para o endereço antigo param de valer.
async function criarTokenEmail(env, chave, tipo, limpar = false) {
  const t = tokenAleatorio(), agoraMs = Date.now();
  await env.DB.prepare("DELETE FROM dados WHERE (k >= 'mailtok:' AND k < 'mailtok;') AND (u < ? OR v = ?)").bind(agoraMs, limpar ? chave + "|" + tipo : "").run();
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?)").bind("mailtok:" + (await sha256(t)), chave + "|" + tipo, agoraMs + (tipo === "senha" ? 3600000 : tipo === "zap" ? 15 * 60000 : 48 * 3600000)).run();
  return t;
}
async function lerTokenEmail(env, t) {
  if (!/^[\w-]{20,100}$/.test(t)) return null;
  const k = "mailtok:" + (await sha256(t));
  const l = await env.DB.prepare("SELECT v, u FROM dados WHERE k = ?").bind(k).first();
  if (!l || Number(l.u) < Date.now()) return null;
  const [chave, tipo] = String(l.v).split("|");
  // dono: só senha nova (pelo EMAIL_DONO ou pelo WhatsApp dele); "zap" = link de senha nova mandado no WhatsApp da pessoa
  if (chave === "dono") return tipo !== "convite" && env.USUARIO && (tipo === "zap" || env.EMAIL_DONO) ? { k, chave, tipo, email: tipo === "zap" ? "" : await emailDaConta(env, "dono"), acesso: { u: normUsuario(env.USUARIO) } } : null;
  if (!quemPelaChave(env, chave)?.amigo) return null;
  const acesso = await acessoDe(env, chave);
  const email = tipo === "convite" ? (await conviteEmailDe(env, chave))?.email : tipo === "zap" ? "" : acesso?.e || (await conviteEmailDe(env, chave))?.email;
  if ((!email && tipo !== "zap") || (tipo !== "convite" && !acesso)) return null;
  return { k, chave, tipo, email, acesso };
}
const linkApp = (env, tipo, t, base) => `${(env.APP_URL || APP_PADRAO).replace(/#.*$/, "")}#${tipo === "convite" ? "criar" : "senha"}=${t}&s=${encodeURIComponent(base)}`;
// Modelo único dos e-mails do Torvy: faixa escura com a marca, título, texto, botão, link reserva e rodapé da empresa
export function emailHtml(titulo, texto, botao, link, rodape = "") {
  const e = (x) => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>${e(titulo)}</title></head>
<body style="margin:0;padding:0;background:#f2f2f2;font-family:Arial,Helvetica,sans-serif;color:#111111">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${e(texto).slice(0, 110)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f2f2;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:18px;overflow:hidden;border:1px solid #e6e6e6">
<tr><td style="background:#111111;padding:22px 28px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="padding-right:10px"><img src="https://torvy.com.br/icon-192.png" width="36" height="36" alt="" style="display:block;border:0;border-radius:8px"></td>
<td style="font-size:22px;font-weight:700;letter-spacing:-.02em;color:#ffffff">torvy<span style="font-size:13px;color:#bbbbbb">.AI</span></td></tr></table></td></tr>
<tr><td style="padding:30px 28px 8px">
<h1 style="font-size:21px;line-height:1.3;margin:0 0 10px;color:#111111">${e(titulo)}</h1>
<p style="font-size:15px;line-height:1.6;margin:0 0 26px;color:#333333;white-space:pre-line">${e(texto)}</p>
<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#111111;border-radius:12px"><a href="${e(link)}" style="display:inline-block;padding:15px 26px;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px">${e(botao)}</a></td></tr></table>
<p style="font-size:12.5px;line-height:1.6;color:#666666;margin:22px 0 0">Se o botão não abrir, copie este endereço no navegador:<br><a href="${e(link)}" style="color:#111111;word-break:break-all">${e(link)}</a></p>
<p style="font-size:12.5px;line-height:1.6;color:#666666;margin:16px 0 0">${e(rodape)}</p>
</td></tr>
<tr><td style="padding:22px 28px 26px"><hr style="border:0;border-top:1px solid #eeeeee;margin:0 0 16px">
<p style="font-size:12px;line-height:1.6;color:#888888;margin:0"><b style="color:#111111">Torvy</b> · Para quem não tem tempo para perder tempo.<br>Responsável: Iarley Assis · <a href="mailto:torvy.app@outlook.com" style="color:#888888">torvy.app@outlook.com</a> · <a href="https://torvy.com.br" style="color:#888888">torvy.com.br</a> · Instagram @torvy.ai<br>Mensagem automática do Torvy. O Torvy nunca pede sua senha por e-mail. Seus dados seguem a LGPD (Lei 13.709/2018).</p>
</td></tr></table></td></tr></table></body></html>`;
}
export async function enviarEmail(env, para, assunto, html, texto) {
  // a mesma chave nas duas tentativas: se a primeira saiu e só a resposta se perdeu, o Resend não manda repetido
  const unico = tokenAleatorio(), corpo = JSON.stringify({ from: env.EMAIL_DE || "Torvy <convite@torvy.com.br>", to: [para], subject: assunto, html, text: texto });
  const mandar = () => buscar("https://api.resend.com/emails", { method: "POST", headers: { "Authorization": "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json", "Idempotency-Key": unico }, body: corpo, signal: AbortSignal.timeout(10000) });
  try {
    let r = null; try { r = await mandar(); } catch (e) { console.log("Resend não respondeu, tentando de novo", e.message); }
    if (!r || r.status === 429 || r.status >= 500) { await new Promise((x) => setTimeout(x, 1100)); r = await mandar(); }
    const resp = (await r.text().catch(() => "")).slice(0, 300), erro = r.ok ? "" : resp; if (erro) console.log("erro ao enviar e-mail", r.status, erro);
    const motivo = r.ok ? "" : "Resend " + r.status + ": " + (erro.match(/"message"\s*:\s*"([^"]+)"/)?.[1] || erro).slice(0, 200);
    await logEmail(env, para, assunto, r.ok, motivo, r.ok ? resp.match(/"id"\s*:\s*"([^"]+)"/)?.[1] : "");
    await marcarEmail(env, r.ok ? "" : [401, 403, 429].includes(r.status) || r.status >= 500 ? motivo : null);
    if (env.EMAIL_DONO && String(para).trim().toLowerCase() === String(env.EMAIL_DONO).trim().toLowerCase()) await guardarCorreio(env, assunto, texto, r.ok);
    return r.ok;
  } catch (e) { console.log("erro ao enviar e-mail", e.message); await logEmail(env, para, assunto, false, "Sem conexão com o Resend: " + e.message); await marcarEmail(env, "Sem conexão com o Resend"); return false; }
}
// Guarda se o serviço de e-mail está recusando tudo (domínio, chave, limite do dia) e avisa o dono. "" = voltou a funcionar; null = erro só daquele endereço.
async function marcarEmail(env, motivo) {
  try {
    if (!env.DB || motivo === null) return;
    if (!motivo) { await env.DB.prepare("DELETE FROM dados WHERE k = 'mailst'").run(); return; }
    await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES ('mailst', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind(motivo.slice(0, 260), Date.now()).run();
    await alertar(env, "email-parado", "Os e-mails do Torvy não estão saindo: " + motivo + ". Convites, códigos e senha nova ficam parados até resolver. Veja em Cérebro > E-mails do app.");
  } catch (e) { console.log("erro ao marcar e-mail", e.message); }
}
async function emailParado(env) {
  const l = await env.DB.prepare("SELECT v, u FROM dados WHERE k = 'mailst'").first().catch(() => null);
  return l && Date.now() - Number(l.u) < 30 * 60000 ? l.v : "";
}
// O Resend aceitar não quer dizer que chegou: pergunta o que aconteceu com cada e-mail recente (chegou, voltou, bloqueado).
// Devolve true se a chave do Resend só permite enviar (aí não dá para consultar).
const EV_FIM = ["delivered", "bounced", "complained", "suppressed", "failed", "canceled", "opened", "clicked"];
async function conferirEntregas(env) {
  if (!env.RESEND_API_KEY) return false;
  const r = await env.DB.prepare("SELECT k, v, u FROM dados WHERE (k >= 'mlog:' AND k < 'mlog;') AND u > ? ORDER BY k DESC LIMIT 40").bind(Date.now() - 7 * 86400000).all();
  let n = 0;
  for (const l of r.results || []) {
    let x; try { x = JSON.parse(await abrir(env, "mlog", l.v)); } catch { continue; }
    if (!x.id || EV_FIM.includes(x.ev)) continue;
    if (++n > 8) break;
    let q; try { q = await buscar("https://api.resend.com/emails/" + encodeURIComponent(x.id), { headers: { "Authorization": "Bearer " + env.RESEND_API_KEY }, signal: AbortSignal.timeout(6000) }); } catch { return false; }
    if (q.status === 401 || q.status === 403) return true;
    if (!q.ok) { if (q.status === 429) return false; continue; }
    const ev = String((await q.json().catch(() => null))?.last_event || "").slice(0, 30);
    if (ev && ev !== x.ev) await env.DB.prepare("UPDATE dados SET v = ? WHERE k = ?").bind(await fechar(env, "mlog", JSON.stringify({ ...x, ev })), l.k).run();
  }
  return false;
}
// Registro de cada e-mail que o app manda (Cérebro > E-mails do app): para quem, assunto, se saiu e o motivo do erro. 60 dias.
async function logEmail(env, para, assunto, ok, erro, id) {
  try {
    if (!env.DB) return; const t = Date.now();
    await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?)").bind("mlog:" + t + ":" + tokenAleatorio().slice(0, 6), await fechar(env, "mlog", JSON.stringify({ p: String(para).slice(0, 254), a: String(assunto || "").replace(/\d{6}/g, "••••••").slice(0, 120), ok: !!ok, e: erro || "", ...(id ? { id } : {}) })), t).run();
    await env.DB.prepare("DELETE FROM dados WHERE (k >= 'mlog:' AND k < 'mlog;') AND u < ?").bind(t - 60 * 86400000).run();
  } catch (e) { console.log("erro no registro de e-mail", e.message); }
}
async function emailsRecentes(env, inteiro, n = 40) {
  const r = await env.DB.prepare("SELECT v, u FROM dados WHERE (k >= 'mlog:' AND k < 'mlog;') ORDER BY k DESC LIMIT ?").bind(n).all();
  const out = [];
  for (const l of r.results || []) { try { const x = JSON.parse(await abrir(env, "mlog", l.v)); out.push({ ts: Number(l.u), para: inteiro || x.p.includes("*") ? x.p : mascararEmail(x.p), assunto: x.a, ok: x.ok, erro: x.e, ev: x.ev || "" }); } catch {} }
  return out;
}
async function convidarPorEmail(env, chave, email, base) {
  email = email.trim().toLowerCase();
  const dono = donoChave(env);
  if (!chave || chave === dono || !quemPelaChave(env, chave)?.amigo) return { erro: "Esse número não está na lista de convidados." };
  if (await convidadoBloqueado(env, chave)) return { erro: "Esse convidado está bloqueado. Libere antes de convidar." };
  if (!EMAIL_OK.test(email) || email.length > 254) return { erro: "E-mail inválido." };
  const ant = await conviteEmailDe(env, chave).catch(() => null);
  if (ant && ant.email === email && Date.now() - ant.ts < 60000) return { erro: "Espere um minuto para mandar de novo.", st: 429 };
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind("convmail:" + chave, await fechar(env, "convmail|" + chave, email), Date.now()).run();
  const t = await criarTokenEmail(env, chave, "convite", !!ant && ant.email !== email), link = linkApp(env, "convite", t, base);
  const ok = await enviarEmail(env, email, "Seu convite para o Torvy",
    emailHtml("Você foi convidado para o Torvy", "Treino, rotina, dieta, agenda e projetos num lugar só. Toque no botão para confirmar este e-mail e criar o seu usuário e a sua senha.", "Criar meu acesso", link, "O link vale 48 horas e funciona uma vez. Se você não esperava este convite, ignore este e-mail: nada é criado sem você abrir o link."),
    `Você foi convidado para o Torvy. Abra o link para confirmar este e-mail e criar o seu usuário e a sua senha (vale 48 horas, uma vez só):\n${link}\n\nSe você não esperava este convite, ignore este e-mail.`);
  const cad = (env._conv || []).find((x) => chaveNumero(x.num) === chave);
  await registrarConvite(env, ok ? (ant ? "reenviado" : "enviado") : "falhou", { email, nome: cad?.nome, papel: cad?.papel });
  if (!ok) { // não saiu: libera tentar de novo na hora, sem esperar 1 minuto
    await env.DB.prepare("UPDATE dados SET u = ? WHERE k = ?").bind(Date.now() - 61000, "convmail:" + chave).run();
    const motivo = await emailParado(env);
    return { erro: "O e-mail não saiu" + (motivo ? " (" + motivo + ")" : "") + ". Na lista, toque em Copiar link do convite e mande você mesmo para a pessoa.", st: 502 };
  }
  return { ok: true, email };
}
// "Esqueci a senha" e trava de 3 erros. Quem tem conta recebe o link de senha nova; quem foi convidado e ainda não criou a conta
// recebe o convite de novo. Quando nada pode ser enviado, a pessoa vê a resposta de sempre (não revela quem tem conta)
// e o motivo aparece para o dono em Cérebro > E-mails do app.
async function recuperarAcesso(env, ident, base) {
  ident = normUsuario(ident).slice(0, 254); if (!ident) return;
  let c = null;
  if (ident.includes("@")) c = await contaDoEmail(env, ident);
  else if (env.USUARIO && ident === normUsuario(env.USUARIO)) c = { chave: "dono", u: ident, e: String(env.EMAIL_DONO || "").trim() };
  else if (/^[a-z0-9._-]{3,30}$/.test(ident)) {
    const l = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind("login:" + ident).first(), a = l && (await acessoDe(env, l.v).catch(() => null));
    if (a?.u === ident) c = { chave: l.v, u: a.u, e: a.e || (await conviteEmailDe(env, l.v).catch(() => null))?.email || "", fora: !quemPelaChave(env, l.v)?.amigo };
  }
  const nada = (motivo) => semEnvio(env, ident, c?.e, motivo);
  if (!c) return nada(ident.includes("@") ? "Nenhuma conta nem convite com esse e-mail. Confira se está escrito igual ao do convite." : "A pessoa digitou só um nome. Precisa ser o e-mail completo.");
  if (!c.e) return nada("Essa conta não tem e-mail guardado.");
  if (c.fora) return nada("A conta existe, mas está fora da lista de convidados. Libere em Convidar usuário.");
  if (c.chave !== "dono" && (await convidadoBloqueado(env, c.chave))) return nada("Convidado bloqueado.");
  // no máximo um a cada minuto e 6 por hora por pessoa; só conta o que saiu
  const ke = "esq:" + c.chave, kn = "esqn:" + c.chave, agora = Date.now();
  const ult = await env.DB.prepare("SELECT u FROM dados WHERE k = ?").bind(ke).first();
  if (ult && agora - Number(ult.u) < 60000) return;
  if ((await contar(env, kn, 3600000)) > 6) return nada("Muitos pedidos na última hora. Os links já enviados continuam valendo.");
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO UPDATE SET u = excluded.u").bind(ke, agora).run();
  const ok = c.pendente ? !!(await convidarPorEmail(env, c.chave, c.e, base)).ok : await mandarSenhaNova(env, c.chave, c.e, base);
  if (!ok) await env.DB.prepare("DELETE FROM dados WHERE k IN (?, ?)").bind(ke, kn).run();
}
// Anota para o dono um pedido que não gerou e-mail (até 30 por hora; o que foi digitado fica mascarado se não é de ninguém)
async function semEnvio(env, ident, email, motivo) {
  if ((await contar(env, "semenvio", 3600000)) > 30) return;
  await logEmail(env, email || (ident.includes("@") ? mascararEmail(ident) : ident.slice(0, 2) + "***"), "Esqueci a senha: nenhum e-mail enviado", false, motivo);
}
async function mandarSenhaNova(env, conta, email, base) {
  const t = await criarTokenEmail(env, conta, "senha"), link = linkApp(env, "senha", t, base);
  return enviarEmail(env, email, "Sua senha nova do Torvy",
    emailHtml("Criar uma senha nova", `Recebemos um pedido de senha nova para a sua conta (${email}), ou a entrada foi travada depois de 3 senhas erradas. Se foi você, toque no botão.`, "Criar senha nova", link, "O link vale 1 hora e funciona uma vez. Se não foi você, ignore este e-mail: ninguém entra sem a senha nova."),
    `Recebemos um pedido de senha nova para a sua conta do Torvy (${email}), ou a entrada foi travada depois de 3 senhas erradas. Se foi você, abra o link (vale 1 hora, uma vez só):\n${link}\n\nSe não foi você, ignore este e-mail.`);
}

const JANELA = 15 * 60 * 1000;
// O endereço IP nunca é guardado: só um resumo dele (LGPD)
async function ipDe(req) { return "ip:" + (await sha256("torvy-ip|" + (req.headers.get("CF-Connecting-IP") || "local"))).slice(0, 24); }
export const paisDe = (req) => String(req.headers.get("CF-IPCountry") || "").slice(0, 2).toUpperCase().replace("XX", "");
// Tipo de aparelho em grupos largos, para não derrubar ninguém por atualização do navegador
export function aparelhoDe(req) {
  const ua = req.headers.get("User-Agent") || "";
  return /iPhone|iPad|iPod|Macintosh|Mac OS X/.test(ua) ? "apple" : /Android|Linux|CrOS/.test(ua) ? "android" : /Windows/.test(ua) ? "windows" : ua ? "outro" : "";
}
const MAX_IP = 20;
async function bloqueado(env, alvo, max = MAX_IP) {
  const linha = await env.DB.prepare("SELECT v, u FROM dados WHERE k = ?").bind("falha:" + alvo).first();
  return !!linha && Number(linha.v) >= max && Date.now() - Number(linha.u) < JANELA;
}
// Erros de entrada para o dono: Cérebro > Erros de entrada, e um aviso no 2º erro seguido (e outro quando trava).
// Nunca guarda a senha nem o que foi digitado: quem não corresponde a uma conta aparece mascarado (a pessoa pode ter
// escrito a senha no campo errado). Uma linha por pessoa, 30 dias; tentativas de desconhecidos dividem um aviso só por hora.
async function quemErrou(env, ident, usuario) {
  const nomeDe = (chave) => (chave === "dono" ? "você (dono)" : (env._conv || []).find((c) => chaveNumero(c.num) === chave)?.nome || "convidado final " + chave.slice(-4));
  if (ident.includes("@")) {
    const c = await contaDoEmail(env, ident);
    if (c) return { id: c.chave, conta: true, quem: nomeDe(c.chave), obs: c.fora ? "Está fora da lista: libere a entrada em Convidar usuário." : c.pendente ? "Ainda não aceitou o convite: reenvie ou copie o link em Convidar usuário." : "Errou a senha." };
    return { id: "x" + (await sha256(ident.toLowerCase())).slice(0, 20), quem: mascararEmail(ident) || "e-mail incompleto", obs: "Esse e-mail não tem conta no Torvy." };
  }
  const u = normUsuario(usuario);
  if (env.USUARIO && u === normUsuario(env.USUARIO)) return { id: "dono", conta: true, quem: nomeDe("dono"), obs: "Errou a senha." };
  const l = u && (await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind("login:" + u).first());
  if (l) return { id: l.v, conta: true, quem: nomeDe(l.v), obs: quemPelaChave(env, l.v) ? "Errou a senha." : "Está fora da lista: libere a entrada em Convidar usuário." };
  const simples = (t) => String(t || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""), p = simples(ident).split(/\s+/)[0];
  const par = p.length >= 3 && (env._conv || []).find((c) => simples(c.nome).split(/\s+/)[0] === p);
  if (par) return { id: "n" + chaveNumero(par.num), conta: true, quem: par.nome, obs: "Escreveu só o nome, e não o e-mail completo: peça para usar o e-mail." };
  return { id: "x" + (await sha256(simples(ident))).slice(0, 20), quem: ident.slice(0, 2) + "***", obs: "Esse nome não é de nenhuma conta." };
}
async function anotarErroEntrada(env, req, ident, usuario, n) {
  try {
    if (!ident) return;
    const q = await quemErrou(env, ident, usuario), k = "tent:" + q.id, agoraMs = Date.now();
    if (!q.conta && (await contar(env, "tentx", 3600000)) > 20) return; // robô testando nomes não enche a lista
    const l = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind(k).first();
    let a = {}; if (l) try { a = JSON.parse(await abrir(env, "tent", l.v)); } catch {}
    const v = { quem: q.quem, obs: q.obs, conta: !!q.conta, n: a.ok ? 1 : (a.n || 0) + 1, travou: n === 0 || n >= MAX_ERROS, onde: nomeAparelho(req) };
    await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind(k, await fechar(env, "tent", JSON.stringify(v)), agoraMs).run();
    await env.DB.prepare("DELETE FROM dados WHERE (k >= 'tent:' AND k < 'tent;') AND u < ?").bind(agoraMs - 30 * 86400000).run();
    if (n >= MAX_ERROS) await alertar(env, "trava:" + (q.conta ? q.id : "desconhecido"), `Entrada travada: ${q.quem} errou ${MAX_ERROS} vezes seguidas. ${q.obs} Você pode criar outra senha para a pessoa em Cérebro > Convidar usuário, e isso já destrava.`);
    else if (n === MAX_ERROS - 1) await alertar(env, "errou:" + (q.conta ? q.id : "desconhecido"), `${q.conta ? q.quem : "Alguém (" + q.quem + ")"} errou a entrada ${n} vezes seguidas. ${q.obs} Falta 1 erro para travar. Veja em Cérebro > Erros de entrada.`);
  } catch (e) { console.log("erro ao anotar entrada", e.message); }
}
export async function anotarAcertoEntrada(env, chave) {
  try {
    for (const k of ["tent:" + chave, "tent:n" + chave]) {
      const l = await env.DB.prepare("SELECT v, u FROM dados WHERE k = ?").bind(k).first(); if (!l) continue;
      const a = JSON.parse(await abrir(env, "tent", l.v)); if (a.ok) continue;
      await env.DB.prepare("UPDATE dados SET v = ? WHERE k = ?").bind(await fechar(env, "tent", JSON.stringify({ ...a, travou: false, ok: Date.now() })), k).run();
    }
  } catch {}
}
async function errosDeEntrada(env) {
  const r = await env.DB.prepare("SELECT v, u FROM dados WHERE (k >= 'tent:' AND k < 'tent;') AND u > ? ORDER BY u DESC LIMIT 20").bind(Date.now() - 30 * 86400000).all(), out = [];
  for (const l of r.results || []) { try { out.push({ ...JSON.parse(await abrir(env, "tent", l.v)), ts: Number(l.u) }); } catch {} }
  return out;
}

async function errouSenha(env, alvo) {
  const agoraMs = Date.now();
  const r = await env.DB.prepare(`INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO UPDATE SET
      v = CASE WHEN u < ? THEN '1' ELSE CAST(CAST(v AS INTEGER) + 1 AS TEXT) END,
      u = CASE WHEN u < ? THEN excluded.u ELSE u END RETURNING v`).bind("falha:" + alvo, agoraMs, agoraMs - JANELA, agoraMs - JANELA).first().catch(() => null);
  const n = Number(r?.v || 0);
  if (n === MAX_IP && alvo.startsWith("ip:")) await alertar(env, alvo, `Um mesmo endereço errou senha ou link ${MAX_IP} vezes em 15 minutos. Bloqueei novas entradas desse endereço por 15 minutos (quem já está conectado continua usando).`);
  return n;
}
// Ritmo: conta pedidos por minuto; acima do limite recusa e avisa o dono uma vez
async function ritmoOk(env, alvo, max) { return (await ritmo(env, alvo, max)) <= max; }
async function ritmo(env, alvo, max) {
  const min = Math.floor(Date.now() / 60000), k = "ritmo:" + alvo;
  const r = await env.DB.prepare(`INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO UPDATE SET
      v = CASE WHEN u <> ? THEN '1' ELSE CAST(CAST(v AS INTEGER) + 1 AS TEXT) END, u = excluded.u RETURNING v`).bind(k, min, min).first().catch(() => null);
  const n = Number(r?.v || 0);
  if (n === max + 1) await alertar(env, "ritmo:" + alvo, `Volume fora do normal: mais de ${max} pedidos por minuto em ${alvo.replace(/estado:\d+(\d{4})$/, "convidado final $1").replace(/:estado$/, " (dono)")}. Segurei os pedidos por 1 minuto.`);
  return n;
}
// Alerta de segurança: guarda (criptografado) para o dono ver em Ajustes e avisa por notificação e e-mail. No máximo 1 por assunto por hora.
// Aviso comum para o dono (não é alerta de segurança): notificação nos aparelhos dele e um e-mail
export async function avisarDono(env, titulo, texto) {
  try {
    const link = (env.APP_URL || APP_PADRAO).replace(/#.*$/, "") + "#cer";
    for (const sub of await assinaturas(env, "estado").catch(() => [])) await enviarPush(env, sub, { titulo, texto, tag: "conta-nova" }, contatoVapid(env)).catch(() => {});
    if (env.EMAIL_DONO && env.RESEND_API_KEY) await enviarEmail(env, String(env.EMAIL_DONO).trim(), titulo, emailHtml(titulo, texto, "Abrir o Cérebro", link, "Quem não for liberado em 30 dias sai da lista sozinho, com os dados apagados."), texto);
  } catch (e) { console.error("erro ao avisar o dono", e); }
}
export async function alertar(env, assunto, texto) {
  try {
    const agoraMs = Date.now(), ka = "alertou:" + (await sha256(assunto)).slice(0, 24);
    const ja = await env.DB.prepare("SELECT u FROM dados WHERE k = ?").bind(ka).first();
    if (ja && agoraMs - Number(ja.u) < 3600000) return;
    await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO UPDATE SET u = excluded.u").bind(ka, agoraMs).run();
    await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?)").bind("alerta:" + agoraMs + ":" + tokenAleatorio().slice(0, 6), await fechar(env, "alerta", texto), agoraMs).run();
    await env.DB.prepare("DELETE FROM dados WHERE (k >= 'alerta:' AND k < 'alerta;') AND u < ?").bind(agoraMs - 90 * 86400000).run();
    console.log("ALERTA DE SEGURANÇA:", texto);
    // aviso ao dono: notificação nos aparelhos dele e e-mail (EMAIL_DONO). Sem WhatsApp.
    const subs = await assinaturas(env, "estado").catch(() => []);
    for (const sub of subs) await enviarPush(env, sub, { titulo: "Torvy: alerta de segurança", texto, tag: "alerta" }, contatoVapid(env)).catch(() => {});
    if (env.EMAIL_DONO && env.RESEND_API_KEY) await enviarEmail(env, String(env.EMAIL_DONO).trim(), "Alerta de segurança do Torvy", emailHtml("Alerta de segurança", texto, "Abrir o Torvy", (env.APP_URL || APP_PADRAO).replace(/#.*$/, "")), texto).catch(() => {});
  } catch (e) { console.error("erro ao alertar", e); }
}
// Cópia de cada e-mail que o app manda para o administrador (caixa de entrada no app). 90 dias.
async function guardarCorreio(env, assunto, texto, ok) {
  try {
    const t = Date.now();
    await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?)").bind("correio:" + t + ":" + tokenAleatorio().slice(0, 6), await fechar(env, "correio", JSON.stringify({ a: String(assunto || "").slice(0, 160), x: String(texto || "").slice(0, 1500), ok: !!ok })), t).run();
    await env.DB.prepare("DELETE FROM dados WHERE (k >= 'correio:' AND k < 'correio;') AND u < ?").bind(t - 90 * 86400000).run();
  } catch (e) { console.log("erro ao guardar correio", e.message); }
}
async function correioRecente(env, n = 40) {
  const r = await env.DB.prepare("SELECT v, u FROM dados WHERE (k >= 'correio:' AND k < 'correio;') ORDER BY k DESC LIMIT ?").bind(n).all();
  const out = [];
  for (const l of r.results || []) { try { out.push({ ts: Number(l.u), ...JSON.parse(await abrir(env, "correio", l.v)) }); } catch {} }
  return out;
}
async function alertasRecentes(env, n = 20) {
  const r = await env.DB.prepare("SELECT v, u FROM dados WHERE (k >= 'alerta:' AND k < 'alerta;') ORDER BY k DESC LIMIT ?").bind(n).all();
  const out = [];
  for (const l of r.results || []) out.push({ ts: Number(l.u), texto: await abrir(env, "alerta", l.v).catch(() => "(não deu para abrir)") });
  return out;
}
// Entrada do dono em país ou aparelho novo: avisa (invisível para quem já usa sempre do mesmo jeito)
async function avisoEntrada(env, req) {
  const par = (paisDe(req) || "?") + "/" + (aparelhoDe(req) || "?"); if (par === "?/?") return;
  const l = await env.DB.prepare("SELECT v FROM dados WHERE k = 'aparelhos:dono'").first();
  const vistos = l ? JSON.parse(await abrir(env, "aparelhos", l.v).catch(() => "[]")) : [];
  if (vistos.includes(par)) return;
  vistos.push(par);
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES ('aparelhos:dono', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind(await fechar(env, "aparelhos", JSON.stringify(vistos.slice(-20))), Date.now()).run();
  if (vistos.length > 1) await alertar(env, "entrada:" + par, `Nova entrada na sua conta de dono pelo país/aparelho ${par}. Se não foi você, use "Sair de todos os aparelhos" em Ajustes e troque a SENHA_APP no Cloudflare.`);
}


const ORIGENS_PADRAO = "https://torvy.com.br,https://www.torvy.com.br,https://iarley000.github.io";
const origensDe = (env) => String(env.ORIGEM || ORIGENS_PADRAO).split(",").map((o) => o.trim().replace(/\/$/, "")).filter(Boolean);
export const origemPermitida = (env, origem) => !!origem && origensDe(env).includes(origem);
function cors(env, origem) {
  const permitidas = origensDe(env);
  return {
    "Access-Control-Allow-Origin": permitidas.includes(origem) ? origem : permitidas[0],
    "Access-Control-Allow-Methods": "GET, PUT, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Torvy-Sessao, X-Torvy-Aparelho",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

const SEG = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY", "Strict-Transport-Security": "max-age=31536000" };
function json(obj, status, env, origem) {
  return new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...SEG, ...cors(env, origem) } });
}
