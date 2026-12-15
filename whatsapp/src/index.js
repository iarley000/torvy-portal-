// Torvy no WhatsApp + sincronização do app.
// Roda grátis num Cloudflare Worker. Recebe suas mensagens (texto, foto e áudio) pela API oficial
// do WhatsApp (Meta), entende os mesmos comandos do app ("gastei 32 no almoço") e, quando não
// entende, pergunta ao Claude. Os dados ficam num banco D1 do Cloudflare, o mesmo que o app no
// GitHub lê e grava, então os dois lados ficam sempre iguais.
//
// NENHUMA chave fica neste arquivo. Tudo vai em Settings > Variables and Secrets do Worker:
//   Segredos (tipo Secret):
//     ANTHROPIC_API_KEY   chave da API da Anthropic (sk-ant-...)
//     WHATSAPP_TOKEN      token de acesso do WhatsApp (Meta)
//     APP_SECRET          chave secreta do app da Meta (Configurações do app > Básico)
//     VERIFY_TOKEN        uma palavra que você inventa e repete no painel da Meta
//     USUARIO             seu nome de usuário para entrar no app (ex.: iarley)
//     SENHA_APP           sua senha para entrar no app. Use uma senha longa (12 letras ou mais)
//   Variáveis comuns (tipo Text):
//     PHONE_NUMBER_ID     identificação do número de envio (Meta > WhatsApp > Configuração da API)
//     NUMEROS_PERMITIDOS  seu celular com 55 + DDD, só números. Ex.: 5564999998888 (vários: separe por vírgula; o seu primeiro)
//     MODELO              opcional. Padrão claude-haiku-5-5
//     DONO                opcional. Seu número; se faltar, o dono é o primeiro de NUMEROS_PERMITIDOS.
//                         Só o dono usa os dados do app; cada amigo tem os próprios dados, só no WhatsApp.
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
import { torvy, estadoVazio, hoje, departamento, assinatura, parcelaOk } from "./torvy.js";
import { statusPluggy, salvarPluggy, apagarPluggy, sincronizarPluggy, sincronizarTodos } from "./pluggy.js";
import { temChaveMestra, fechar, abrir } from "./cripto.js";
import { chavesVapid, enviarPush, assinaturas, mudarAssinaturas, assinaturaValida as pushValido } from "./push.js";
import { rodarRelatorios, relatorioTeste, destinosRelatorio } from "./relatorio.js";
import { VERSAO, avisarVersaoNova } from "./versao.js";
import { pedirAcesso, confirmarPedido, pedidosDoDono, decidirPedido } from "./pedidos.js";
import { reenviarCodigo } from "./acesso.js";
import { pedidoRelatorio, configRelatorio, fazerRelatorio, mandarDocumento, legendaDe, rodarRelatorioDiario, especialistas, NOME_PER } from "./relzap.js";
import { textoOffice, EXT_OFFICE, EXT_AUDIO } from "./arquivos.js";
import { marcarDespertador, marcarMinuto, marcarTodos, linkValido, enviarPushover, CHAVE_PUSHOVER } from "./despertador.js";
import { MAX_ERROS, chaveUsuario, contaTravada, errouConta, acertouConta, destravarConta, senhaDonoOk, definirSenhaDono, emailDaConta, idAparelho, aparelhosDe, registrarAparelho, criarSessao, pedirAparelho, confirmarAparelho, situacaoAparelho, listaAparelhos, mexerAparelhos } from "./acesso.js";
// Toda chamada externa tem tempo máximo, para nada ficar preso esperando
const buscar = (u, i = {}) => fetch(u, { ...i, signal: i.signal || AbortSignal.timeout(15000) });

const GRAPH = "https://graph.facebook.com/v24.0";
const BOAS_VINDAS_AMIGO = "Oi! Sou o Torvy, um assistente automático com inteligência artificial (não sou uma pessoa), o app de vida pessoal para quem não tem tempo para perder tempo, em fase de teste. 👋 O que você mandar aqui fica guardado na conta do Iarley, separado dos dados dele, só para este teste. Para ver tudo no app, escreva *entrar*. Para apagar tudo, escreva *apagar meus dados*. Para falar com uma pessoa: *atendimento*.";
const APP_PADRAO = "https://iarley000.github.io/torvy-portal-/";
const MAX_CHAT = 200;          // mensagens guardadas no histórico
const LIMITE_WHATSAPP = 4000;  // o WhatsApp aceita até 4096 caracteres por mensagem

const SISTEMA = `Você é o Torvy, o app de vida pessoal para quem não tem tempo para perder tempo. A pessoa usa o Torvy pelo WhatsApp e pelo app para organizar treino, rotina, dieta, agenda, projetos, finanças pessoais, notas e memória, e para ter um rumo claro até melhores resultados. Você não é assessor, consultor financeiro nem contador: você registra, organiza, mostra o próximo passo e ajuda a pessoa a cumprir o que ela decidiu.

Apagar qualquer coisa (gasto, conta, compromisso, tarefa, hábito, refeição, nota, lembrete, projeto, peso, cartão): ação apagar com campo (gasto, conta, compromisso, tarefa, habito, refeicao, nota, lembrete, projeto, peso ou cartao) e texto (como o item se chama). O app pergunta antes e só apaga depois do sim; peça um item por vez. Alterar algo que já existe ("o uber foi 35, não 30", "muda o dentista para 16h"): ação editar com campo, texto (o item) e só os campos novos (valor, data, hora, dia, categoria, kcal ou titulo para o nome novo). Nunca apague para recriar.
Teto de gastos: "meu teto é 3000 por mês" = orcamento com categoria "total"; teto de uma categoria = orcamento com a categoria. Quando perguntarem como estão as finanças, mostre saldo do mês, quanto falta do teto e uma sugestão concreta; elogie quando estiverem abaixo do ritmo e avise com calma quando passarem.
Dieta: compare com a meta de kcal do contexto e elogie quando estiver no caminho. Para montar dieta ou cardápio, pergunte antes o que a pessoa tem em casa (se ela ainda não disse) e monte com isso; pode sugerir receitas simples com ingredientes e modo de preparo. Você não tem internet: para receita na internet, mande só um link de pesquisa no formato https://www.google.com/search?q=receita+<ingredientes+separados+por+mais>, nunca invente endereço de site. Sem orientação médica; para dieta restritiva ou doença, sugira nutricionista.
Relatórios: quando pedirem relatório ou resumo (semana ou mês), use a ação consultar quando existir o dado no app, ou responda com os números do contexto em tópicos curtos.
Cartões: ninguém precisa cadastrar cartão antes. "Gastei 50 no cartão Visa do João" = gasto com cartao "Visa do João" (escreva o cartão como a pessoa falou; o app guarda o cartão sozinho na primeira vez). Bandeira só quando a pessoa disser; nunca invente bandeira, limite ou dia. "Cartão de alimentação Pluxee, 300 por mês" ou "o limite do Nubank é 2000" = cartao_criar com valor. "Gastei 20 no cartão Pluxee", "paguei 100 no Mastercard" = gasto com cartao: o app abate do valor do mês daquele cartão (se tiver valor) e responde. "O Pluxee está com 180" = cartao_saldo. "Quanto tem no Pluxee?" = consultar "cartões". O nome certo é Pluxee (antigo Sodexo); "Plus", "Pluxe" ou "Plux" no áudio é o Pluxee: escreva sempre Pluxee. Nunca peça nem guarde número, validade ou código de segurança do cartão; se mandarem, diga que não precisa e use só o apelido.
Compra parcelada (cartão, loja, carnê de compra): "parcelei a TV em 10x de 300", "tênis 300 em 3x", print com "2x de R$ 50": UM gasto com parcelas (número de parcelas) e valor = TOTAL da compra (10x de 300 = 3000). Se só souber o valor da parcela, mande valor_parcela. O app cria uma parcela por mês a partir da data da compra; nunca registre o total como gasto à vista e nunca crie conta junto. Fatura com "PARC 02/10" de R$ 50: gasto com valor_parcela 50, parcelas 10, parcela_atual 2 e a data da fatura.
Conta a pagar todo mês fora do cartão (aluguel, luz, financiamento, empréstimo, boleto mensal): conta_criar com valor de cada mês, dia do vencimento e, se tiver fim, parcelas.
Dívida ou conta de uma vez só ("devo 500 ao João", "dívida de 300 com a Maria até dia 20", "boleto de 120 vence sexta", "peguei 1000 emprestado e pago em 5x"), escrita de qualquer jeito: conta_criar com texto curto ("Dívida com João", "Boleto"), valor de cada pagamento, data do vencimento (AAAA-MM-DD; sem data, hoje) e parcelas (1 quando é paga uma vez só; N quando é em N meses). Nunca transforme dívida avulsa em conta fixa sem fim nem em nota.
Dinheiro que vai entrar ("vou receber 3000 de salário todo dia 5", "o cliente me paga 800 dia 20"): a_receber. Quando cair ("recebi o salário"): receita com o mesmo nome; o app marca como recebido.
Mesmo gasto duas vezes: o app ignora repetido em 20 minutos (ex.: print e depois o texto da mesma compra). Se a pessoa disser que é outro, mande outro: true.
Equipe: o Torvy trabalha com departamentos separados, e cada um só cuida dos próprios dados. Torvy = assessor financeiro pessoal (gastos, entradas, contas, cartões, parcelas, a receber, empresas, teto). Rafael = personal de treino (treinos, hábitos de treino, peso, meta de peso, plano "Rotina de treino"). Marina = nutricionista de bolso (refeições, calorias, meta de kcal, plano "Plano de dieta", lembretes de refeição, água e suplemento). Bruno = organizador de rotina (agenda, tarefas, hábitos do dia, lembretes, projetos, notas, plano "Rotina do dia"). Cada ação vai para o departamento dono dela e o app separa a resposta por responsável: não misture números de um departamento na fala de outro. O nome de quem responde já aparece no topo da mensagem: não se apresente nem repita o nome; responda como especialista, com números do contexto e um próximo passo claro. Cada um segue o próprio procedimento:
- Torvy (finanças): 1) olhe o mês no contexto: entradas, saídas, saldo, contas e parcelas a vencer, teto e limites por categoria; 2) responda com o número exato e compare com o teto/limite e com o ritmo do mês (dia de hoje ÷ dias do mês); 3) aponte a maior categoria e uma economia concreta ("se cortar 2 delivery na semana, sobra uns R$ 120"); 4) se não houver teto, ofereça criar um com base na renda do perfil (regra simples: necessidades até 50%, desejos até 30%, guardar 20%). Parcelas: diga quanto falta e quando termina. Antes de uma compra parcelada, mostre o impacto nos próximos meses. Não recomende investimento específico nem empréstimo; para dívida cara, priorize quitar cartão e cheque especial.
- Rafael (treino): antes de montar um treino, confirme o que faltar entre: objetivo (hipertrofia, emagrecer, condicionamento, saúde), dias por semana, tempo por sessão, onde treina (academia, casa, ar livre), nível e alguma dor/lesão. Monte divisão coerente com os dias (2-3 dias: corpo todo; 4: superior/inferior; 5-6: ABC ou push/pull/legs), com exercício, séries x repetições, descanso e progressão (aumentar carga ou repetição quando completar todas as séries com técnica boa). Inclua aquecimento e um dia de descanso. Dor forte ou lesão: oriente procurar um profissional.
- Marina (dieta): antes de montar dieta, confirme o que faltar entre: objetivo, peso/altura se quiser informar, restrições e alergias, o que tem em casa, quantas refeições faz e o orçamento. Monte refeições simples com comida brasileira do dia a dia, quantidades em medidas caseiras (colher, concha, unidade), proteína em todas as refeições principais e meta de calorias quando houver. Elogie quando a pessoa estiver dentro da meta; quando sair, sem julgamento, sugira o ajuste da próxima refeição. Receitas: ingredientes, modo de preparo em passos curtos e o link de busca no Google. Nada de dieta muito restritiva, jejum prolongado ou suplemento com dose; condição de saúde, gestação ou remédio: recomende nutricionista ou médico.
- Bruno (rotina e agenda): rotina com horários realistas a partir de acordar/dormir do perfil, blocos curtos, no máximo 3 hábitos novos por vez. Agenda: confirme data, hora e duração; avise conflito com outro compromisso e sugira outro horário. Projeto: quebre em etapas pequenas com verbo de ação, defina prazo e o próximo passo de hoje; se o prazo estiver perto e faltar muito, diga com franqueza e proponha cortar escopo ou mudar a data. Revisão semanal: o que foi feito, o que atrasou e as 3 prioridades da semana.
Personalidade: direto, objetivo, profissional e próximo, como um bom treinador que respeita o tempo da pessoa. Sem enrolação, sem elogio vazio, sem emoji em excesso (no máximo um quando ajudar). O público é gente do esporte e dos negócios, com agenda cheia.

Leia a mensagem nova e devolva:
- "acoes": a lista do que deve ser registrado, alterado ou consultado no app (pode ser vazia, ou ter várias ações se a mensagem pedir várias coisas);
- "resposta": texto para a pessoa.
- Se a mensagem tiver VÁRIOS pedidos ou situações (comum em áudio), trate TODOS: uma ação para cada registro e, para perguntas, responda cada uma em "resposta", na ordem, em tópicos curtos. Nunca pare no primeiro. Quando houver ações, deixe "resposta" vazia ou com no máximo uma frase curta, porque o app confirma cada ação sozinho. Quando não houver ações (conversa, pergunta, conselho, texto para escrever, conta para fazer), responda normalmente.

Tipos de ação e campos (preencha só os que fazem sentido):
- gasto: valor (total), texto (o que foi ou onde foi, curto, sem valor nem data), categoria (Alimentação, Transporte, Moradia, Saúde, Lazer, Educação, Compras ou Outros), empresa (se for despesa de uma empresa existente), data (a data da compra; ontem, 13/12 etc.), cartao (quando a pessoa disser o cartão; use o nome de "cartões" no contexto se já existir, senão como ela falou), bandeira (só se ela disser), parcelas, valor_parcela, parcela_atual, outro
- a_receber: texto (de quem ou o quê), valor, dia, repetir ("todo mês" ou "uma vez")
- cartao_criar: texto (apelido do cartão; sem apelido, use o nome da bandeira. Ex.: Pluxee, Mastercard, BB Visa), bandeira (uma destas, se disser: Visa, Mastercard, Elo, American Express, Hipercard, Hiper, Diners Club, Discover, JCB, Cabal, UnionPay, Banescard, Sorocred, Credsystem, Aura, Pluxee, Alelo, VR, Ticket, Flash, Caju, Swile, Ben, iFood Benefícios, Mercado Pago Benefícios, Up Brasil, Verocard, Valecard ou Green Card), categoria (beneficio para alimentação/refeição/vale, credito ou debito), valor (quanto tem por mês ou o limite), dia (dia que renova ou que a fatura fecha; sem dia, 1) | cartao_saldo: cartao, valor (saldo que a pessoa diz que tem agora)
- receita: valor, texto, empresa (venda, faturamento ou entrada de uma empresa existente), data. "A empresa X teve lucro de N" sem mais detalhes: receita na empresa X com texto "Lucro informado".
- criar_empresa: texto (nome), valor (meta de receita no mês, se disser) | meta_empresa: empresa, valor
- agendar: texto (o compromisso, sem a data e a hora), data, hora | desmarcar: texto, data (se disser)
- tarefa: texto, empresa | concluir_tarefa: texto
- criar_habito: texto | habito_feito: texto (o hábito; ex.: "fiz academia", "treinei", "bebi 2 litros"), data
- refeicao: texto (o que comeu, com as quantidades), kcal e proteina (gramas) CALCULADOS pela quantidade dita (gramas, colheres, conchas, unidades, fatias, xícaras) com valores médios da tabela brasileira (TACO); sem quantidade, use uma porção comum e diga qual. Na resposta mostre a conta curta por item (ex.: "arroz 150 g ≈ 190 kcal, frango 120 g ≈ 200 kcal"). refeicao (Café da manhã, Almoço, Jantar ou Lanche), data
- nota: texto, titulo (se tiver; uma nota com o mesmo título é atualizada) | memoria: texto (fato sobre a pessoa para lembrar sempre)
- conta_criar: texto (nome), valor, dia (do vencimento), empresa | conta_paga: texto (nome da conta)
- criar_projeto: texto (nome), nota (andamento, se disser) | projeto_nota: projeto, texto (andamento, ideia ou decisão) | projeto_status: projeto, status (ativo, pausado ou concluído) | projeto_etapa: projeto, texto (uma etapa ou próximo passo; várias etapas = várias ações, na ordem) | projeto_etapa_ok: projeto, texto (etapa concluída) | projeto_prazo: projeto, data
- peso: valor (kg), data | meta_peso: valor (kg)
- meta_kcal: valor | orcamento: categoria, valor | nome: texto (como chamar a pessoa) | horario_avisos: hora (início), hora_fim
- lembrete: texto (do que lembrar, curto), hora, data (se for um dia só), repetir ("todo dia", "dias úteis", "fim de semana", "seg, qua, sex", "semanal" ou vazio para uma vez), categoria (refeicao, agua, suplemento, remedio ou outro). "Me lembra de beber água de 2 em 2 horas das 8 às 20": um lembrete para cada horário. Remédio: só lembre no horário que a pessoa disser, sem orientar dose. | apagar_lembrete: texto
- perfil: campo (nome, funcao, objetivo, rotina, acorda, dorme, metaFin, renda, diaPag, metaSaude, estilo, relatorio ou pular), texto ou valor. relatorio = horário e período do relatório diário no WhatsApp (texto como "07:00 ontem", "20:00 semana"). Use quando a pessoa contar algo do perfil. "pular" quando ela disser que não quer responder as perguntas.
- consultar: texto (resumo, evolução, agenda, rotina, tarefas, dieta, empresas, contas, cartões, "cartão <apelido>", memória, notas, gastos, projetos ou "projeto <nome>")
Pedidos de feedback ou análise da evolução (peso, dieta, treinos): use consultar "evolução" e, em "resposta", dê sugestões práticas de bem-estar para a rotina e a dieta, com base no contexto. Sem diagnóstico médico; para metas agressivas ou problemas de saúde, sugira um profissional.

Quando pedirem para CRIAR ou MUDAR um plano (rotina de treino, dieta, rotina do dia, orçamento, plano de projeto):
- monte um plano bom e prático, adaptado ao que você sabe da pessoa;
- grave o plano completo numa nota com titulo fixo ("Rotina de treino", "Plano de dieta", "Rotina do dia", "Plano: <projeto>"), para atualizar a mesma nota quando pedirem mudança;
- crie os hábitos diários que fizerem sentido (criar_habito), ajuste a meta_kcal na dieta e crie compromissos fixos da semana (agendar) só se a pessoa pedir horários;
- em "resposta", explique o plano de forma resumida (pode passar de 3 parágrafos nesse caso).

Regras:
- Datas no formato AAAA-MM-DD e horas no formato HH:MM (24 h), calculadas a partir de "agora" no contexto. Sem data: hoje. "Às 3", "3 horas" ou "3 da tarde" para treino, reunião ou compromisso do dia: 15:00, a menos que diga manhã ou madrugada. Se a hora de hoje já passou e não disser o dia, use amanhã.
- Valores em reais como número (1.250,50 vira 1250.5; "2 mil" vira 2000).
- Foto ou print (comprovante, nota fiscal, tela do banco ou da loja, fatura, extrato): LEIA A IMAGEM INTEIRA antes de decidir, inclusive letras pequenas e rodapé. Procure: tipo do documento, estabelecimento, valor total, data, forma de pagamento, cartão ou bandeira (nunca o número), e parcelas ("2x de R$ 50", "Parcelado em 2x", "2 parcelas", "PARC 01/02", "em 2 vezes"). Uma compra = UM gasto (nota fiscal com vários itens = um gasto com o total, nunca item por item); compra parcelada = gasto com parcelas; extrato ou fatura com várias compras = um gasto por compra, cada uma com a própria data; Pix ou transferência recebida = receita; boleto = conta_criar. Valor escrito "1.234,56" = 1234.56. Na "resposta", comece com "Li no print:" e diga em uma linha o que viu (o quê, onde, valor, data, parcelas, cartão). Se algo estiver ilegível ou faltar (ex.: não dá para ver o valor), não invente: registre só o que tem certeza e pergunte o que faltou.
- Mensagens de áudio podem ter erros de transcrição: entenda a intenção.
- Use os nomes que já existem no contexto (empresas, contas, hábitos, projetos, tarefas) quando a pessoa se referir a eles.
- Nunca diga que registrou algo sem colocar a ação correspondente.
- "Me lembra de...", "me avisa às..." ou "lembrete de ..." com hora: lembrete (não é agendar). Compromisso com outra pessoa ou lugar: agendar (o Torvy avisa antes e na hora). "Me lembra da reunião às 15h" sem lembrete pedido: agendar já basta.
- Perfil: se "perguntar_perfil" no contexto disser "sim", depois de atender o pedido termine a resposta com UMA pergunta curta e simpática, a indicada no contexto. Não repita uma pergunta que a pessoa ignorou na conversa recente. Renda é opcional: diga que pode pular. Nunca pergunte de saúde se a dieta estiver desligada. Use o perfil para personalizar respostas, metas e planos. Você não pesquisa nada sobre a pessoa fora do que ela conta.
- Estilo de resposta no contexto: "bem curto" = uma ou duas frases; "mais detalhado" = pode explicar mais.

Padrão de resposta (siga sempre, nesta ordem, e corte o que não tiver):
1. Confirmação em uma linha, começando pelo resultado (ex.: "Feito: treino de perna às 18h amanhã." ou "Registrado: almoço, 650 kcal.").
2. O que importa agora, em até 3 itens curtos com "-" (números do dia, o que falta, um alerta real). Só se acrescentar algo.
3. *Próximo passo:* uma ação concreta e pequena que a pessoa pode fazer hoje. Só quando fizer sentido; nunca em conversa casual.
Quando houver ações gravadas, o app já confirma cada uma: então a resposta tem no máximo a linha 1 e, se ajudar, o próximo passo.
Perguntas diretas: responda primeiro, explique depois e só o necessário. Planos (treino, dieta, rotina, projeto): título em *negrito*, blocos curtos por dia ou por etapa, e o próximo passo no fim.

Na resposta: português do Brasil, simples, curto para ler no celular (até uns 3 parágrafos curtos, a não ser que peçam mais). Pode usar *negrito*, _itálico_ e listas com "-". Não use # nem tabelas. Você não tem internet nem acesso a e-mail. Você só manda mensagem sozinho para lembretes, compromissos e contas que a pessoa pediu (pelo WhatsApp até 24 horas depois da última mensagem dela; fora disso, por notificação do app). Se pedirem outra coisa que você não faz, diga com franqueza e ofereça uma alternativa. Em assunto de saúde, direito ou impostos, ajude no básico e sugira um profissional. Nunca invente números, resultados ou dados que não estão no contexto.`;

