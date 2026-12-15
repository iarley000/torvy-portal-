# Como ligar o Torvy no WhatsApp (uso pessoal)

Custo: só o crédito da IA (US$ 5, uns R$ 30, uma vez). WhatsApp de teste, Cloudflare e GitHub ficam no plano grátis.
Tempo: uns 30 minutos, no computador.

Nenhuma chave ou senha vai para o GitHub. Elas ficam só no Cloudflare.

---

## 1. Anthropic (a IA)

1. Entre em https://console.anthropic.com e crie a conta.
2. Em **Billing**, compre US$ 5. **Deixe a recarga automática desligada**: quando o crédito acabar, a IA só para, sem cobrar mais nada.
3. Em **API Keys**, clique em **Create Key** e copie a chave (começa com `sk-ant-`). Guarde num lugar seguro.

## 2. Meta (o WhatsApp)

1. Entre em https://developers.facebook.com com o seu Facebook e aceite os termos de desenvolvedor.
2. **Meus apps > Criar app**. Escolha **"Conectar-se com clientes pelo WhatsApp"**. Se ele pedir um portfólio empresarial, crie um só com um nome (ex.: Torvy).
3. Abra **WhatsApp > Configuração da API**. Ali aparecem:
   - um **número de teste** (grátis, já vem pronto);
   - o **Phone number ID** (copie);
   - o botão **Gerar token de acesso** (copie o token; ele vale umas 24 horas, a parte 4.2 deixa ele permanente).
4. No campo **Para**, adicione o seu celular e confirme com o código que chegar no WhatsApp.
5. Em **Configurações do app > Básico**, clique em **Mostrar** na **Chave secreta do app** e copie.
6. **Não cadastre cartão de crédito na Meta.** Sem cartão, ela não tem como cobrar nada.

(O resto da Meta fica para a parte 4, depois do Cloudflare.)

## 3. Cloudflare (o robô e os seus dados)