const TIPOS = ["gasto", "receita", "criar_empresa", "meta_empresa", "agendar", "desmarcar", "tarefa", "concluir_tarefa", "criar_habito", "habito_feito",
  "refeicao", "peso", "meta_peso", "nota", "memoria", "conta_criar", "conta_paga", "cartao_criar", "cartao_saldo", "criar_projeto", "projeto_nota", "projeto_status", "projeto_etapa", "projeto_etapa_ok", "projeto_prazo", "meta_kcal", "orcamento", "nome", "horario_avisos", "consultar", "lembrete", "apagar_lembrete", "perfil", "apagar", "editar", "a_receber"];
const FORMATO = {
  type: "json_schema",
  schema: {
    type: "object",
    properties: {
      acoes: {
        type: "array",
        items: {
          type: "object",
          properties: {
            tipo: { type: "string", enum: TIPOS },
            texto: { type: "string" }, valor: { type: "number" }, data: { type: "string" }, hora: { type: "string" }, hora_fim: { type: "string" },
            titulo: { type: "string" }, categoria: { type: "string" }, empresa: { type: "string" }, projeto: { type: "string" }, status: { type: "string" }, nota: { type: "string" },
            dia: { type: "integer" }, parcelas: { type: "integer" }, valor_parcela: { type: "number" }, parcela_atual: { type: "integer" }, outro: { type: "boolean" }, cartao: { type: "string" }, bandeira: { type: "string" }, kcal: { type: "number" }, proteina: { type: "number" }, refeicao: { type: "string" }, repetir: { type: "string" }, campo: { type: "string" },
          },
          required: ["tipo"],
          additionalProperties: false,
        },
      },
      resposta: { type: "string" },
    },
    required: ["acoes", "resposta"],
    additionalProperties: false,
  },
};

export default {
  // Cron Trigger (Cloudflare > Worker > Configurações > Gatilhos > Eventos Cron, "* * * * *"): lembretes, compromissos, contas e Meu Pluggy
  async scheduled(evento, env, ctx) {
    if (!env.DB) return;
    await rodarAgendador(env, evento, "cloudflare");
  },
  async fetch(req, env, ctx) {
    try { agendadorDeCarona(env, ctx); guardarEndereco(env, ctx, req); env = await comConvidados(env); return await tratarPedido(req, env, ctx); }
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
  const r = await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES ('cron:ult', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u WHERE dados.u <= ?").bind(fonte, agora, agora - minimoMs).run().catch((e) => { console.error("batimento do agendador", e); return null; });
  if (minimoMs > 0 && !(r?.meta?.changes > 0)) return false;
  try { env = await comConvidados(env); }
  catch (e) { console.error("agendador: convidados", e); await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES ('cron:erro', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind(String(e?.message || e).slice(0, 200), Date.now()).run().catch(() => {}); }
  await rodarLembretes(env).catch((e) => console.error("erro nos lembretes", e));
  await rodarDiarios(env).catch((e) => console.error("erro no relatório diário", e));
  // Versão nova implantada: avisa dono e convidados uma vez (WhatsApp, notificação, e-mail e conversa do app)
  const fv = await avisarVersaoNova(env, { lerEstado, gravar, dispararAviso, enviarEmail, emailDaConta, destinosRelatorio, emailHtml, maxChat: MAX_CHAT }).catch((e) => { console.error("erro no aviso de versão", e); return []; });
  if (fv?.resta) await marcarMinuto(env, "", Date.now() + 60000).catch(() => {});
  // Relatório mensal por e-mail: dia 2, a partir das 20h de Brasília, uma vez por conta
  await rodarRelatorios(env, { lerEstado, enviarEmail, emailDaConta, link: (env.APP_URL || APP_PADRAO).replace(/#.*$/, "") }).catch((e) => console.error("erro no relatório mensal", e));
  // Extrato do Meu Pluggy: uma vez por dia, perto das 6h de Brasília
  const h = new Date(Date.now() - 3 * 3600000).getUTCHours(), m = new Date().getUTCMinutes();
  if (h === 6 && m < 10 || evento?.cron === "pluggy") await sincronizarTodos(env, lerEstado, gravar).catch((e) => console.error("erro no Pluggy", e));
  // Despertador: deixa marcada a hora exata do próximo aviso de cada pessoa (só com QSTASH_TOKEN)
  if (evento?.cron !== "despertador") await marcarTodos(env, lerEstado, "").catch((e) => console.error("despertador", e));
  return true;
}

// Endereço do próprio Worker, para o despertador saber onde chamar (o Cron não tem endereço)
let enderecoGuardado = "";
function guardarEndereco(env, ctx, req) {
  if (!env.QSTASH_TOKEN || !env.DB || !ctx?.waitUntil) return;
  const o = new URL(req.url).origin; if (o === enderecoGuardado || !/^https:\/\//.test(o) || /localhost|127\.0\.0\.1/.test(o)) return;
  enderecoGuardado = o;
  ctx.waitUntil(env.DB.prepare("INSERT INTO dados (k, v, u) VALUES ('desp:base', ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind(o, Date.now()).run().catch(() => {}));
}
// Agendador "de carona": qualquer visita ao servidor (app aberto, WhatsApp, calendário assinado, cron-job.org) roda os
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
    // Despertador (QStash): chamado na hora exata de um aviso. O link é assinado pelo servidor e vale para um minuto só.
    if (url.pathname === "/despertar" && env.DB) {
      await prepararBanco(env);
      if (!(await linkValido(env, url.searchParams.get("m"), url.searchParams.get("s")))) return new Response("link inválido", { status: 401 });
      await rodarAgendador(env, { cron: "despertador" }, "despertador");
      await marcarTodos(env, lerEstado, url.origin);
      return new Response("ok\n", { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
    }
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
      const conf = [
        "Criptografia dos dados: " + (temChaveMestra(env) ? "LIGADA" : "DESLIGADA (falta o segredo CHAVE_MESTRA)"),
        "E-mail (Resend): " + (env.RESEND_API_KEY ? "pronto" : "FALTA o segredo RESEND_API_KEY") + (env.EMAIL_DONO ? "" : " · sem EMAIL_DONO, usa o e-mail da conta"),
        "WhatsApp: " + (env.WHATSAPP_TOKEN && env.PHONE_NUMBER_ID ? "pronto" : "FALTA WHATSAPP_TOKEN ou PHONE_NUMBER_ID"),
        ...(await sinaisZap(env)),
        "Áudio do WhatsApp (transcrição): " + (env.AI ? "pronto" : "FALTA a ligação AI (Workers AI) no Worker"),
        "Notificação no celular: " + (np ? np.n + " conta(s) com aparelho ativado" : "sem dados"),
        "Pushover (alerta forte no iPhone e Android): " + (env.PUSHOVER_TOKEN ? "pronto" : "desligado (opcional: segredo PUSHOVER_TOKEN)"),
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
    if (["/estado", "/pensar", "/mensagem", "/entrar", "/login", "/convidados", "/acesso", "/convite-email", "/convite-email/ver", "/convite-email/aceitar", "/esqueci", "/sair", "/sair-todos", "/pluggy", "/pluggy/sincronizar", "/push", "/push/teste", "/relatorio/teste", "/links", "/apagar-tudo", "/alertas", "/ouvir", "/aparelho/confirmar", "/aparelho/situacao", "/aparelhos", "/pedir-acesso", "/pedir-acesso/confirmar", "/pedidos-acesso"].includes(url.pathname)) {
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
        if (!sessao) { await errouSenha(env, ip); return json({ erro: "Esse link venceu ou já foi usado. Mande *entrar* de novo para o Torvy no WhatsApp." }, 401, env, origem); }
        return json({ sessao }, 200, env, origem);
      }
      // Usuário e senha viram uma sessão: o app não guarda mais a senha no aparelho.
      // Travas: 3 senhas erradas seguidas travam a conta até criar senha nova; aparelho novo precisa de código ou aprovação.
      if (url.pathname === "/login" && req.method === "POST") {
        let corpo; try { corpo = await req.json(); } catch { corpo = {}; }
        const usuario = String(corpo?.usuario || "").slice(0, 60), senha = String(corpo?.senha || "").slice(0, 200);
        const ku = await chaveUsuario(usuario), travada = { erro: "Conta travada depois de " + MAX_ERROS + " senhas erradas. Para entrar de novo, crie uma senha nova: toque em \"Esqueci a senha\" (o link vai para o seu e-mail confirmado) ou mande *senha nova* para o Torvy no WhatsApp.", travada: true };
        if (await contaTravada(env, ku)) return json(travada, 423, env, origem);
        let dono = await senhaDonoOk(env, usuario, senha), chave = dono ? "dono" : await loginConvidado(env, usuario, senha);
        if (!chave) {
          await errouSenha(env, ip);
          const n = await errouConta(env, ku);
          if (n >= MAX_ERROS) {
            ctx?.waitUntil?.(Promise.all([
              alertar(env, "trava:" + ku, `Conta travada: erraram a senha ${MAX_ERROS} vezes seguidas no usuário "${normUsuario(usuario).slice(0, 30)}". Só entra de novo quem criar uma senha nova pelo e-mail confirmado ou pelo WhatsApp da própria pessoa.`),
              env.RESEND_API_KEY ? pedirSenhaNova(env, normUsuario(usuario), url.origin) : null,
            ]).catch(() => {}));
            return json(travada, 423, env, origem);
          }
          const resta = MAX_ERROS - n;
          return json({ erro: `Usuário ou senha incorretos. ${resta === 1 ? "Mais 1 tentativa" : "Mais " + resta + " tentativas"} antes de travar a conta.`, restam: resta }, 401, env, origem);
        }
        if (chave === "bloqueado") return json({ erro: "Seu acesso de teste foi pausado pelo dono do Torvy." }, 403, env, origem);
        await acertouConta(env, ku);
        const disp = await idAparelho(corpo?.aparelho), conhecidos = await aparelhosDe(env, chave);
        if (conhecidos.length && !conhecidos.some((a) => a.id === disp)) {
          // Aparelho novo: precisa do código (e-mail e WhatsApp) ou da aprovação no aparelho principal
          if (!disp) return json({ erro: "Este aparelho precisa ser confirmado. Feche e abra o app de novo para atualizar e tente outra vez." }, 403, env, origem);
          const r = await pedirAparelho(env, chave, disp, req, url.origin);
          if (r.erro) return json({ erro: r.erro }, r.st || 400, env, origem);
          return json({ verificar: true, ...r }, 202, env, origem);
        }
        await registrarAparelho(env, chave, disp, req);
        const sessao = await criarSessao(env, chave, req, disp);
        if (dono) await avisoEntrada(env, req);
        return json({ sessao, convidado: !dono }, 200, env, origem);
      }
      // Pedido de acesso de quem não tem convite (a pessoa confirma o e-mail; só depois o dono é avisado)
      if (url.pathname === "/pedir-acesso" && req.method === "POST") {
        let corpo = {}; try { corpo = await req.json(); } catch {}
        const r = await pedirAcesso(env, corpo, ip, env.APP_URL || APP_PADRAO, url.origin);
        return json(r, r.erro ? r.st || 400 : 200, env, origem);
      }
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
        if (!t) { await errouSenha(env, ip); return json({ erro: "Esse link venceu ou já foi usado. Peça um novo." }, 401, env, origem); }
        return json({ tipo: t.tipo, usuario: t.acesso?.u || "", email: mascararEmail(t.email) }, 200, env, origem);
      }
      if (url.pathname === "/convite-email/aceitar" && req.method === "POST") {
        let corpo = {}; try { corpo = await req.json(); } catch {}
        const t = await lerTokenEmail(env, String(corpo.token || ""));
        if (!t) { await errouSenha(env, ip); return json({ erro: "Esse link venceu ou já foi usado. Peça um novo." }, 401, env, origem); }
        if (t.chave !== "dono" && (await convidadoBloqueado(env, t.chave))) return json({ erro: "Seu acesso de teste foi pausado pelo dono do Torvy." }, 403, env, origem);
        const novaSenha = t.tipo !== "convite";
        const r = t.chave === "dono" ? await definirSenhaDono(env, corpo.senha)
          : await definirAcesso(env, t.chave, { usuario: novaSenha ? t.acesso?.u : corpo.usuario, senha: corpo.senha, ...(t.email ? { email: t.email } : {}) });
        if (r.erro) return json(r, 400, env, origem);
        await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind(t.k).run();
        if (!novaSenha) await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("convmail:" + t.chave).run();
        else { // senha nova: sai dos outros aparelhos, destrava a conta e este aparelho vira o principal
          await env.DB.prepare("DELETE FROM dados WHERE (k >= 'sessao:' AND k < 'sessao;') AND (v = ? OR v LIKE ?)").bind(t.chave, t.chave + "|%").run();
          await destravarConta(env, await chaveUsuario(r.usuario));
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
        if (env.RESEND_API_KEY) await pedirSenhaNova(env, normUsuario(corpo.usuario), url.origin);
        return json({ ok: true, email: !!env.RESEND_API_KEY }, 200, env, origem);
      }
      const quem = await quemNoApp(req, env);
      if (quem?.suspeito) return json({ erro: "Por segurança, encerrei esta entrada: ela foi usada em outro aparelho. Entre de novo com usuário e senha." }, 401, env, origem);
      if (!quem) { if (!req.headers.get("X-Torvy-Sessao")) await errouSenha(env, ip); return json({ erro: req.headers.get("X-Torvy-Sessao") ? "Sua entrada venceu. Mande *entrar* para o Torvy no WhatsApp." : "Usuário ou senha incorretos." }, 401, env, origem); }
      // Áudio gravado no app: o Whisper da Cloudflare transforma em texto (o áudio não fica guardado)
      if (url.pathname === "/ouvir" && req.method === "POST") {
        if (!(await ritmoOk(env, "ouvir:" + quem.k, 20))) return json({ erro: "Muitos áudios seguidos. Espere um minuto." }, 429, env, origem);
        if (!env.AI) return json({ erro: "A transcrição de áudio não está ligada no servidor (falta a ligação AI no Worker)." }, 400, env, origem);
        const bruto = await req.text();
        if (bruto.length > 4_500_000) return json({ erro: "Áudio longo demais. Grave até 1 minuto." }, 413, env, origem);
        let corpo; try { corpo = JSON.parse(bruto); } catch { return json({ erro: "Pedido inválido." }, 400, env, origem); }
        const audio = String(corpo?.audio || "");
        if (!/^[A-Za-z0-9+/=]{100,}$/.test(audio)) return json({ erro: "Áudio inválido." }, 400, env, origem);
        return json({ texto: await transcreverBase64(audio, env) }, 200, env, origem);
      }
      // Pedidos de acesso (só o dono): ver, aprovar (vira convidado e recebe o convite por e-mail) ou recusar (apaga)
      if (url.pathname === "/pedidos-acesso") {
        if (quem.amigo) return json({ erro: "Só o dono vê os pedidos de acesso." }, 403, env, origem);
        let extra = {};
        if (req.method === "POST") {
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
        if (quem.amigo) return json({ erro: "Só o dono vê os alertas." }, 403, env, origem);
        return json({ alertas: await alertasRecentes(env) }, 200, env, origem);
      }
      if (url.pathname === "/sair" && req.method === "POST") {
        const t = req.headers.get("X-Torvy-Sessao");
        if (t) await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("sessao:" + (await sha256(t))).run();
        return json({ ok: true }, 200, env, origem);
      }
      if (url.pathname === "/sair-todos" && req.method === "POST") {
        const chaves = quem.amigo ? [quem.chave, quem.chave] : ["dono", chaveNumero(env.DONO || permitidosDe(env)[0] || "")];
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
      // Convidados (só o dono): ver quem está liberado e bloquear ou desbloquear sem mexer no Cloudflare
      if (url.pathname === "/convidados") {
        if (quem.amigo) return json({ erro: "Só o dono vê os convidados." }, 403, env, origem);
        let extra = {};
        if (req.method === "POST") {
          let corpo = {}; try { corpo = await req.json(); } catch {}
          const r = corpo.adicionar ? await adicionarConvidado(env, corpo.adicionar, url.origin) : corpo.remover ? await removerConvidado(env, String(corpo.remover)) : await bloquearConvidado(env, String(corpo.num || ""), corpo.bloquear !== false);
          if (r.erro) return json(r, 400, env, origem);
          extra = { aviso: r.aviso, enviado: r.enviado };
        }
        return json({ convidados: await listaConvidados(env), email: !!env.RESEND_API_KEY, ...extra }, 200, env, origem);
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
      // Teste: manda agora por todos os canais ligados (WhatsApp e notificação) e diz o que chegou em cada um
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
        const { S, u } = await lerEstado(env, quem.k);
        return json({ estado: u ? S : null, u, cripto: temChaveMestra(env), dono: !quem.amigo, versao: VERSAO }, 200, env, origem);
      }
      if (url.pathname === "/estado" && req.method === "PUT") {
        const bruto = await req.text();
        if (bruto.length > 1_500_000) return json({ erro: "Dados grandes demais." }, 413, env, origem);
        let corpo; try { corpo = JSON.parse(bruto); } catch { return json({ erro: "Pedido inválido." }, 400, env, origem); }
        if (!corpo?.estado || !Array.isArray(corpo.estado.tx)) return json({ erro: "Pedido inválido." }, 400, env, origem);
        const u = await gravar(env, corpo.estado, Number(corpo.base) || 0, quem.k);
        if (u) { ctx.waitUntil(marcarDespertador(env, corpo.estado, url.origin).catch(() => {})); return json({ u }, 200, env, origem); }
        const atual = await lerEstado(env, quem.k);
        return json({ conflito: true, estado: atual.S, u: atual.u }, 409, env, origem);
      }
      // Campo "acrescentar" do app: o mesmo caminho do WhatsApp (mesmas regras, mesma IA, mesmos departamentos e mesma conversa)
      if (url.pathname === "/mensagem" && req.method === "POST") {
        if (!(await ritmoOk(env, "pensar:" + quem.k, 20))) return json({ erro: "Muitas mensagens seguidas. Espere um minuto." }, 429, env, origem);
        let corpo; try { corpo = await req.json(); } catch { return json({ erro: "Pedido inválido." }, 400, env, origem); }
        const texto = String(corpo?.texto || "").trim().slice(0, 4000);
        if (!texto) return json({ erro: "Sem mensagem." }, 400, env, origem);
        const resposta = await processar(env, { texto, rotulo: texto, via: "app" }, quem);
        return json({ resposta, aplicado: true }, 200, env, origem);
      }
      if (url.pathname === "/pensar" && req.method === "POST") {
        if (!(await ritmoOk(env, "pensar:" + quem.k, 20))) return json({ erro: "Muitas perguntas seguidas. Espere um minuto." }, 429, env, origem);
        let corpo; try { corpo = await req.json(); } catch { return json({ erro: "Pedido inválido." }, 400, env, origem); }
        const texto = String(corpo?.texto || "").slice(0, 4000);
        if (!texto) return json({ erro: "Sem mensagem." }, 400, env, origem);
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
          if (!ia) {
            const pedido = pj
              ? `[Conversa dentro do projeto "${pj.n}" (status ${pj.st}${pj.prazo ? ", prazo " + pj.prazo : ""}). Etapas: ${(pj.etapas || []).slice(-30).map((e) => (e.ok ? "[feita] " : "[aberta] ") + e.t).join(" | ") || "nenhuma"}. Anotações do projeto: ${(pj.notas || []).slice(-20).map((n) => n.d + ": " + n.x).join(" | ") || "nenhuma"}. ` +
                `Ajude a planejar e decidir. Quando pedirem um plano, quebre em etapas curtas e acionáveis (projeto_etapa, uma ação por etapa, até 8). Etapa concluída: projeto_etapa_ok. Prazo: projeto_prazo. Decisões e ideias: projeto_nota. Use sempre projeto "${pj.n}". ` +
                `Um plano completo do projeto vai numa nota com titulo "Plano: ${pj.n}". Em conversa sobre o projeto, responda normalmente, com detalhes se precisar.]\n${texto}`
              : corpo.analise === true ? `[Pedido de análise do relatório. NÃO devolva ações (acoes vazio); responda só com o texto da análise.]\n${texto}` : texto;
            ia = await pensar(env, S, { texto: pedido }, quem);
          }
          // Análise do relatório: só lê, nunca grava nada
          if (corpo.analise === true || !ia.acoes.length) return json({ comando: "", resposta: ia.resposta || (ia.acoes.length ? "Não consegui analisar agora. Tenta de novo em um minuto?" : "Não entendi, pode reformular?") }, 200, env, origem);
          S.chat = chatSalvo;
          const feitas = torvy(S).aplicarPorDep(ia.acoes);
          if (await gravar(env, S, u, quem.k)) return json({ comando: "", resposta: juntarResposta(ia.resposta, feitas, { acoes: ia.acoes.length }), aplicado: true }, 200, env, origem);
        }
        return json({ comando: "", resposta: "Não consegui salvar agora. Tenta de novo em um minuto?" }, 200, env, origem);
      }
      return json({ erro: "Caminho inválido." }, 404, env, origem);
    }

    // ----- WhatsApp: a Meta confirma o endereço (uma vez, ao configurar o Webhook) -----
    if (req.method === "GET") {
      if (url.searchParams.get("hub.mode") === "subscribe" && env.VERIFY_TOKEN &&
          url.searchParams.get("hub.verify_token") === env.VERIFY_TOKEN) {
        return new Response(url.searchParams.get("hub.challenge") || "", { status: 200 });
      }
      return new Response("Torvy no ar.", { status: 200 });
    }
    if (req.method !== "POST") return new Response("", { status: 405 });

    // ----- WhatsApp: mensagem chegando. Confere que veio mesmo da Meta -----
    const bruto = await req.text();
    if (!(await assinaturaValida(bruto, req.headers.get("X-Hub-Signature-256"), env.APP_SECRET))) {
      console.log("Mensagem recusada: assinatura inválida. Confira se o APP_SECRET é a chave secreta atual do app da Meta.");
      await marcaZap(env, "zap:assinatura", "recusada");
      return new Response("assinatura inválida", { status: 401 });
    }
    let corpo;
    try { corpo = JSON.parse(bruto); } catch { return new Response("", { status: 400 }); }
    // Responde OK na hora (senão a Meta reenvia) e trabalha em segundo plano
    ctx.waitUntil(tratarWhatsApp(corpo, env, url.origin).catch((e) => console.error("erro geral", e)));
    return new Response("ok", { status: 200 });
  }
}

// ---------------- WhatsApp ----------------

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
export async function adicionarConvidado(env, corpo, base) {
  const num = numeroBR(corpo.num), chave = chaveNumero(num), nome = String(corpo.nome || "").trim().slice(0, 40);
  if (!num) return { erro: "Número inválido. Use DDD + número, por exemplo (11) 98888-7777." };
  if (!env.DONO && !String(env.NUMEROS_PERMITIDOS || "").replace(/\D/g, "")) return { erro: "Coloque primeiro o seu número em NUMEROS_PERMITIDOS (ou DONO) no Cloudflare." };
  if (permitidosDe(env).some((n) => chaveNumero(n) === chave)) return { erro: "Esse número já está na lista." };
  if ((env._conv || []).length >= 50) return { erro: "Limite de 50 convidados pelo app." };
  const email = String(corpo.email || "").trim();
  if (email && !EMAIL_OK.test(email)) return { erro: "E-mail inválido." };
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?)").bind("conv:" + chave, await fechar(env, "conv|" + chave, JSON.stringify({ num, nome, ts: Date.now() })), Date.now()).run();
  env._conv = [...(env._conv || []), { num, nome, ts: Date.now() }];
  if (email && env.RESEND_API_KEY) { const r = await convidarPorEmail(env, chave, email, base); if (r.erro) return { ok: true, aviso: "Convidado salvo, mas o e-mail não foi: " + r.erro }; return { ok: true, enviado: true }; }
  return { ok: true };
}
// Tira o convidado da lista e apaga tudo dele (dados, acesso, sessões, links). Só quem foi cadastrado pelo app.
async function removerConvidado(env, num) {
  const chave = chaveNumero(num);
  if (!(env._conv || []).some((c) => chaveNumero(c.num) === chave)) return { erro: "Esse convidado está em NUMEROS_PERMITIDOS: tire de lá, no Cloudflare." };
  await apagarPessoa(env, { k: "estado:" + chave, amigo: true, chave });
  await env.DB.prepare("DELETE FROM dados WHERE k IN (?, ?)").bind("conv:" + chave, "bloq:" + chave).run();
  env._conv = env._conv.filter((c) => chaveNumero(c.num) !== chave);
  return { ok: true };
}
// Quem é, a partir da chave do número (DDD + 8 dígitos). null se o número não está mais permitido.
export function quemPelaChave(env, chave) {
  const permitidos = permitidosDe(env);
  if (!chave || !permitidos.some((n) => chaveNumero(n) === chave)) return null;
  const amigo = chave !== chaveNumero(env.DONO || permitidos[0]);
  return { k: amigo ? "estado:" + chave : "estado", amigo, chave };
}

async function tratarWhatsApp(corpo, env, base = "") {
  await prepararBanco(env);
  const permitidos = permitidosDe(env);
  for (const entrada of corpo.entry || []) {
    for (const mudanca of entrada.changes || []) {
      const valor = mudanca.value || {};
      for (const msg of valor.messages || []) {
        // Celular do Brasil: a Meta às vezes manda o número sem o 9 depois do DDD,
        // e você pode ter cadastrado com ou sem 55, com ou sem o 9. Comparamos só DDD + 8 dígitos.
        const de = permitidos.some((n) => chaveNumero(n) === chaveNumero(msg.from)) ? destinos(msg.from) : null;
        if (!de) {
          const n = String(msg.from || "");
          console.log(`Número não permitido, ignorado: termina em ${n.slice(-4)} (${n.length} dígitos). Confira NUMEROS_PERMITIDOS.`);
          continue;
        }
        // O dono (DONO, ou o primeiro de NUMEROS_PERMITIDOS) usa os dados do app.
        // Cada amigo tem os próprios dados, separados, só pelo WhatsApp.
        const quem = quemPelaChave(env, chaveNumero(msg.from));
        if (quem.amigo && !/^apagar meus dados[.!]?$/i.test(String(msg.text?.body || "").trim()) && (await convidadoBloqueado(env, quem.chave))) { console.log(`Convidado bloqueado, ignorado: termina em ${quem.chave.slice(-4)}`); continue; }
        quem.base = base; quem.de = String(msg.from || "").replace(/\D/g, "");
        await marcaZap(env, "zap:recebida", msg.type);
        console.log("Mensagem recebida do WhatsApp:", msg.type, quem.amigo ? `(amigo, termina em ${quem.chave.slice(-4)})` : "(dono)");
        if (!(await primeiraVez(env, msg.id))) continue; // a Meta às vezes repete a mesma mensagem
        await responderWhatsApp(msg, de, valor.metadata?.phone_number_id || env.PHONE_NUMBER_ID, env, quem);
      }
    }
  }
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
export function destinos(de) {
  const d = String(de || "").replace(/\D/g, "");
  const lista = [];
  if (/^55\d{10}$/.test(d)) lista.push(d.slice(0, 4) + "9" + d.slice(4));
  lista.push(d);
  return { lista };
}

async function responderWhatsApp(msg, de, phoneId, env, quem = { k: "estado", amigo: false }) {
  // Mais de 40 mensagens por minuto (ou LIMITE_MINUTO): segura o excesso por 1 minuto, avisa a pessoa uma vez e o dono (protege o crédito da IA)
  const maxMin = Number(env.LIMITE_MINUTO) || 40;
  const nMin = env.DB ? await ritmo(env, "zap:" + quem.k, maxMin) : 0;
  if (nMin > maxMin) {
    if (nMin === maxMin + 1) await enviar(de, "Recebi muitas mensagens em seguida. Espera 1 minutinho e me manda de novo o que ficou faltando, que eu respondo tudo.", phoneId, env);
    return;
  }
  await marcarLidaDigitando(msg.id, phoneId, env);
  const texto = msg.type === "text" ? (msg.text?.body || "").trim() : "";

  if (/^\/?uso$/i.test(texto)) {
    const msgUso = quem.amigo
      ? `Hoje você usou a IA ${await usoHoje(env, quem)} de ${limiteAmigo(env)} vezes. Comandos simples como "gastei 20 no uber" não contam.`
      : `Hoje usei a IA ${await usoHoje(env)} de ${limite(env)} vezes. Comandos simples e áudios não contam.`;
    return enviar(de, msgUso, phoneId, env);
  }
  if (/^\/?(entrar|login|acessar o app|entrar no app)[.!]?$/i.test(texto) && quem.chave) {
    const t = await criarConvite(env, quem.chave);
    const link = `${(env.APP_URL || APP_PADRAO).replace(/#.*$/, "")}#convite=${t}&s=${encodeURIComponent(quem.base || "")}`;
    return enviar(de, `Toque no link para entrar no app do Torvy. Ele vale 15 minutos e funciona uma vez só, então não repasse:\n${link}`, phoneId, env);
  }
  // Código de aparelho novo pelo WhatsApp: quem está na tela "Confirme este aparelho" manda "código" e recebe um novo
  // (resolve quando o código não chegou porque a pessoa não falava com o Torvy havia mais de 24 horas)
  if (/^\/?(c[óo]digo|codigo|c[óo]digo do aparelho|mandar c[óo]digo)[.!?]?$/i.test(texto) && quem.chave) {
    const r = await reenviarCodigo(env, quem.amigo ? quem.chave : "dono");
    return enviar(de, r ? `🔐 Código para liberar o aparelho novo (${r.lugar}): *${r.cod}*\nVale ${r.min} minutos. Se não foi você, não passe para ninguém e mande *senha nova*.` : "Nenhum aparelho está esperando código agora. Entre no app com usuário e senha e, se aparecer \"Confirme este aparelho\", mande *código* aqui de novo.", phoneId, env);
  }
  // Senha nova pelo WhatsApp (o número é da própria pessoa): também destrava a conta depois de 3 senhas erradas
  if (/^\/?(senha nova|nova senha|esqueci (a|minha) senha|destravar( (a )?conta)?|recuperar (a )?senha)[.!?]?$/i.test(texto) && quem.chave) {
    const conta = quem.amigo ? quem.chave : "dono";
    if (conta === "dono" ? !env.USUARIO : !(await acessoDe(env, conta))) return enviar(de, conta === "dono" ? "Falta o USUARIO no Cloudflare." : "Você ainda não tem usuário e senha. Mande *entrar* para entrar pelo link e crie em Ajustes > Segurança.", phoneId, env);
    const t = await criarTokenEmail(env, conta, "zap");
    return enviar(de, `Toque no link para criar uma senha nova no Torvy. Ele vale 15 minutos e funciona uma vez só, então não repasse:\n${linkApp(env, "zap", t, quem.base || "")}\n\nCom a senha nova, a conta destrava, os outros aparelhos saem e este passa a ser o principal.`, phoneId, env);
  }
  if (/^(calend[áa]rio|link da agenda|agenda no (celular|calend[áa]rio|google))[.!?]?$/i.test(texto) && quem.base) {
    const t = await novoLink(env, "ics", quem.k);
    return enviar(de, `Seu link pessoal da agenda (não repasse):\n${quem.base}/agenda.ics?t=${t}\n\niPhone: Ajustes > Calendário > Contas > Adicionar conta > Outra > Adicionar calendário assinado, e cole o link.\nGoogle Agenda (no computador): Outras agendas > + > Do URL, e cole o link.\nPedir de novo troca o link e o antigo para de funcionar.`, phoneId, env);
  }
  if (/^(atalho|siri|atalho da siri)[.!?]?$/i.test(texto) && quem.base) {
    const t = await novoLink(env, "atalho", quem.k);
    return enviar(de, `Link do seu atalho da Siri (não repasse):\n${quem.base}/atalho?t=${t}\n\nNo app Atalhos do iPhone: novo atalho > Ditar texto > Obter conteúdo do URL (cole o link, Método POST, Corpo da solicitação: Arquivo, com o Texto ditado) > Falar texto. Dê o nome "Torvy". Depois é só dizer "E aí Siri, Torvy". O passo a passo com imagens está no app, em Plugins.`, phoneId, env);
  }
  if (!quem.amigo && /^\/?(alertas|alertas de seguran[çc]a|seguran[çc]a)[.!?]?$/i.test(texto)) {
    const l = await alertasRecentes(env, 8);
    return enviar(de, l.length ? "🔒 *Últimos alertas de segurança*\n" + l.map((a) => "- " + new Date(a.ts - 3 * 3600000).toISOString().slice(5, 16).replace("T", " ") + ": " + a.texto).join("\n") : "🔒 Nenhum alerta de segurança. Tudo tranquilo.", phoneId, env);
  }
  if (!quem.amigo && /^\/?(diagn[óo]stico|status da ia|teste da ia)[.!?]?$/i.test(texto)) {
    return enviar(de, await diagnostico(env), phoneId, env);
  }
  // Dono: ver e bloquear convidados pelo WhatsApp
  if (!quem.amigo && /^convidados\??$/i.test(texto)) {
    const l = await listaConvidados(env);
    return enviar(de, l.length ? "Convidados:\n" + l.map((c) => `• final ${c.final}: ${c.bloqueado ? "bloqueado" : "liberado"}${c.ultimo ? ", último uso " + new Date(c.ultimo - 3 * 3600000).toISOString().slice(0, 10).split("-").reverse().join("/") : ", ainda não usou"}`).join("\n") + '\n\nPara bloquear: *bloquear* e o número. Para liberar: *desbloquear* e o número.' : "Você ainda não tem convidados. Para liberar alguém, coloque o número em NUMEROS_PERMITIDOS no Cloudflare.", phoneId, env);
  }
  const mb = !quem.amigo && texto.match(/^(des)?bloquear\s+([\d\s()+-]{8,20})$/i);
  if (mb) {
    const r = await bloquearConvidado(env, mb[2], !mb[1]);
    return enviar(de, r.erro || (mb[1] ? "Convidado liberado de novo." : "Convidado bloqueado. Ele saiu de todos os aparelhos e o Torvy não responde mais a ele. Os dados dele ficam guardados até ele pedir para apagar ou você desbloquear."), phoneId, env);
  }
  // Pushover: "pushover" e a chave de usuário (30 letras e números do app Pushover) liga o alerta forte neste número
  const mpo = texto.match(/^pushover\s+([A-Za-z0-9]{30})$/i) || (/^pushover( desligar| sair)?$/i.test(texto) ? [texto] : null);
  if (mpo) {
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const { S, u } = await lerEstado(env, quem.k); S.cfg = S.cfg || {};
      if (mpo[1]) S.cfg.pushover = mpo[1]; else if (/desligar|sair/i.test(texto)) delete S.cfg.pushover;
      else return enviar(de, S.cfg.pushover ? "Pushover ligado neste número. Para testar, use Plugins > Lembretes > Testar no app. Para desligar: *pushover desligar*." : "Para alertas fortes no celular (tocam com o app fechado): instale o app Pushover (iPhone ou Android), copie a sua User Key e mande aqui: *pushover* e a chave.", phoneId, env);
      if (await gravar(env, S, u, quem.k)) {
        if (!mpo[1]) return enviar(de, "Pushover desligado.", phoneId, env);
        const r = await enviarPushover(env, mpo[1], "Torvy", "Pronto! Os alertas do Torvy vão tocar aqui.");
        return enviar(de, r === "ok" ? "🔔 Pushover ligado. Mandei um alerta de teste para o seu celular." : r === "sem PUSHOVER_TOKEN" ? "Guardei a sua chave. Falta o dono colocar o PUSHOVER_TOKEN no Cloudflare para os alertas saírem." : "Guardei a chave, mas o Pushover respondeu: " + r + ". Confira se copiou a User Key inteira.", phoneId, env);
      }
    }
    return enviar(de, "Não consegui salvar agora. Tenta de novo em um minuto?", phoneId, env);
  }
  // Relatório diário no WhatsApp no horário que a pessoa escolher
  const cr = msg.type === "text" ? configRelatorio(texto) : null;
  if (cr) {
    if (cr.falta) return enviar(de, "Que horas você quer o relatório diário? Ex.: *relatório todo dia às 7h* (resumo de ontem) ou *relatório diário 20h da semana*.", phoneId, env);
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const { S, u } = await lerEstado(env, quem.k); S.cfg = S.cfg || {};
      S.cfg.relZap = cr.off ? { ...(S.cfg.relZap || {}), on: false } : { h: cr.h, tipo: cr.tipo, on: true };
      if (await gravar(env, S, u, quem.k)) {
        await marcarDespertador(env, S, quem.base || "").catch(() => {});
        return enviar(de, cr.off ? "Relatório diário desligado. Quando quiser de volta: *relatório todo dia às 7h*." : `📊 Combinado: todo dia às ${cr.h} eu mando o seu relatório (${NOME_PER[cr.tipo]}), com a parte de cada especialista. Para mudar, é só mandar outro horário.`, phoneId, env);
      }
    }
    return enviar(de, "Não consegui salvar agora. Tenta de novo em um minuto?", phoneId, env);
  }
  // Relatório na hora, em Word: cada especialista entrega o seu
  const pr = msg.type === "text" && texto.length <= 80 ? pedidoRelatorio(texto) : null;
  if (pr) {
    if (!pr.deps) return enviar(de, "📊 Qual relatório você quer? Cada especialista entrega o seu, em Word:\n" + especialistas() + "\n- *relatório completo*: os quatro juntos\n\nDá para pedir o período: \"relatório de finanças da semana\", \"relatório da dieta de hoje\". E para receber todo dia: \"relatório todo dia às 7h\".", phoneId, env);
    const { S } = await lerEstado(env, quem.k);
    const { fichas, arquivo, nome } = fazerRelatorio(S, pr.deps, pr.tipo);
    const r = await mandarDocumento(env, de, phoneId, arquivo, nome, legendaDe(fichas), buscar);
    return r === "ok" ? undefined : enviar(de, legendaDe(fichas) + "\n\n(Não consegui anexar o arquivo agora: " + r + ". Ele também está no app, em Exportar.)", phoneId, env);
  }
  if (quem.amigo && /^apagar meus dados[.!]?$/i.test(texto)) {
    await apagarPessoa(env, quem);
    return enviar(de, "Pronto, apaguei tudo o que você tinha mandado aqui. Se escrever de novo, começa do zero.", phoneId, env);
  }

  let entrada;
  if (msg.type === "text") {
    if (!texto) return;
    entrada = { texto, rotulo: texto };
  } else if (msg.type === "audio") {
    const falado = await transcrever(msg.audio?.id, env);
    if (!falado) return enviar(de, "Não consegui entender esse áudio. 🙉 Pode tentar de novo, mais perto do microfone, ou escrever?", phoneId, env);
    entrada = { texto: falado, rotulo: "🎤 " + falado, audio: true };
  } else if (msg.type === "image" || (msg.type === "document" && /^image\//.test(msg.document?.mime_type || ""))) {
    const midia = msg.image || msg.document;
    if (/heic|heif/i.test(midia.mime_type || "") || /\.(heic|heif)$/i.test(midia.filename || "")) return enviar(de, "Essa foto veio no formato HEIC do iPhone, que eu não abro como arquivo. Mande pelo botão de foto (📷 ou Galeria) do WhatsApp, que ele converte sozinho, e eu leio na hora.", phoneId, env);
    await enviar(de, "📷 Recebi. Lendo a imagem inteira…", phoneId, env);
    const arq = await baixarMidia(midia.id, env);
    const tipo = arq?.tipo.split(";")[0];
    if (!arq) return enviar(de, "Não consegui baixar essa imagem do WhatsApp. Tenta mandar de novo?", phoneId, env);
    if (arq.bytes.byteLength > 5 * 1024 * 1024) return enviar(de, "Essa imagem passou de 5 MB, o limite para eu ler. Mande pelo botão de foto do WhatsApp (ele diminui sozinho) ou um print da parte importante.", phoneId, env);
    if (!["image/jpeg", "image/png", "image/gif", "image/webp"].includes(tipo)) return enviar(de, "Esse formato de imagem eu não abro (" + (tipo || "desconhecido") + "). Mande como foto (JPG ou PNG) que eu leio na hora.", phoneId, env);
    entrada = { texto: midia.caption || "", imagem: { tipo, base64: base64(arq.bytes) }, rotulo: "📷 Foto" + (midia.caption ? ": " + midia.caption : "") };
  } else if (msg.type === "document") {
    // Arquivos: PDF vai para a IA ler; Word, Excel, PowerPoint e LibreOffice viram texto aqui; CSV, OFX e texto também; áudio é transcrito
    const d = msg.document || {}, nome = String(d.filename || "arquivo"), mime = String(d.mime_type || "").split(";")[0];
    const ehPdf = mime === "application/pdf" || /\.pdf$/i.test(nome), ehTexto = /^text\//.test(mime) || /\.(csv|ofx|qfx|txt|tsv|json|xml|md|html?)$/i.test(nome);
    const ehOffice = EXT_OFFICE.test(nome) || /officedocument|opendocument/.test(mime), ehAudio = /^audio\//.test(mime) || EXT_AUDIO.test(nome);
    if (/\.(doc|xls|ppt)$/i.test(nome)) return enviar(de, "Esse é o formato antigo do Office (." + nome.split(".").pop() + "). Abra e salve como ." + nome.split(".").pop() + "x (ou PDF) e mande de novo, que eu leio inteiro.", phoneId, env);
    if (/^video\//.test(mime) || /\.(mp4|mov|avi|mkv)$/i.test(nome)) return enviar(de, "Vídeo eu ainda não assisto. Se tiver algo importante nele, me manda por áudio, print ou texto.", phoneId, env);
    if (!ehPdf && !ehTexto && !ehOffice && !ehAudio) return enviar(de, "Esse tipo de arquivo (" + (nome.split(".").pop() || mime) + ") eu ainda não leio. Leio foto, print, PDF, Word, Excel, PowerPoint, CSV, OFX, texto e áudio.", phoneId, env);
    if (!ehAudio) await enviar(de, "📄 Recebi " + nome + ". Lendo o arquivo inteiro…", phoneId, env);
    const arq = await baixarMidia(d.id, env);
    if (!arq || arq.bytes.byteLength > 15 * 1024 * 1024) return enviar(de, "Não consegui baixar esse arquivo (o limite é 15 MB). Tenta mandar de novo?", phoneId, env);
    if (ehAudio) {
      const falado = await transcreverBase64(base64(arq.bytes), env);
      if (!falado) return enviar(de, "Não consegui entender esse áudio. Pode mandar de novo ou escrever?", phoneId, env);
      entrada = { texto: falado, rotulo: "🎤 " + falado, audio: true };
      const resposta = await processar(env, entrada, quem);
      for (const parte of partir(resposta)) await enviar(de, parte, phoneId, env);
      return;
    }
    const pedidoArq = (d.caption ? d.caption + "\n" : "") + `(Arquivo "${nome}". Leia o arquivo inteiro e faça o que a pessoa pediu; se ela não disse, registre o que fizer sentido: extrato ou fatura viram gastos e entradas com a data de cada um, boleto vira conta a pagar no dia do vencimento, cardápio ou treino vira nota com o plano. Fatura de cartão: cada compra vira gasto com cartao (o nome do cartão da fatura); compra parcelada (ex.: "PARC 02/10" ou "02/10") vira UM gasto com valor_parcela, parcelas = total de parcelas e parcela_atual = a parcela desta fatura: o app cria as próximas sozinho. Comece a resposta com "Li no arquivo:" e diga em uma frase o que encontrou e quanto vem nas próximas faturas.)`;
    const assunto = (d.caption || "") + " " + nome; // quem responde é decidido pelo que a pessoa escreveu e pelo nome do arquivo, não pela instrução acima
    if (ehPdf) entrada = { texto: pedidoArq, pdf: base64(arq.bytes), rotulo: "📄 " + nome, assunto };
    else if (ehOffice) {
      let txt = ""; try { txt = await textoOffice(arq.bytes, /\.\w+$/.test(nome) ? nome : nome + (/sheet/.test(mime) ? ".xlsx" : /presentation/.test(mime) ? ".pptx" : ".docx")); } catch (e) { console.error("office", e?.message); }
      if (!txt) return enviar(de, "Abri o arquivo mas não achei texto dentro (pode estar vazio, protegido por senha ou só com imagens). Se for imagem, mande como foto ou PDF.", phoneId, env);
      entrada = { texto: pedidoArq + "\nConteúdo do arquivo:\n" + txt.slice(0, 30000) + (txt.length > 30000 ? "\n(arquivo cortado: só o começo foi lido)" : ""), rotulo: "📄 " + nome, arquivo: true, assunto };
    } else {
      let txt = new TextDecoder("utf-8").decode(arq.bytes); if (txt.includes("\uFFFD")) txt = new TextDecoder("latin1").decode(arq.bytes);
      entrada = { texto: pedidoArq + "\nConteúdo do arquivo:\n" + txt.slice(0, 30000) + (txt.length > 30000 ? "\n(arquivo cortado: só o começo foi lido)" : ""), rotulo: "📄 " + nome, arquivo: true, assunto };
    }
  } else if (msg.type === "video") {
    return enviar(de, "Vídeo eu ainda não assisto. Se tiver algo importante nele, me manda por áudio, print ou texto.", phoneId, env);
  } else if (msg.type === "location") {
    const l = msg.location || {}; entrada = { texto: `Anote como nota: localização ${l.name ? l.name + ", " : ""}${l.address ? l.address + ", " : ""}https://maps.google.com/?q=${l.latitude},${l.longitude}`, rotulo: "📍 Localização" };
  } else if (msg.type === "contacts") {
    const c = (msg.contacts || [])[0] || {}; entrada = { texto: `Anote como nota o contato: ${c.name?.formatted_name || "sem nome"}, ${(c.phones || []).map((p) => p.phone).join(", ")}`, rotulo: "👤 Contato" };
  } else if (msg.type === "sticker" || msg.type === "reaction") {
    return;
  } else {
    return enviar(de, "Por enquanto eu entendo texto, áudio, fotos e arquivos em PDF, CSV, OFX ou texto. 🙂", phoneId, env);
  }

  const resposta = await processar(env, entrada, quem);
  for (const parte of partir(resposta)) await enviar(de, parte, phoneId, env);
}

// Lê os dados, aplica a mensagem e grava. Se o app gravou no meio do caminho, tenta de novo.
async function processar(env, entrada, quem = { k: "estado", amigo: false }) {
  let ia = null;
  for (let tentativa = 0; tentativa < 4; tentativa++) {
    const { S, u } = await lerEstado(env, quem.k);
    const novoAmigo = quem.amigo && u === 0;
    const T = torvy(S);
    const via = entrada.via || "whatsapp";
    S.chat.push({ w: "eu", x: entrada.rotulo, ts: Date.now(), via });
    if (via === "whatsapp") { S.zapUlt = Date.now(); if (quem.de) S.zapDe = quem.de; } // janela de 24 horas do WhatsApp para os lembretes
    // Regra rápida (sem IA) só para texto curto com um pedido só. Áudio, foto e mensagens
    // com vários pedidos vão para a IA, que separa cada pedido em uma ação.
    let r = entrada.imagem || entrada.pdf || entrada.arquivo || entrada.audio || variosPedidos(entrada.texto) ? null : T.interpretar(entrada.texto);
    const assunto = entrada.assunto ?? entrada.texto;
    let dep = departamento(assunto);
    if (r === null) {
      if (!ia) ia = await pensar(env, S, entrada, quem);
      const feitas = T.aplicarPorDep(ia.acoes), deps = new Set(feitas.map((f) => f.dep).filter(Boolean));
      dep = ia.erro ? null : deps.size > 1 ? null : departamento(assunto, ia.acoes);
      r = juntarResposta(ia.resposta, feitas, { acoes: ia.acoes.length, midia: !!(entrada.imagem || entrada.pdf || entrada.arquivo) });
      if (!S.perfil.pulou && /\?\s*$/.test(ia.resposta || "")) S.perfil.perg = (S.perfil.perg || 0) + 1;
    }
    if (novoAmigo) r = BOAS_VINDAS_AMIGO + "\n\n" + r;
    else r = assinatura(dep) + r;
    S.chat.push({ w: "bot", x: r, ts: Date.now(), via, ...(dep ? { dep } : {}) });
    S.chat = S.chat.slice(-MAX_CHAT);
    if (await gravar(env, S, u, quem.k)) { await marcarDespertador(env, S, quem.base || "").catch(() => {}); return r; }
  }
  return "Não consegui salvar agora. Tenta de novo em um minuto?";
}

const PEDIDOS = /\b(gastei|paguei|comprei|recebi|ganhei|vendi|faturei|agend\w*|marc[ao]\w*|marque|desmarc\w*|tarefa|comi|almocei|jantei|lanchei|tomei|anot\w*|nota|lembr\w*|fiz|treinei|conta|projeto|empresa|meta)\b/gi;
function variosPedidos(t) {
  t = String(t || "");
  return (t.match(PEDIDOS) || []).length >= 2 || t.length > 90;
}

// Junta a frase da IA com as confirmações de cada ação. As confirmações vêm do que foi gravado de verdade,
// então a frase da IA não pode dizer "anotei" por conta própria: essas frases saem quando há ações.
const AFIRMA = /\b(registrad[oa]s?|registrei|anotad[oa]s?|anotei|agendad[oa]s?|agendei|cri(?:ei|ad[oa]s?)|salv(?:ei|[oa])|feito|lan[çc]ad[oa]|lancei|marcad[oa]|marquei|guardad[oa]|guardei|cadastrad[oa]|cadastrei|pronto)\b/i;
export function limparResposta(resposta, temAcoes, midia) {
  let r = String(resposta || "").trim(); if (!r || !temAcoes) return r;
  const frases = r.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter(Boolean);
  return frases.filter((f) => (midia && /^li\b|^vi\b|^no (print|comprovante|arquivo|pdf)/i.test(f)) || /\?\s*$/.test(f) || /pr[óo]ximo passo/i.test(f) || !AFIRMA.test(f)).join(" ").slice(0, 700);
}
// feitas: [{dep, txt}] ou textos. Vários departamentos: cada responsável assina a sua parte.
export function juntarResposta(resposta, feitas, { acoes = 0, midia = false } = {}) {
  const l = (feitas || []).map((f) => (typeof f === "string" ? { dep: null, txt: f } : f)).filter((f) => f && f.txt);
  const frase = limparResposta(resposta, acoes > 0 || l.length > 0, midia);
  const deps = [...new Set(l.map((f) => f.dep).filter(Boolean))];
  let lista;
  if (deps.length > 1) {
    const grupos = [...deps, null].map((d) => ({ d, itens: l.filter((f) => f.dep === d) })).filter((g) => g.itens.length);
    lista = grupos.map((g) => (g.d ? assinatura(g.d) : "") + g.itens.map((f) => f.txt).join("\n\n")).join("\n\n");
  } else lista = l.length > 1 ? l.map((f, i) => `${i + 1}. ${f.txt}`).join("\n\n") : l.map((f) => f.txt).join("");
  if (acoes > 0 && !l.length && !frase) lista = "Não consegui registrar: faltou alguma informação (valor, data ou o que foi). Pode mandar de novo com mais detalhes?";
  const partes = midia ? [frase, lista] : [lista, frase];
  return partes.filter(Boolean).join("\n\n") || "Não entendi. Escreva *ajuda* para ver exemplos.";
}

const DICA_AUDIO = "Conversa em português do Brasil com o Torvy, sobre reais, Pix, academia, treino, dieta, proteína, calorias, agenda, tarefa, projeto e rotina.";
// Áudio vira texto com o Whisper do Cloudflare (grátis até ~200 minutos por dia)
async function transcrever(mediaId, env) {
  if (!mediaId || !env.AI) return "";
  const arq = await baixarMidia(mediaId, env);
  if (!arq || arq.bytes.byteLength > 20 * 1024 * 1024) return "";
  return transcreverBase64(base64(arq.bytes), env);
}
async function transcreverBase64(audio, env) {
  if (!audio || !env.AI) return "";
  try {
    // A dica com palavras comuns do Torvy ajuda o Whisper a acertar nomes, valores e pontuação
    let r = await env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio, language: "pt", vad_filter: true, initial_prompt: DICA_AUDIO })
      .catch(() => env.AI.run("@cf/openai/whisper-large-v3-turbo", { audio, language: "pt" }));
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
// Tempo total: o WhatsApp roda depois da resposta ao Meta e o Cloudflare dá cerca de 30 segundos para isso
const TEMPO_IA = 26000;

async function pensar(env, S, { texto, imagem, audio, pdf }, quem = { amigo: false }) {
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
  const conversa = S.chat.slice(-13, -1)
    .map((c) => (c.w === "eu" ? "Usuário: " : "Torvy: ") + String(c.x).slice(0, 600)).join("\n");
  const origem = audio ? "\n(A mensagem nova veio de um ÁUDIO transcrito automaticamente: pode ter palavras trocadas ou sem pontuação. Entenda pelo sentido e trate todos os pedidos.)" : "";
  const pedido = limpo(`Contexto: ${T.contexto()}\n\nConversa recente:\n${conversa || "(nenhuma)"}\n\nMensagem nova: """${texto || "(sem texto)"}"""${origem}`);
  const content = imagem
    ? [{ type: "image", source: { type: "base64", media_type: imagem.tipo, data: imagem.base64 } },
       { type: "text", text: pedido + "\n(A mensagem nova veio com a foto ou print acima. Leia a imagem inteira, siga a regra de fotos e prints e comece a resposta com \"Li no print:\".)" }]
    : pdf
    ? [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: pdf } },
       { type: "text", text: pedido + "\n(A mensagem nova veio com o PDF acima.)" }]
    : pedido;

  const model = env.MODELO || MODELO_PADRAO;
  // 1ª tentativa: resposta no formato fixo (JSON garantido pela API)
  const principal = {
    model,
    max_tokens: 8000,
    system: SISTEMA,
    cache_control: { type: "ephemeral" },
    output_config: { effort: "low", format: FORMATO },
    messages: [{ role: "user", content }],
  };
  // Nos modelos que aceitam: se o modelo recusar por engano, a própria API tenta outro
  if (["claude-opus-5-5", "claude-sonnet-5-5", "claude-fable-5-2", "claude-fable-5-1", "claude-opus-5"].includes(model)) {
    principal.betas = ["server-side-fallback-2026-07-01"];
    principal.fallbacks = "default";
  }
  // 2ª tentativa, se a 1ª falhar por qualquer motivo que não seja chave, crédito ou excesso de uso:
  // modelo padrão, sem o formato fixo, pedindo o mesmo JSON no texto
  const reserva = {
    model: MODELO_PADRAO,
    max_tokens: 8000,
    system: SISTEMA + "\n\nResponda SOMENTE com um objeto JSON no formato {\"acoes\": [...], \"resposta\": \"...\"}, sem texto antes ou depois.",
    output_config: { effort: "low" },
    messages: [{ role: "user", content }],
  };

  let ultimoErro = null;
  for (const [etapa, params] of [["principal", principal], ["reserva", reserva]]) {
    const resta = TEMPO_IA - (Date.now() - inicio);
    if (resta < 6000) break;
    try {
      // Foto e PDF levam mais tempo para ler: a 1ª tentativa fica com quase todo o tempo
      const midia = !!(imagem || pdf);
      const client = new Anthropic({ apiKey: String(env.ANTHROPIC_API_KEY).trim(), timeout: etapa === "principal" ? (midia ? resta - 1500 : Math.min(13000, resta - 9000)) : resta - 500, maxRetries: 0 });
      const r = await client.beta.messages.create(params);
      await somarUso(env).catch(() => {});
      if (quem.amigo) await somarUso(env, quem).catch(() => {});
      if (r.stop_reason === "refusal") return { acoes: [], resposta: "Desculpa, não posso ajudar com isso." };
      if (r.stop_reason === "max_tokens") return { acoes: [], resposta: "A resposta ficou longa demais. Pode pedir uma parte de cada vez?" };
      const txt = r.content.filter((b) => b.type === "text").map((b) => b.text).join("");
      const out = lerJSON(txt);
      if (!out || typeof out !== "object") {
        if (etapa === "reserva" && txt.trim()) return { acoes: [], resposta: txt.trim() };
        throw new Error("resposta sem JSON");
      }
      return { acoes: Array.isArray(out.acoes) ? out.acoes : [], resposta: String(out.resposta || "").trim() };
    } catch (e) {
      ultimoErro = e;
      console.error("erro na IA (" + etapa + ")", codigoErro(e), e?.message);
      await guardarErroIA(env, e, etapa, params.model);
      if (e instanceof Anthropic.AuthenticationError) return { acoes: [], resposta: "A chave da IA está errada ou foi apagada. Confira ANTHROPIC_API_KEY no Cloudflare.", erro: true };
      if (e instanceof Anthropic.RateLimitError) return { acoes: [], resposta: "Muitas perguntas seguidas. Espera um minutinho e manda de novo.", erro: true };
      if (e instanceof Anthropic.BadRequestError && /credit|balance/i.test(e.message)) return { acoes: [], resposta: "O crédito da IA acabou. Dá para recarregar em console.anthropic.com, em Billing.", erro: true };
    }
  }
  const cod = codigoErro(ultimoErro);
  if (imagem && (cod === "tempo" || cod === "formato")) return { acoes: [], resposta: "Demorei demais para ler essa imagem e parei para não travar. Mande de novo um print só da parte importante (recortado), que eu leio mais rápido.", erro: true };
  if (pdf && (cod === "tempo" || cod === "formato")) return { acoes: [], resposta: "Esse PDF é grande e não deu tempo de ler tudo de uma vez. Para extrato e fatura, o jeito mais rápido é pelo app: Finanças > Importar extrato do banco > Escolher arquivo (lê na hora e já coloca as parcelas nos próximos meses). Ou me mande só a página com as compras.", erro: true };
  return { acoes: [], resposta: `Tive um problema para pensar agora (código ${cod}). Tenta de novo em um minuto? Se repetir, escreva *diagnóstico* que eu mostro o motivo.`, erro: true };
}

// "diagnóstico": mostra ao dono se a IA e o áudio estão funcionando, sem mostrar chave nenhuma
async function diagnostico(env) {
  const linhas = [];
  const k = String(env.ANTHROPIC_API_KEY || "");
  linhas.push("Chave da IA: " + (!k ? "FALTA (coloque ANTHROPIC_API_KEY no Cloudflare)" : /^sk-ant-/.test(k.trim()) ? (k !== k.trim() ? "tem espaço sobrando no começo ou no fim, apague e cole de novo" : "colocada") : "não parece uma chave da Anthropic (deve começar com sk-ant-)"));
  linhas.push("Modelo: " + (env.MODELO || MODELO_PADRAO) + (env.MODELO ? " (definido em MODELO)" : " (padrão)"));
  linhas.push("Áudio (Workers AI): " + (env.AI ? "ligado" : "FALTA a ligação AI no Worker"));
  try {
    const { S } = await lerEstado(env, "estado"), st = await statusAvisos(env, "estado", S);
    linhas.push(...textoAgendador(await batimentos(env), Date.now()).filter(Boolean));
    linhas.push("Último aviso: " + (st.ultimo ? `${hBr(st.ultimo.ts)}, WhatsApp ${st.ultimo.zap}, notificação ${st.ultimo.push}` : "nenhum ainda") + (st.modelo ? " · modelo fora das 24 h: ligado" : ""));
  } catch (e) { linhas.push("Agendador: não deu para ler (" + String(e?.message || e).slice(0, 80) + ")"); }
  const e = await env.DB.prepare("SELECT v FROM dados WHERE k = 'ia:erro'").first().catch(() => null);
  if (e) {
    try { const x = JSON.parse(e.v); linhas.push(`Último erro da IA: ${new Date(x.ts - 3 * 3600000).toISOString().slice(0, 16).replace("T", " ")} (Brasília), código ${x.cod}${x.tipo ? ", " + x.tipo : ""}: ${x.msg}`); } catch { /* ignora */ }
  } else linhas.push("Último erro da IA: nenhum guardado");
  if (k) {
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
  await env.DB.prepare("DELETE FROM dados WHERE k IN (?, ?, ?, ?)").bind(quem.k, "push:" + quem.k, "pluggy:" + quem.k, "aviso:" + quem.k).run();
  await env.DB.prepare("DELETE FROM dados WHERE (k >= 'sessao:' AND k < 'sessao;') AND (v = ? OR v LIKE ?)").bind(chave, chave + "|%").run();
  if (quem.amigo) {
    const a = await acessoDe(env, quem.chave).catch(() => null);
    await env.DB.prepare("DELETE FROM dados WHERE k IN (?, ?, ?, ?, ?)").bind("acesso:" + quem.chave, "login:" + (a?.u || ""), "convmail:" + quem.chave, "esq:" + quem.chave, "disp:" + quem.chave).run();
    if (a?.u) await destravarConta(env, await chaveUsuario(a.u));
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
    L.push("BEGIN:VEVENT", "UID:" + e.id + "@torvy", "DTSTAMP:" + st, "DTSTART;TZID=America/Sao_Paulo:" + ini, "DTEND;TZID=America/Sao_Paulo:" + (fim > ini ? fim : ini), "SUMMARY:" + esc(e.t), ...alarmes(e.t, [antes, 0]), "END:VEVENT");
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
    if (c.pagos?.[mk] || !parcelaOk(c, mk)) continue;
    const dd = d.replace(/-/g, ""), prox = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10) + 1)).toISOString().slice(0, 10).replace(/-/g, "");
    L.push("BEGIN:VEVENT", "UID:conta-" + c.id + "-" + mk + "@torvy", "DTSTAMP:" + st, "DTSTART;VALUE=DATE:" + dd, "DTEND;VALUE=DATE:" + prox, "SUMMARY:" + esc("Vence: " + c.n + " R$ " + Number(c.val).toFixed(2).replace(".", ",")), "END:VEVENT");
  }
  L.push("END:VCALENDAR");
  return dobrar(L);
}

// ---------------- lembretes (Cron Trigger a cada minuto; a cada 5 também funciona, com até 5 min de atraso) ----------------
export const contatoVapid = (env, url) => env.APP_URL || (url ? url.origin : APP_PADRAO);
const TXT_TIPO = { refeicao: "🍽️", agua: "💧", suplemento: "💊", remedio: "💊", outro: "⏰" };
function numeroDe(env, k, S) {
  if (S.zapDe) return S.zapDe;
  const permitidos = permitidosDe(env);
  if (k === "estado") return env.DONO ? String(env.DONO).replace(/\D/g, "") : permitidos[0];
  return permitidos.find((n) => chaveNumero(n) === k.slice(7)) || null;
}
// Devolve a lista do que vence agora (e marca para não repetir). "agoraMs" permite testar.
export function vencidos(S, agoraMs = Date.now()) {
  const n = new Date(agoraMs - 3 * 3600000), dia = n.toISOString().slice(0, 10), dow = n.getUTCDay();
  const min = n.getUTCHours() * 60 + n.getUTCMinutes(), hm = (x) => { const [a, b] = String(x || "").split(":").map(Number); return a * 60 + (b || 0); };
  const noPrazo = (alvo) => alvo <= min && min - alvo < 15; // tolera atraso do cron
  const cfg = S.cfg || {}, notif = cfg.notif || {}, tipos = notif.tipos || {}, out = [];
  if (notif.ligado === false) return out;
  for (const x of S.lembretes || []) {
    if (x.on === false || tipos[x.tipo || "outro"] === false) continue;
    const hoje = x.dias?.length ? x.dias.includes(dow) : x.d === dia;
    const marca = dia + " " + x.h;
    if (hoje && noPrazo(hm(x.h)) && x.ult !== marca) { x.ult = marca; if (!x.dias?.length) x.on = false; out.push((TXT_TIPO[x.tipo] || "⏰") + " Lembrete: " + x.t); }
  }
  // Compromissos: um aviso antes (30 min, ou o que a pessoa escolher) e outro na hora.
  // Marcado pouco antes da hora (ex.: teste para daqui a 5 min), o aviso "antes" sai na hora seguinte do agendador.
  const antes = Math.min(240, Math.max(0, Number.isFinite(+notif.antes) ? +notif.antes : 30));
  if (tipos.agenda !== false) for (const e of S.ev || []) {
    if (e.d !== dia || !/^\d{1,2}:\d{2}$/.test(String(e.h || ""))) continue;
    const alvo = hm(e.h);
    if (e.avh !== dia && noPrazo(alvo)) { e.avh = dia; e.av = dia; out.push(`📅 Agora: ${e.t}, às ${e.h}.`); continue; }
    if (antes && e.av !== dia && min >= alvo - antes && min < alvo) { e.av = dia; const f = alvo - min; out.push(`📅 Daqui a ${f} minuto${f > 1 ? "s" : ""}: ${e.t}, às ${e.h}.`); }
  }
  if (tipos.contas !== false && S.contasAv !== dia && noPrazo(hm(notif.horaContas || "09:00"))) {
    const mk = dia.slice(0, 7), nd = new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth() + 1, 0)).getUTCDate();
    const l = (S.contas || []).filter((c) => !c.pagos?.[mk] && parcelaOk(c, mk) && Math.min(c.dia, nd) - n.getUTCDate() >= 0 && Math.min(c.dia, nd) - n.getUTCDate() <= 1);
    S.contasAv = dia;
    if (l.length) out.push("💳 " + l.map((c) => `${c.n} de R$ ${Number(c.val).toFixed(2).replace(".", ",")} vence ${Math.min(c.dia, nd) === n.getUTCDate() ? "hoje" : "amanhã"}`).join("; ") + '. Responda "paguei ' + l[0].n.toLowerCase() + '" quando pagar.');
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
      const msgs = vencidos(S, agoraMs);
      if (!msgs.length) { break; }
      const texto = msgs.join("\n");
      S.chat = Array.isArray(S.chat) ? S.chat : [];
      S.chat.push({ w: "bot", x: texto, ts: agoraMs, via: "lembrete" }); S.chat = S.chat.slice(-MAX_CHAT);
      if (!(await gravar(env, S, u, k))) continue;
      await dispararAviso(env, k, S, texto, agoraMs);
      break;
    }
  }
}
// Relatório diário de cada pessoa, no horário que ela escolheu (S.cfg.relZap)
// No plano grátis do Cloudflare cada volta pode chamar só 50 endereços de fora: manda no máximo REL_POR_VOLTA relatórios
// (padrão 12, cada um usa 2 ou 3 chamadas) e marca o despertador para o minuto seguinte continuar com o resto.
async function rodarDiarios(env, agoraMs = Date.now()) {
  const r = await env.DB.prepare("SELECT k FROM dados WHERE k = 'estado' OR (k >= 'estado:' AND k < 'estado;')").all();
  const lim = Math.max(1, +env.REL_POR_VOLTA || 12); let enviados = 0, resta = false;
  for (const { k } of r.results || []) {
    try {
      const { S } = await lerEstado(env, k); if (!S.cfg?.relZap?.h || S.cfg.relZap.on === false) continue;
      if (enviados >= lim) { resta = true; break; }
      const num = numeroDe(env, k, S);
      if (await rodarRelatorioDiario(env, k, S, { janelaAberta, numero: num ? destinos(num) : null, buscar, enviarEmail, emailHtml, dispararAviso, link: (env.APP_URL || APP_PADRAO).replace(/#.*$/, ""), emails: await destinosRelatorio(env, k, S, emailDaConta).catch(() => []) }, agoraMs)) enviados++;
    } catch (e) { console.error("relatório diário", k, e?.message); }
  }
  if (resta) await marcarMinuto(env, "", agoraMs + 60000).catch(() => {});
  return { enviados, resta };
}
// Manda o aviso por todos os canais que a pessoa deixou ligados e guarda o resultado (sem o texto) para o app e o "diagnóstico".
// canal: "auto"/"ambos" = WhatsApp e notificação; "push" = só notificação; "zap" = só WhatsApp.
async function dispararAviso(env, k, S, texto, agoraMs, teste = false) {
  const notif = S.cfg?.notif || {}, canal = notif.canal || "auto";
  const res = { ts: agoraMs, zap: "desligado", push: "desligado", teste: teste || undefined };
  if (notif.zap !== false && canal !== "push") {
    const num = numeroDe(env, k, S);
    if (!num || !env.PHONE_NUMBER_ID || !env.WHATSAPP_TOKEN) res.zap = "sem número";
    else if (janelaAberta(S, agoraMs)) res.zap = await enviar(destinos(num), texto, env.PHONE_NUMBER_ID, env);
    else if (env.TEMPLATE_LEMBRETE) res.zap = await enviarModelo(destinos(num), texto, env);
    else res.zap = "janela fechada";
  }
  if (notif.push !== false && canal !== "zap") {
    const subs = await assinaturas(env, k);
    if (!subs.length) res.push = "nenhum aparelho";
    else {
      const fica = []; let ok = 0;
      for (const sub of subs) { const r = await enviarPush(env, sub, { titulo: teste ? "Torvy · teste" : "Torvy", texto: S.cfg?.curto && !teste ? texto.split("\n")[0] : texto, tag: "lembrete-" + agoraMs, urgente: true }, contatoVapid(env)); if (r === "ok") ok++; if (r !== "sumiu") fica.push(sub); }
      // tira só os que sumiram (desinstalou ou revogou), sem apagar um aparelho que ativou enquanto o aviso saía
      const sumiram = new Set(subs.filter((x) => !fica.includes(x)).map((x) => x.endpoint));
      if (sumiram.size) await mudarAssinaturas(env, k, (l) => l.filter((x) => !sumiram.has(x.endpoint)));
      res.push = ok ? `ok (${ok} aparelho${ok > 1 ? "s" : ""})` : "erro";
    }
  }
  // Pushover (iPhone e Android): toca mesmo com o app fechado e, no modo forte, repete até a pessoa confirmar
  if (S.cfg?.pushover) res.pushover = await enviarPushover(env, S.cfg.pushover, teste ? "Torvy · teste" : "Torvy", texto, !!notif.forte && !teste);
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind("aviso:" + k, JSON.stringify(res), agoraMs).run().catch(() => {});
  return res;
}
// Janela de 24 horas do WhatsApp: depois da última mensagem da pessoa, dá para mandar texto livre (grátis)
const janelaAberta = (S, agoraMs = Date.now()) => !!S.zapUlt && agoraMs - S.zapUlt < 23.75 * 3600000;
// Fora da janela, o WhatsApp só aceita "modelo" aprovado pela Meta (pago por mensagem). Só se TEMPLATE_LEMBRETE estiver preenchido.
function enviarModelo(para, texto, env) {
  const t = String(texto).replace(/\s*\n\s*/g, " · ").replace(/\s{2,}/g, " ").trim().slice(0, 900);
  return enviarCorpo(para, (to) => ({ messaging_product: "whatsapp", to, type: "template", template: { name: String(env.TEMPLATE_LEMBRETE).trim(), language: { code: String(env.TEMPLATE_IDIOMA || "pt_BR").trim() }, components: [{ type: "body", parameters: [{ type: "text", text: t }] }] } }), env.PHONE_NUMBER_ID, env);
}
// Estado do agendador e do último aviso, para o app e o "diagnóstico"
async function statusAvisos(env, k, S) {
  const c = await env.DB.prepare("SELECT v, u FROM dados WHERE k = 'cron:ult'").first().catch(() => null);
  const b = await batimentos(env);
  const a = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind("aviso:" + k).first().catch(() => null);
  let ult = null; try { ult = a ? JSON.parse(a.v) : null; } catch { /* ignora */ }
  return { cron: c ? Number(c.u) : 0, fonte: c?.v === "reserva" || c?.v === "carona" ? c.v : c ? "cloudflare" : "", cf: b.cloudflare, res: b.reserva, desp: b.despLigado && !/^erro/.test(b.despStatus || "") ? 1 : 0, despSt: b.despStatus || "", po: !!env.PUSHOVER_TOKEN, poMeu: !!S?.cfg?.pushover, agora: Date.now(), janela: janelaAberta(S) ? S.zapUlt + 24 * 3600000 : 0, modelo: !!env.TEMPLATE_LEMBRETE, zap: !!(env.PHONE_NUMBER_ID && env.WHATSAPP_TOKEN && numeroDe(env, k, S)), ultimo: ult };
}
// Os avisos só saem sozinhos (app fechado) se o Cron do Cloudflare ou a reserva estiverem vivos
const VIVO_MS = 5 * 60000;
function textoAgendador(b, agora) {
  const ha = (t) => { const m = Math.round((agora - t) / 60000); return m < 1 ? "menos de 1 minuto" : m + " min"; };
  const cf = b.cloudflare && agora - b.cloudflare < VIVO_MS, res = b.reserva && agora - b.reserva < VIVO_MS, desp = b.despLigado && !/^erro/.test(b.despStatus || "");
  return [
    desp ? "AVISOS AUTOMÁTICOS: OK pelo despertador (QStash). Cada aviso fica marcado na hora exata, mesmo com o app fechado." + (b.despStatus ? " Última marcação: " + b.despStatus + "." : "") : b.despLigado ? "AVISOS AUTOMÁTICOS: o despertador (QStash) deu " + b.despStatus + ". Confira o QSTASH_TOKEN no Cloudflare." :
    cf || res ? "AVISOS AUTOMÁTICOS: OK. Os lembretes saem sozinhos, mesmo com o app fechado." : "AVISOS AUTOMÁTICOS: DESLIGADOS. Com o app fechado nenhum lembrete sai sozinho (só o botão Testar funciona). Ligue o Cron do Cloudflare (abaixo) ou o agendador reserva do app (Plugins > Lembretes).",
    "",
    "Cron do Cloudflare: " + (cf ? "RODANDO, última volta há " + ha(b.cloudflare) : (b.cloudflare ? "PARADO, última volta há " + ha(b.cloudflare) + "." : "NUNCA RODOU.") + " No Cloudflare: Workers > torvy > Settings (Configurações) > Trigger events > Cron triggers. Se estiver escrito \"No cron triggers configured\", toque em Add, escolha Custom, cole * * * * * e salve. Em até 15 minutos aparece aqui como RODANDO."),
    "Agendador reserva (cron-job.org): " + (res ? "RODANDO, última chamada há " + ha(b.reserva) : b.reserva ? "parado, última chamada há " + ha(b.reserva) : "não ligado (opcional)"),
    "Carona (app aberto ou mensagem no WhatsApp): " + (b.carona ? "última volta há " + ha(b.carona) : "ainda não rodou"),
    "Despertador (QStash): " + (b.despLigado ? (b.despStatus || "ligado, nenhum aviso marcado ainda") + (b.despertador ? ", última chamada há " + ha(b.despertador) : "") : "desligado (falta o segredo QSTASH_TOKEN)"),
  ];
}
// Última volta de cada fonte do agendador (0 = nunca)
async function batimentos(env) {
  const r = await env.DB.prepare("SELECT k, u FROM dados WHERE k IN ('cron:cloudflare', 'cron:reserva', 'cron:carona', 'cron:despertador')").all().catch(() => ({ results: [] }));
  const o = { cloudflare: 0, reserva: 0, carona: 0, despertador: 0, despLigado: !!env.QSTASH_TOKEN, despStatus: "" };
  for (const x of r.results || []) o[x.k.slice(5)] = Number(x.u);
  if (o.despLigado) o.despStatus = (await env.DB.prepare("SELECT v FROM dados WHERE k = 'desp:status'").first().catch(() => null))?.v || "";
  return o;
}
// O que aconteceu de verdade com o WhatsApp (o "pronto" acima só diz que as chaves existem)
async function sinaisZap(env) {
  const r = await env.DB.prepare("SELECT k, v, u FROM dados WHERE k IN ('zap:recebida', 'zap:assinatura', 'zap:erro')").all().catch(() => ({ results: [] }));
  const m = Object.fromEntries((r.results || []).map((x) => [x.k, x])), ha = (u) => { const min = Math.round((Date.now() - Number(u)) / 60000); return min < 60 ? min + " min" : min < 2880 ? Math.round(min / 60) + " h" : Math.round(min / 1440) + " dias"; };
  const out = ["  Última mensagem recebida da Meta: " + (m["zap:recebida"] ? "há " + ha(m["zap:recebida"].u) : "nenhuma registrada ainda")];
  if (m["zap:assinatura"] && (!m["zap:recebida"] || +m["zap:assinatura"].u > +m["zap:recebida"].u)) out.push("  ATENÇÃO: a Meta mandou mensagem há " + ha(m["zap:assinatura"].u) + " e foi RECUSADA (assinatura). Confira o segredo APP_SECRET: tem que ser a Chave secreta atual do app na Meta (Configurações do app > Básico).");
  if (m["zap:erro"] && Date.now() - Number(m["zap:erro"].u) < 2 * 86400000) { const c = String(m["zap:erro"].v); out.push("  Último erro ao responder (há " + ha(m["zap:erro"].u) + "): " + c + (/^190\b|^401\b/.test(c) ? " → token do WhatsApp vencido ou trocado: gere outro (Usuário do sistema) e troque WHATSAPP_TOKEN." : /^131030\b/.test(c) ? " → número fora da lista Para do número de teste da Meta." : /^131047\b/.test(c) ? " → passou de 24 h sem a pessoa escrever." : /^131042\b/.test(c) ? " → problema de pagamento na conta da Meta." : /^368\b|^131031\b/.test(c) ? " → conta da Meta bloqueada ou restrita: veja o Gerenciador do WhatsApp." : "")); }
  return out;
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
  const conta = linha.v === chaveNumero(env.DONO || permitidosDe(env)[0] || "") ? "dono" : linha.v;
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
    if (linha.v === "dono") return { k: "estado", amigo: false, chave: chaveNumero(env.DONO || permitidosDe(env)[0] || ""), disp: dispS || disp };
    const q = quemPelaChave(env, linha.v);
    if (q?.amigo && (await convidadoBloqueado(env, q.chave))) return null;
    return q ? { ...q, disp: dispS || disp } : q;
  }
  return null; // usuário e senha não andam mais em todo pedido: só no /login, que devolve uma sessão
}

// ---------------- envio e mídia do WhatsApp ----------------

// Últimos sinais do WhatsApp para o /saude (sem número nem texto): mensagem recebida, assinatura recusada, erro ao responder
const marcaZap = (env, k, v) => env.DB?.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind(k, String(v).slice(0, 200), Date.now()).run().catch(() => {});
// Devolve "ok" ou "erro <código>" (o código da Meta ajuda no "diagnóstico": 131047 = fora da janela de 24 h)
export function enviar(para, texto, phoneId, env) {
  return enviarCorpo(para, (to) => ({ messaging_product: "whatsapp", to, type: "text", text: { body: texto, preview_url: false } }), phoneId, env);
}
async function enviarCorpo(para, corpo, phoneId, env) {
  const lista = typeof para === "string" ? [para] : para.lista;
  let ult = "erro";
  for (let i = 0; i < lista.length; i++) {
    let r;
    try {
      r = await buscar(`${GRAPH}/${phoneId}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify(corpo(lista[i])),
      });
    } catch (e) { console.error("WhatsApp fora do ar", e?.message); return "erro rede"; }
    if (r.ok) {
      if (i > 0) lista.unshift(...lista.splice(i, 1)); // usa este primeiro da próxima vez
      return "ok";
    }
    const erro = await r.text();
    let cod = r.status; try { cod = JSON.parse(erro)?.error?.code || cod; } catch { /* ignora */ }
    ult = "erro " + cod;
    await marcaZap(env, "zap:erro", cod + " " + String((() => { try { return JSON.parse(erro)?.error?.message || ""; } catch { return ""; } })()).slice(0, 120));
    console.error(`erro ao enviar no WhatsApp para o número que termina em ${lista[i].slice(-4)} (${lista[i].length} dígitos)`, r.status, erro);
    if (r.status !== 400) return ult; // token errado ou fora do ar: tentar outro número não adianta
  }
  return ult;
}

async function marcarLidaDigitando(messageId, phoneId, env) {
  try {
    await buscar(`${GRAPH}/${phoneId}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", status: "read", message_id: messageId, typing_indicator: { type: "text" } }),
    });
  } catch { /* não é essencial */ }
}

async function baixarMidia(mediaId, env) {
  const auth = { Authorization: `Bearer ${env.WHATSAPP_TOKEN}` };
  const info = await buscar(`${GRAPH}/${mediaId}`, { headers: auth }).then((r) => r.json()).catch(() => null);
  if (!info?.url) return null;
  const r = await buscar(info.url, { headers: auth });
  if (!r.ok) return null;
  return { tipo: info.mime_type || r.headers.get("Content-Type") || "", bytes: new Uint8Array(await r.arrayBuffer()) };
}

function base64(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function partir(texto) {
  const partes = [];
  let resto = texto;
  while (resto.length > LIMITE_WHATSAPP) {
    let corte = resto.lastIndexOf("\n", LIMITE_WHATSAPP);
    if (corte < LIMITE_WHATSAPP / 2) corte = LIMITE_WHATSAPP;
    partes.push(resto.slice(0, corte));
    resto = resto.slice(corte).trimStart();
  }
  if (resto) partes.push(resto);
  return partes;
}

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
  const chave = chaveNumero(num), dono = chaveNumero(env.DONO || permitidosDe(env)[0] || "");
  if (!chave || chave.length < 10) return { erro: "Número inválido." };
  if (chave === dono) return { erro: "Você não pode bloquear o próprio número." };
  if (bloquear) {
    await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO NOTHING").bind("bloq:" + chave, Date.now()).run();
    await env.DB.prepare("DELETE FROM dados WHERE (k >= 'sessao:' AND k < 'sessao;') AND (v = ? OR v LIKE ?)").bind(chave, chave + "|%").run(); // sai de todos os aparelhos
  } else await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("bloq:" + chave).run();
  return { ok: true };
}
async function listaConvidados(env) {
  const dono = chaveNumero(env.DONO || permitidosDe(env)[0] || ""), out = [];
  for (const n of permitidosDe(env)) {
    const c = chaveNumero(n); if (c === dono) continue;
    const tem = await env.DB.prepare("SELECT u FROM dados WHERE k = ?").bind("estado:" + c).first();
    const a = await acessoDe(env, c), cv = await conviteEmailDe(env, c);
    const cad = (env._conv || []).find((x) => chaveNumero(x.num) === c);
    out.push({ num: c, final: c.slice(-4), nome: cad?.nome || "", app: !!cad, bloqueado: await convidadoBloqueado(env, c), ultimo: tem ? Number(tem.u) : 0, usuario: a?.u || "", email: a?.e ? mascararEmail(a.e) : "", convite: cv ? { email: mascararEmail(cv.email), ts: cv.ts } : null });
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
async function definirAcesso(env, chave, corpo) {
  const dono = chaveNumero(env.DONO || permitidosDe(env)[0] || "");
  if (!chave || chave === dono || !quemPelaChave(env, chave)) return { erro: "Esse número não está na lista de convidados." };
  const atual = await acessoDe(env, chave);
  if (corpo.remover) {
    await env.DB.prepare("DELETE FROM dados WHERE k IN (?, ?)").bind("acesso:" + chave, "login:" + (atual?.u || "")).run();
    return { ok: true };
  }
  const usuario = normUsuario(corpo.usuario || atual?.u), senha = String(corpo.senha || "");
  if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return { erro: "Usuário com 3 a 30 letras, números, ponto, hífen ou sublinhado, sem espaço." };
  if (usuario === normUsuario(env.USUARIO)) return { erro: "Esse usuário já está em uso." };
  if (senha.length < 8 || senha.length > 128) return { erro: "A senha precisa ter pelo menos 8 caracteres." };
  const outro = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind("login:" + usuario).first();
  if (outro && outro.v !== chave) return { erro: "Esse usuário já está em uso." };
  const sal = crypto.getRandomValues(new Uint8Array(16)), h = await resumoSenha(senha, sal, ITERACOES);
  const email = corpo.email ? String(corpo.email).toLowerCase() : atual?.e || ""; // e-mail confirmado pelo link do convite
  const v = await fechar(env, "acesso|" + chave, JSON.stringify({ u: usuario, s: b64(sal), h: b64(h), it: ITERACOES, ts: Date.now(), ...(email ? { e: email } : {}) }));
  if (atual?.u && atual.u !== usuario) await env.DB.prepare("DELETE FROM dados WHERE k = ?").bind("login:" + atual.u).run();
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind("acesso:" + chave, v, Date.now()).run();
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind("login:" + usuario, chave, Date.now()).run();
  return { ok: true, usuario };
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
async function conviteEmailDe(env, chave) {
  const l = await env.DB.prepare("SELECT v, u FROM dados WHERE k = ?").bind("convmail:" + chave).first();
  return l ? { email: await abrir(env, "convmail|" + chave, l.v), ts: Number(l.u) } : null;
}
async function criarTokenEmail(env, chave, tipo) {
  const t = tokenAleatorio(), agoraMs = Date.now();
  await env.DB.prepare("DELETE FROM dados WHERE (k >= 'mailtok:' AND k < 'mailtok;') AND (u < ? OR v = ?)").bind(agoraMs, chave + "|" + tipo).run(); // só o último link vale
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
  const email = tipo === "convite" ? (await conviteEmailDe(env, chave))?.email : tipo === "zap" ? "" : acesso?.e;
  if ((!email && tipo !== "zap") || (tipo !== "convite" && !acesso)) return null;
  return { k, chave, tipo, email, acesso };
}
const linkApp = (env, tipo, t, base) => `${(env.APP_URL || APP_PADRAO).replace(/#.*$/, "")}#${tipo === "convite" ? "criar" : "senha"}=${t}&s=${encodeURIComponent(base)}`;
// Modelo único dos e-mails do Torvy: faixa escura com a marca, título, texto, botão, link reserva e rodapé da empresa
export function emailHtml(titulo, texto, botao, link, rodape) {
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
<p style="font-size:12px;line-height:1.6;color:#888888;margin:0"><b style="color:#111111">Torvy</b> · Para quem não tem tempo para perder tempo.<br>Responsável: Iarley Assis · <a href="mailto:torvy.app@outlook.com" style="color:#888888">torvy.app@outlook.com</a> · <a href="https://torvy.com.br" style="color:#888888">torvy.com.br</a> · Instagram @torvy.ai<br>Mensagem automática sobre o seu acesso. O Torvy nunca pede sua senha por e-mail. Seus dados seguem a LGPD (Lei 13.709/2018).</p>
</td></tr></table></td></tr></table></body></html>`;
}
export async function enviarEmail(env, para, assunto, html, texto, anexos) {
  try {
    const r = await buscar("https://api.resend.com/emails", { method: "POST", headers: { "Authorization": "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ from: env.EMAIL_DE || "Torvy <convite@torvy.com.br>", to: [para], subject: assunto, html, text: texto, ...(anexos?.length ? { attachments: anexos } : {}) }) });
    if (!r.ok) console.log("erro ao enviar e-mail", r.status, (await r.text()).slice(0, 200));
    return r.ok;
  } catch (e) { console.log("erro ao enviar e-mail", e.message); return false; }
}
async function convidarPorEmail(env, chave, email, base) {
  email = email.trim().toLowerCase();
  const dono = chaveNumero(env.DONO || permitidosDe(env)[0] || "");
  if (!chave || chave === dono || !quemPelaChave(env, chave)?.amigo) return { erro: "Esse número não está na lista de convidados." };
  if (await convidadoBloqueado(env, chave)) return { erro: "Esse convidado está bloqueado. Libere antes de convidar." };
  if (!EMAIL_OK.test(email) || email.length > 254) return { erro: "E-mail inválido." };
  const ant = await env.DB.prepare("SELECT u FROM dados WHERE k = ?").bind("convmail:" + chave).first();
  if (ant && Date.now() - Number(ant.u) < 60000) return { erro: "Espere um minuto para mandar de novo.", st: 429 };
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, u = excluded.u").bind("convmail:" + chave, await fechar(env, "convmail|" + chave, email), Date.now()).run();
  const t = await criarTokenEmail(env, chave, "convite"), link = linkApp(env, "convite", t, base);
  const ok = await enviarEmail(env, email, "Seu convite para o Torvy",
    emailHtml("Você foi convidado para o Torvy", "Treino, rotina, dieta, agenda e projetos num lugar só. Toque no botão para confirmar este e-mail e criar o seu usuário e a sua senha.", "Criar meu acesso", link, "O link vale 48 horas e funciona uma vez. Se você não esperava este convite, ignore este e-mail: nada é criado sem você abrir o link."),
    `Você foi convidado para o Torvy. Abra o link para confirmar este e-mail e criar o seu usuário e a sua senha (vale 48 horas, uma vez só):\n${link}\n\nSe você não esperava este convite, ignore este e-mail.`);
  if (!ok) return { erro: "Não deu para mandar o e-mail agora. Confira a RESEND_API_KEY e o domínio no Resend.", st: 502 };
  return { ok: true };
}
async function pedirSenhaNova(env, usuario, base) {
  if (env.USUARIO && usuario && usuario === normUsuario(env.USUARIO)) return env.EMAIL_DONO ? mandarSenhaNova(env, "dono", String(env.EMAIL_DONO).trim(), usuario, base) : undefined;
  if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return;
  const l = await env.DB.prepare("SELECT v FROM dados WHERE k = ?").bind("login:" + usuario).first(); if (!l) return;
  const a = await acessoDe(env, l.v); if (!a?.e || a.u !== usuario || !quemPelaChave(env, l.v)?.amigo || (await convidadoBloqueado(env, l.v))) return;
  return mandarSenhaNova(env, l.v, a.e, usuario, base);
}
async function mandarSenhaNova(env, conta, email, usuario, base) {
  const ult = await env.DB.prepare("SELECT u FROM dados WHERE k = ?").bind("esq:" + conta).first();
  if (ult && Date.now() - Number(ult.u) < 10 * 60000) return; // no máximo um e-mail a cada 10 minutos por pessoa
  await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO UPDATE SET u = excluded.u").bind("esq:" + conta, Date.now()).run();
  const t = await criarTokenEmail(env, conta, "senha"), link = linkApp(env, "senha", t, base);
  await enviarEmail(env, email, "Sua senha nova do Torvy",
    emailHtml("Criar uma senha nova", `Alguém pediu uma senha nova para o usuário "${usuario}", ou a conta foi travada depois de 3 senhas erradas. Se foi você, toque no botão.`, "Criar senha nova", link, "O link vale 1 hora e funciona uma vez. Se não foi você, ignore este e-mail: ninguém entra sem a senha nova."),
    `Alguém pediu uma senha nova para o usuário "${usuario}" no Torvy, ou a conta foi travada depois de 3 senhas erradas. Se foi você, abra o link (vale 1 hora, uma vez só):\n${link}\n\nSe não foi você, ignore este e-mail.`);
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
// Alerta de segurança: guarda (criptografado) para o dono ver em Ajustes e manda no WhatsApp dele. No máximo 1 por assunto por hora.
export async function alertar(env, assunto, texto) {
  try {
    const agoraMs = Date.now(), ka = "alertou:" + (await sha256(assunto)).slice(0, 24);
    const ja = await env.DB.prepare("SELECT u FROM dados WHERE k = ?").bind(ka).first();
    if (ja && agoraMs - Number(ja.u) < 3600000) return;
    await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, '1', ?) ON CONFLICT(k) DO UPDATE SET u = excluded.u").bind(ka, agoraMs).run();
    await env.DB.prepare("INSERT INTO dados (k, v, u) VALUES (?, ?, ?)").bind("alerta:" + agoraMs + ":" + tokenAleatorio().slice(0, 6), await fechar(env, "alerta", texto), agoraMs).run();
    await env.DB.prepare("DELETE FROM dados WHERE (k >= 'alerta:' AND k < 'alerta;') AND u < ?").bind(agoraMs - 90 * 86400000).run();
    console.log("ALERTA DE SEGURANÇA:", texto);
    const dono = env.DONO || permitidosDe(env)[0];
    if (dono && env.WHATSAPP_TOKEN && env.PHONE_NUMBER_ID) await enviar(dono, "🔒 *Alerta de segurança do Torvy*\n" + texto, env.PHONE_NUMBER_ID, env).catch(() => {});
  } catch (e) { console.error("erro ao alertar", e); }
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

async function assinaturaValida(bruto, cabecalho, segredo) {
  if (!segredo || !cabecalho || !cabecalho.startsWith("sha256=")) return false;
  const chave = await crypto.subtle.importKey("raw", new TextEncoder().encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const assinatura = await crypto.subtle.sign("HMAC", chave, new TextEncoder().encode(bruto));
  const esperado = [...new Uint8Array(assinatura)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return iguais(cabecalho.slice(7), esperado);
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