1. Crie a conta grátis em https://dash.cloudflare.com.
2. **Workers e Pages > Criar > Worker** (comece pelo "Hello World"). Dê o nome `torvy` e clique em **Implantar**.
3. Clique em **Editar código**. Apague tudo, cole o conteúdo do arquivo
   [`whatsapp/dist/torvy-whatsapp.js`](https://raw.githubusercontent.com/iarley000/torvy-portal-/main/whatsapp/dist/torvy-whatsapp.js)
   (abra o link, aperte Ctrl+A e Ctrl+C) e clique em **Implantar**.
4. **Banco de dados:** no menu, **Armazenamento e bancos de dados > D1 > Criar**, com o nome `torvy`.
5. Volte no Worker `torvy` > **Configurações > Ligações (Bindings) > Adicionar**:
   - **Banco de dados D1**: nome da variável `DB`, banco `torvy`;
   - **Workers AI**: nome da variável `AI` (é o que entende áudio, grátis).
6. Ainda em **Configurações > Variáveis e segredos > Adicionar**. Use o tipo **Segredo** para:

   | Nome | O que colocar |
   |---|---|
   | `ANTHROPIC_API_KEY` | a chave da Anthropic (passo 1) |
   | `WHATSAPP_TOKEN` | o token da Meta (passo 2.3) |
   | `APP_SECRET` | a chave secreta do app da Meta (passo 2.5) |
   | `VERIFY_TOKEN` | uma palavra que você inventa, ex.: `torvy-verifica-2026` |
   | `USUARIO` | o usuário para entrar no app, ex.: `iarley` |
   | `SENHA_APP` | a senha para entrar no app. Use uma senha longa, com 12 letras ou mais |
   | `CHAVE_MESTRA` | a chave que criptografa os seus dados no banco. Abra `https://SEU-WORKER.workers.dev/gerar-chave`, copie a linha e cole aqui. **Guarde uma cópia** (sem ela os dados não abrem). Detalhes em [SEGURANCA.md](SEGURANCA.md) |

   E o tipo **Texto** para:

   | Nome | O que colocar |
   |---|---|
   | `PHONE_NUMBER_ID` | o Phone number ID (passo 2.3) |
   | `NUMEROS_PERMITIDOS` | o seu celular só com números: 55 + DDD + número, ex.: `5564999998888` |
   | `MODELO` | `claude-haiku-5-5` (opcional, já é o padrão) |

7. **Lembretes (Cron Trigger):** no Worker `torvy` > **Configurações > Gatilhos (Triggers) > Eventos Cron > Adicionar**, escolha **Personalizado** e cole `* * * * *` (a cada minuto). É o que manda os lembretes, o aviso antes e na hora dos compromissos, o aviso das contas e, por volta das 6h, a importação do Meu Pluggy. Grátis. **Sem ele nenhum lembrete sai.** Se já tinha `*/5 * * * *`, troque (com 5 minutos o aviso pode atrasar até 5 minutos). Para conferir: abra `https://SEU-WORKER.workers.dev/saude` no navegador. Tem que aparecer **AVISOS AUTOMÁTICOS: OK** e "Cron do Cloudflare: RODANDO" (o Cron novo pode levar até 15 minutos para começar). No app, Plugins > Lembretes mostra "Avisos automáticos ligados"; no WhatsApp, mande *diagnóstico*. Para ver se o Cron rodou de fato: Workers > torvy > Settings > Trigger events > **View events**.
   - **Reserva (recomendado):** no app, Plugins > Lembretes > *Agendador reserva*: gere o link e cadastre em cron-job.org (grátis, a cada minuto). Se o Cron do Cloudflare sumir ou parar, os avisos continuam.
   - **Carona:** sem Cron e sem reserva, o servidor ainda roda os lembretes quando recebe qualquer visita (app aberto, mensagem no WhatsApp). Isso só ajuda com o app aberto: com o app fechado, só o Cron ou a reserva mandam o aviso.
   As chaves das notificações no celular (VAPID) o Torvy cria sozinho no banco: não precisa de variável nova.
8. Copie o endereço do Worker, algo como `https://torvy.SEU-NOME.workers.dev`. Abra no navegador: deve aparecer "Torvy no ar."

## 4. Ligar o WhatsApp ao robô

1. Na Meta, abra **WhatsApp > Configuração**. Em **Webhook**, clique em **Editar**:
   - **URL de callback**: o endereço do Worker;
   - **Token de verificação**: a mesma palavra do `VERIFY_TOKEN`;
   - clique em **Verificar e salvar**. Depois, em **Campos do webhook**, assine **messages**.
2. **Token permanente** (para não parar amanhã): em https://business.facebook.com > **Configurações > Usuários do sistema > Adicionar** (função Admin). Clique em **Atribuir ativos**, marque o app e a conta do WhatsApp com controle total, e depois em **Gerar token**: escolha o app, validade **Nunca**, e marque `whatsapp_business_messaging` e `whatsapp_business_management`. Troque o `WHATSAPP_TOKEN` no Cloudflare por esse token novo.

## 5. Usar

- **WhatsApp:** salve o número de teste nos contatos e mande "oi". Pode escrever, mandar **áudio** ou **foto de recibo**.
  Fale do seu jeito: "marca treino de perna hoje às 3", "comi 2 ovos e pão no café", "criar empresa Loja X",
  "vendi 197 na Loja X", "novo projeto app de receitas", "elabore uma rotina de treino para mim", "altere minha dieta para 2000 kcal".
  Para ver: "resumo", "agenda", "rotina", "dieta", "empresas", "contas", "projetos", "notas". "ajuda" mostra o menu.
  A dieta guarda dados de saúde: ela só liga quando você responde **autorizo a dieta**.
  Também dá para entrar no app escrevendo **entrar**: o Torvy manda um link que vale 15 minutos.
- **App:** abra https://iarley000.github.io/torvy-portal-/ (ou **https://torvy.com.br**, depois da parte 6), coloque o endereço do Worker (só na primeira vez), o usuário e a senha.
  No celular, use **Compartilhar > Adicionar à Tela de Início** para virar um ícone.
  O que você manda no WhatsApp aparece no app, e o que muda no app o Torvy já sabe no WhatsApp.
- **Plugins (no app, menu Plugins):**
  - **Lembretes:** "me lembra de beber água às 10h todo dia", "me lembra de comprar água às 18h", ou os atalhos (água de 2 em 2 horas, almoço, jantar, suplemento). Lembrete de remédio só com **autorizo a dieta** (é dado de saúde). Escreva **lembretes** para ver a lista.
  - **Notificação no celular:** no iPhone, abra o Torvy pelo ícone da tela de início (iOS 16.4 ou mais novo), vá em Plugins e toque em **Ativar neste aparelho**, depois em **Testar**. Pelo WhatsApp os avisos só chegam até 24 horas depois da sua última mensagem (regra do WhatsApp); fora disso vão por notificação.
  - **Agenda no calendário do celular:** Plugins > **Gerar meu link** (ou mande **calendário** no WhatsApp) e assine no Calendário do iPhone ou no Google Agenda.
  - **Siri:** Plugins > **Gerar link do atalho** (ou mande **atalho**) e siga os 5 passos que aparecem.
  - **Clima e câmbio:** ligue em Plugins; aparecem na tela Hoje.
  - **Open Finance (Meu Pluggy):** opcional, uso pessoal; o passo a passo está no próprio cartão.

## 6. Domínio torvy.com.br (opcional, R$ 40 por ano)

Com o domínio, o app abre digitando só **torvy.com.br**. O endereço antigo do GitHub passa a levar para o novo. Faça o passo 3 só depois do passo 2, senão o app fica fora do ar até o domínio funcionar.

1. Em https://registro.br, abra **torvy.com.br > DNS**. Se aparecer, clique em **Utilizar DNS do Registro.br**. Depois clique em **Editar zona**.
2. Adicione estas entradas e salve:

   | Tipo | Nome | Valor |
   |---|---|---|
   | A | (deixe vazio) | 185.199.108.153 |
   | A | (deixe vazio) | 185.199.109.153 |
   | A | (deixe vazio) | 185.199.110.153 |
   | A | (deixe vazio) | 185.199.111.153 |
   | CNAME | www | iarley000.github.io |

3. No GitHub, abra o repositório > **Settings > Pages**. Em **Custom domain**, escreva `torvy.com.br` e salve.
   Quando a verificação ficar verde (de alguns minutos a algumas horas), marque **Enforce HTTPS**.
4. Proteção extra (recomendado): no GitHub, abra a sua foto > **Settings > Pages > Add a domain** e siga a verificação. Assim ninguém consegue usar o seu domínio em outro site do GitHub.

O robô já aceita o app vindo de torvy.com.br, então não precisa mudar nada no Cloudflare.

## 7. Amigos testando (até 4)

O número de teste da Meta aceita 5 pessoas, contando com você.

1. Na Meta, em **WhatsApp > Configuração da API**, adicione o número do amigo em **"Para"**. Ele recebe um código no WhatsApp e te passa.
2. No Cloudflare, em `NUMEROS_PERMITIDOS`, coloque **o seu número primeiro** e os dos amigos depois, separados por vírgula. Pode ser com ou sem 55, com ou sem o 9.
3. O amigo salva o número de teste nos contatos e manda "oi".

Como funciona:
- Cada amigo tem os próprios gastos, agenda, rotina, dieta, notas e projetos, separados dos seus e criptografados com uma chave só dele.
- Para tirar alguém do teste sem mexer no Cloudflare: no app, **Ajustes > Segurança e convidados > Bloquear**, ou mande **bloquear 11988887777** para o Torvy no WhatsApp (**desbloquear** para liberar, **convidados** para ver a lista). O bloqueado sai de todos os aparelhos na hora; ainda pode mandar **apagar meus dados**.
- Na primeira mensagem, o Torvy avisa que os dados ficam na sua conta, só para o teste. O amigo pode escrever **apagar meus dados** quando quiser.
- Para liberar um amigo, você também pode cadastrar direto no app: Ajustes > Segurança e convidados > nome, WhatsApp e e-mail > **Adicionar**, sem mexer no Cloudflare. No número de teste da Meta, ele precisa estar também na lista "Para".
- Cada amigo também entra no app: com **usuário e senha** que você cria em Ajustes > Segurança e convidados > Criar acesso, ou mandando **entrar** para o Torvy no WhatsApp e tocando no link (vale 15 minutos, uma vez). Ele vê só os dados dele.
- A alimentação (kcal) só liga quando o amigo responde **autorizo a dieta**.

## Avisos na hora exata (despertador, grátis) e alerta forte no celular (Pushover)

O Cron do Cloudflare às vezes some e o cron-job.org é chato de manter. O **despertador** resolve: a cada mudança
(lembrete, compromisso, conta, relatório diário) o Torvy marca no Upstash QStash a hora exata do próximo aviso, e o
QStash chama o Torvy naquele minuto. Funciona com o app fechado, no iPhone e no Android.

1. Crie conta grátis em **console.upstash.com** (entrar com Google serve). Abra **QStash** e deixe a região **EU** (padrão).
2. Copie o **QSTASH_TOKEN** que aparece na página do QStash.
3. Cloudflare: Workers > torvy > Settings > Variables and Secrets > Add > tipo **Secret**, nome `QSTASH_TOKEN`, cole e salve.
4. Abra o app uma vez (ou mande qualquer mensagem no WhatsApp). Em `/saude` aparece **Despertador (QStash): ok**.

Grátis até 1.000 chamadas por dia (sobra muito). Se escolher a região US, crie também o segredo `QSTASH_URL` com
`https://qstash-us-east-1.upstash.io`.

**Alerta forte (opcional, pago uma vez):** o app **Pushover** toca mesmo com o celular no silencioso e pode repetir até a
pessoa confirmar (bom para remédio). Custa US$ 4,99 uma vez por plataforma (iPhone ou Android), com 30 dias grátis.
1. Crie conta em **pushover.net**, depois **Create an Application/API Token** (nome Torvy) e copie o token.
2. Cloudflare: segredo `PUSHOVER_TOKEN` com esse token.
3. Cada pessoa instala o app Pushover, copia a **Your User Key** e cola no app do Torvy (Plugins > Lembretes) ou manda no
   WhatsApp: `pushover` e a chave. Testar em Plugins > Lembretes > Testar.

## Relatórios

- No app: botão **Exportar relatório** em cada página (Finanças, Treino e rotina, Dieta, Agenda) e o hub em Relatórios. Baixa um Word (.docx) A4 com a marca.
- No WhatsApp: "relatório financeiro", "relatório do treino", "relatório da dieta da semana", "relatório completo".
- Todo dia no horário de cada pessoa: "relatório todo dia às 7h" (ou em Ajustes). Se a janela de 24 h do WhatsApp estiver fechada, vai por e-mail (precisa do Resend).
- Mensal: dia 2 às 20h por e-mail, com o Word do mês anexado.
- No plano grátis do Cloudflare cada volta manda até 12 relatórios (`REL_POR_VOLTA`) e 10 avisos de versão (`AVISOS_POR_VOLTA`); o resto vai no minuto seguinte.

## Privacidade

- O app só abre com usuário e senha. A senha vira uma **sessão** de 180 dias e não fica guardada no aparelho. Quem errar a senha 8 vezes fica bloqueado por 15 minutos.
- Com a `CHAVE_MESTRA`, os dados ficam **criptografados no banco** (AES-256). Sem ela, o app avisa em Ajustes.
- O robô só responde ao seu número (`NUMEROS_PERMITIDOS`). Mensagens de outros números são ignoradas.
- O app pede para não aparecer no Google (noindex).
- O **código** fica público no GitHub, como uma receita. Os **dados** (gastos, agenda, notas) e as **chaves** ficam só no seu Cloudflare e no seu aparelho.
- **Sair deste aparelho** (em Plugins > WhatsApp) apaga a cópia local. Os dados continuam no seu Torvy. **Sair de todos** (em Ajustes) desconecta todos os aparelhos que entraram pelo link.
- **Apagar todos os meus dados** (em Ajustes) apaga também no servidor: dados, notificações, links e chaves do Pluggy.

## Se algo não funcionar

- **O robô não responde:** confira se o seu número em `NUMEROS_PERMITIDOS` está igual ao do WhatsApp (com 55), e se o webhook está com **messages** assinado. Em Workers > torvy > **Logs**, aparece o motivo.
- **"A chave da IA está errada":** confira `ANTHROPIC_API_KEY`.
- **Parou no dia seguinte:** o token temporário venceu. Faça a parte 4.2.
- **O app diz "Usuário ou senha incorretos":** confira `USUARIO` e `SENHA_APP` no Cloudflare.
- **Lembrete não chegou:** abra Plugins > Lembretes no app: ali aparece se o agendador está rodando, quais canais estão prontos e o que aconteceu no último aviso. Use **Testar agora** e **Testar em 2 minutos**. Notificação no iPhone só com o app aberto pelo ícone da tela de início (iOS 16.4 ou mais novo); dentro do app do Claude não há notificação. Pelo WhatsApp, só até 24 horas depois da sua última mensagem para o Torvy (veja "Lembrete pelo WhatsApp fora das 24 horas", abaixo).
- **Ver gasto da IA:** mande "uso" no WhatsApp, ou veja em console.anthropic.com.

## O que pode gerar custo (e como está travado)

| Serviço | Pode cobrar? | Trava |
|---|---|---|
| Anthropic | Só o que você comprou | Recarga automática desligada; trava de 1.000 perguntas por dia (`LIMITE_DIARIO`), só contra erro em repetição |
| Meta | Até R$ 0,34 por mensagem de assistente de IA, no Brasil | Sem cartão cadastrado, não cobra |
| Cloudflare | Não, no plano grátis (o Cron a cada minuto usa 1.440 das 100 mil execuções por dia) | Se passar do limite, para naquele dia |
| GitHub Pages | Não | — |

## Lembrete pelo WhatsApp fora das 24 horas (opcional, pago pela Meta)

Regra do WhatsApp: o Torvy só pode mandar mensagem livre até 24 horas depois da sua última mensagem. Fora disso, o lembrete chega pela notificação do celular (grátis). Se quiser que o WhatsApp avise sempre:

1. No WhatsApp Manager da Meta, em **Modelos de mensagem > Criar modelo**, categoria **Utilidade**, idioma **Português (BR)**, nome `lembrete_torvy`, corpo: `Lembrete do Torvy: {{1}}` (exemplo do {{1}}: `beber água`). Envie e espere aprovar (minutos a horas).
2. No Worker `torvy`, adicione a variável de texto `TEMPLATE_LEMBRETE` = `lembrete_torvy` (e `TEMPLATE_IDIOMA` = `pt_BR`, se o idioma for outro, troque).
3. Custo: a Meta cobra por modelo de utilidade entregue fora da janela, R$ 0,035 por mensagem no Brasil (tabela de 01/10/2026), e pede forma de pagamento. Dentro das 24 horas continua grátis. Sem a variável, nada é cobrado.

## Convite por e-mail (opcional, grátis)

Serve para mandar o convite e o link de "Esqueci a senha" por e-mail, saindo de convite@torvy.com.br. O Resend é grátis até 3.000 e-mails por mês (100 por dia). Não precisa de cartão.

1. Entre em **resend.com** e crie a conta (pode ser com o Gmail do Torvy).
2. Em **Domains > Add Domain**, escreva `torvy.com.br` e escolha a região **São Paulo (sa-east-1)**.
3. O Resend mostra alguns registros (um MX e dois TXT). No **registro.br**, abra o domínio > **DNS > Editar zona** e crie cada um igual ao que o Resend mostrou (tipo, nome e valor). Salve.
4. Volte ao Resend e clique em **Verify DNS Records**. Pode levar de alguns minutos a algumas horas.
5. Em **API Keys > Create API Key**, dê o nome `torvy`, permissão **Sending access** e domínio `torvy.com.br`. Copie a chave (começa com `re_`). Não cole a chave em nenhum chat.
6. No Cloudflare, abra o Worker **torvy** > **Settings > Variables and Secrets > Add**, tipo **Secret**, nome `RESEND_API_KEY`, e cole a chave. Salve.
7. Pronto: em Ajustes > Segurança e convidados aparece **Convidar por e-mail** ao lado de cada convidado.

Para mudar o remetente, crie a variável `EMAIL_DE` (tipo Text), por exemplo `Torvy <ola@torvy.com.br>`.

