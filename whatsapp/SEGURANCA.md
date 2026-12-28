# Segurança do Torvy: chaves, criptografia e convidados

Guia curto para o dono do Torvy. Nada aqui custa dinheiro.

## As chaves e para que serve cada uma

Todas ficam só no Cloudflare (Worker `torvy` > Configurações > Variáveis e segredos), como **Segredo**. Nunca cole nenhuma delas em chat, e-mail ou no GitHub.

| Segredo | Para que serve | Se vazar |
|---|---|---|
| `ANTHROPIC_API_KEY` | a IA (Claude Haiku) | Apague em console.anthropic.com e crie outra |
| `WHATSAPP_TOKEN` | mandar mensagens pelo WhatsApp | Gere outro na Meta |
| `APP_SECRET` | confere que as mensagens vêm mesmo da Meta | Redefina na Meta (Configurações do app > Básico) |
| `VERIFY_TOKEN` | liga o webhook da Meta | Troque aqui e na Meta |
| `USUARIO` e `SENHA_APP` | entrar no app como dono | Troque a senha e use **Sair de todos** em Ajustes |
| `CHAVE_MESTRA` | criptografa os dados de cada pessoa no banco | Veja "Trocar a chave" abaixo |

Variável comum (não é segredo): `EMAIL_DONO`, o seu e-mail. É para onde vão o link de senha nova e o código de aparelho novo da sua conta de dono (precisa da `RESEND_API_KEY`). Sem ela, tudo isso chega só pelo WhatsApp.

## Ligar a criptografia (2 minutos)

1. Abra no navegador `https://torvy.SEU-NOME.workers.dev/gerar-chave` (o seu endereço do Worker + `/gerar-chave`).
2. Copie a linha comprida que aparece. Cada vez que você abre, sai uma diferente; use uma só.
3. **Guarde uma cópia** num lugar seguro e fora do computador (por exemplo, no gerenciador de senhas do celular). Sem ela, os dados criptografados não abrem mais.
4. No Cloudflare, crie o segredo `CHAVE_MESTRA` com essa linha e clique em **Implantar**.
5. Pronto. A partir da próxima gravação, os dados de cada pessoa ficam criptografados (AES-256-GCM), cada um com uma chave derivada só para ele. Os dados antigos continuam abrindo e vão sendo criptografados conforme são salvos.

No app, em **Ajustes > Segurança e convidados**, o aviso amarelo some quando a criptografia está ligada.

## Trocar a chave (se ela vazar ou por rotina)

1. Copie o valor atual de `CHAVE_MESTRA` para um segredo novo chamado `CHAVE_ANTIGA`.
2. Gere uma chave nova em `/gerar-chave` e coloque em `CHAVE_MESTRA`. Implante.
3. Use o Torvy normalmente por uns dias (ou peça para cada convidado mandar uma mensagem): cada gravação regrava com a chave nova.
4. Depois, apague `CHAVE_ANTIGA`.

As notificações do celular usam uma chave própria. Se ela não abrir com a chave nova, o Torvy cria outra e cada aparelho precisa ativar as notificações de novo em Plugins.

Se a chave for perdida de vez, o Torvy **não apaga nada**: ele mostra um erro e espera a chave certa voltar.

## Como entram as pessoas

- **Você (dono):** usuário e senha no app. A senha vira uma sessão de 180 dias guardada só como código embaralhado no banco; o aparelho não guarda a senha.
- **Convidados:** o número entra em `NUMEROS_PERMITIDOS` (e na lista "Para" da Meta, no número de teste). O convidado manda **entrar** no WhatsApp e recebe um link de 15 minutos, de uso único, que vira uma sessão só dele.
- **Usuário e senha do convidado:** em Ajustes > Segurança e convidados > **Criar acesso**, você escolhe o usuário e uma senha (ou toca em **Gerar senha**) e manda para a pessoa por mensagem. Ela entra na tela de entrada como você entra. Depois, ela mesma pode trocar a senha em Ajustes. O servidor guarda só um resumo embaralhado da senha (PBKDF2 com sal), criptografado com a `CHAVE_MESTRA`. Esqueceu a senha? Ela manda **entrar** no WhatsApp ou você cria uma nova.
- **Cadastrar convidado pelo app:** em Ajustes > Segurança e convidados, preencha nome, WhatsApp com DDD e, se quiser, e-mail, e toque em **Adicionar**. Não precisa mexer em `NUMEROS_PERMITIDOS`. O cadastro fica no banco, criptografado (`conv:`). **Remover** tira a pessoa de todos os aparelhos e apaga os dados dela; quem está em `NUMEROS_PERMITIDOS` só sai de lá, no Cloudflare. Enquanto usar o número de teste da Meta, coloque o número da pessoa também na lista "Para" (até 5).
- **Convite por e-mail (opcional):** com a `RESEND_API_KEY` ligada, aparece **Convidar por e-mail** ao lado do convidado. A pessoa recebe um link de uso único (48 horas), confirma o e-mail e cria o próprio usuário e senha: você nunca vê a senha dela. Na tela de entrada, **Esqueci a senha** manda um link de senha nova (1 hora) só para o e-mail já confirmado; a resposta é sempre a mesma, para ninguém descobrir quais usuários existem, e sai no máximo um e-mail a cada 10 minutos por pessoa. No banco ficam só o resumo do link e o e-mail criptografado.
- **Bloquear um convidado:** Ajustes > Segurança e convidados > Bloquear, ou **bloquear 11988887777** no WhatsApp. Ele sai de todos os aparelhos na hora e o Torvy para de responder. Os dados dele ficam guardados até ele mandar **apagar meus dados** (isso continua funcionando, por causa da LGPD).
- **Sair de todos:** em Ajustes, encerra todas as sessões abertas da sua conta.

## Proteções que já estão ligadas

- **Só pelo site oficial:** o servidor só aceita entrada e dados vindos de torvy.com.br e do GitHub Pages do Torvy (ou dos endereços que você puser na variável `ORIGEM`). Outro site, robô ou programa é recusado antes de olhar usuário e senha, mesmo com a senha certa, e cada recusa conta como tentativa errada (20 bloqueiam novas entradas desse endereço por 15 minutos e avisam você). Isso barra sites falsos e robôs comuns; quem forja o endereço ainda esbarra na senha, na trava de 3 erros e na confirmação de aparelho novo.
- Conexão sempre por HTTPS. O servidor responde com cabeçalhos de segurança (dados nunca ficam em cache e as respostas não podem ser abertas dentro de outro site).
- Um mesmo endereço de internet que erra senha ou link 20 vezes em 15 minutos não consegue fazer novas entradas por 15 minutos. Quem já está conectado continua usando normalmente, mesmo dividindo a internet (4G e Wi-Fi público costumam dividir o mesmo endereço entre muita gente). E 3 senhas erradas seguidas no mesmo usuário travam a conta até criar uma senha nova (veja "Travas de acesso").
- Mensagens do WhatsApp só são aceitas com a assinatura da Meta (`APP_SECRET`).
- O robô ignora números fora de `NUMEROS_PERMITIDOS`.
- Cada pessoa tem a própria área no banco; um convidado não vê os dados de outro nem a lista de convidados.
- Links da agenda e da Siri ficam guardados só como código embaralhado e podem ser trocados a qualquer hora.
- O app tem política de conteúdo (CSP): só roda o próprio código e não carrega fontes ou scripts de fora.

## Vigilância automática (desde dezembro de 2026)

O Torvy vigia sozinho, sem atrapalhar quem usa normalmente:

- **Entrada presa ao aparelho, nunca à rede:** cada entrada no app fica ligada ao aparelho em que começou (tipo de aparelho e a chave secreta dele). Trocar de Wi-Fi, 4G, cidade ou país não derruba ninguém. Se a mesma entrada aparecer em outro aparelho, ela é encerrada na hora e você recebe um alerta.
- **Senha errada:** 20 erros do mesmo endereço em 15 minutos bloqueiam novas entradas desse endereço (quem já entrou continua). No mesmo usuário, veja "Travas de acesso" abaixo.
- **Volume fora do normal:** mais de 20 perguntas por minuto à IA pelo app, ou mais de 30 mensagens por minuto no WhatsApp, são seguradas por 1 minuto e avisam você. Isso protege o crédito da IA.
- **Entrada nova do dono:** quando você entra de um país ou tipo de aparelho novo, o Torvy avisa.
- **Onde ver:** no app, em Ajustes > Segurança > Alertas de segurança; no WhatsApp, escreva **alertas**. O aviso no WhatsApp só chega se você falou com o Torvy nas últimas 24 horas (regra da Meta); no app ele sempre fica guardado (criptografado, por 90 dias).
- **Privacidade:** o endereço IP nunca é guardado, só um resumo que não dá para reverter. Usuário e senha não andam mais em todo pedido: só no login, que devolve uma sessão.

## Travas de acesso (desde 14/12/2026)

**3 senhas erradas = conta travada.**

- A tela de entrada avisa quantas tentativas faltam. Na 3ª senha errada seguida, a conta trava: nem a senha certa entra.
- Para destravar, a pessoa cria uma senha nova por um caminho que só ela tem:
  - **E-mail confirmado:** o link de senha nova sai sozinho na hora em que trava (e também em **Esqueci a senha**). Vale 1 hora, uma vez só. Para o dono, vai para o `EMAIL_DONO`; para o convidado, para o e-mail que ele confirmou no convite.
  - **WhatsApp:** mandar **senha nova** para o Torvy. Ele responde com um link de 15 minutos, uma vez só. Só funciona do número da própria pessoa.
- Com a senha nova, a conta destrava, todos os outros aparelhos saem e o aparelho onde a senha foi criada vira o principal.
- Sessões que já estavam abertas continuam: quem tentou adivinhar a senha não derruba você do celular.
- Usuários que não existem respondem igual, para ninguém descobrir quem tem conta. Os erros zeram ao acertar a senha ou depois de 24 horas sem erro.
- **Dono:** a senha nova criada pela recuperação passa a valer no lugar da `SENHA_APP`. Se um dia você trocar a `SENHA_APP` no Cloudflare, ela volta a ser a senha que vale.

**Aparelho principal e aparelho novo.**

- Cada aparelho cria no próprio navegador uma chave aleatória de 256 bits, que fica só nele. O servidor guarda só um resumo dela (SHA-256) e cada sessão fica presa a essa chave: uma sessão copiada para outro aparelho não abre e gera alerta.
- O primeiro aparelho em que você entra é o **principal**. Se você já estava conectado no celular, ele vira o principal assim que você abrir o app atualizado. Por isso, abra primeiro no celular.
- Num aparelho novo (por exemplo, o computador), usuário e senha certos não bastam. Aparece a tela **Confirme este aparelho**, e a entrada é liberada de um destes jeitos:
  - **Código de 6 números**, que chega no e-mail confirmado e no WhatsApp da pessoa. Vale 10 minutos; 5 erros cancelam o pedido e avisam você. Se não chegar (o WhatsApp só entrega se a pessoa falou com o Torvy nas últimas 24 horas), a pessoa manda **código** para o Torvy no WhatsApp e recebe um novo na hora.
  - **Aprovação no principal:** em Ajustes > Segurança > Aparelhos aparece "Aparelho novo quer entrar", com **Aprovar** e **Recusar**. Se as notificações estiverem ligadas, o principal também recebe um aviso. O aparelho novo entra sozinho poucos segundos depois.
- Em Ajustes > Segurança > Aparelhos, o principal vê todos os aparelhos, pode **Remover** um (ele sai na hora) e pode **Tornar principal** outro.
- Entrar pelo link do WhatsApp (**entrar**) também libera o aparelho, porque o link chega no número da própria pessoa.
- Perdeu o celular principal? Crie uma senha nova pelo e-mail ou pelo WhatsApp no aparelho que está com você: ele vira o principal e o celular perdido sai.
- No banco: `erros:` e `trava:` (com um resumo do usuário, não o nome), `disp:` (lista de aparelhos, criptografada) e `pedap:` (pedidos de aparelho novo, criptografados, 10 minutos).

## Fase de teste: fora das buscas e pedido de acesso

- **Fora das buscas:** todas as páginas têm o aviso `noindex` (não mostrar em buscas), o `robots.txt` fecha o site para robôs (Google e Bing só abrem a página inicial para ler esse aviso e tirar o site da lista) e não há mais `sitemap.xml`. O endereço continua abrindo para quem tem o link, e a prévia do link no WhatsApp continua mostrando "Torvy". Se o site já aparecia no Google, ele some em alguns dias ou semanas; para tirar na hora, use **Remoções** no Google Search Console (se o domínio estiver cadastrado lá).
- **Pedir acesso:** na tela de entrada, "Ainda não tem convite? Pedir acesso". A pessoa deixa nome, e-mail, WhatsApp e marca o aceite (LGPD). Ela recebe um link para confirmar o e-mail (48 horas, uma vez só). Só depois de confirmar você é avisado, no WhatsApp e no `EMAIL_DONO`, e o pedido aparece em Ajustes > Segurança > **Pedidos de acesso**. **Aprovar** vira convidado e manda o convite por e-mail (a pessoa cria a própria senha). **Recusar** apaga os dados na hora. Pedido não decidido some em 30 dias.
- Proteções do pedido: só pelo site oficial, até 3 pedidos por dia do mesmo endereço, no máximo 30 na fila, campo escondido contra robôs e a mesma resposta para tudo, para ninguém descobrir quem já é convidado. Precisa da `RESEND_API_KEY`.
- No banco: `pacesso:` (pedido, criptografado), `pactok:` (resumo do link de confirmação) e `pacip:` (contador por resumo do IP).

## Página E-mail (Outlook)

- **Senha:** a pessoa entra no site da Microsoft (OAuth 2.0 com PKCE). O Torvy recebe só uma autorização, que pode ser cancelada no app (Contas ligadas > Desligar) ou em account.live.com/consent/Manage.
- **O que fica no banco:** `outlook:` (endereço da conta e autorização, criptografados com a chave da pessoa), `olstate:` (pedido de ligação, 15 minutos, uso único) e `olenv:` (código de cada envio, 24 horas, para o mesmo e-mail nunca sair duas vezes). Nenhum e-mail é guardado.
- **Ligar conta:** a volta da Microsoft só devolve o código ao app. Quem confirma é a sessão da própria pessoa, então um link mandado por outra pessoa não prende o e-mail de ninguém.
- **E-mail aberto:** aparece num quadro isolado, sem scripts nem formulários. Imagens de fora ficam bloqueadas até a pessoa pedir, porque avisam o remetente que o e-mail foi aberto. Se a Microsoft reprovou o remetente (DMARC), aparece um aviso.
- **IA:** só recebe e-mails quando a pessoa pede, com aceite próprio na primeira vez. Ela devolve um plano; quem move, exclui ou envia é a pessoa, ao confirmar. Assim, um e-mail com ordens escondidas não consegue mexer na caixa.
- **Limites:** 6 contas por pessoa, 50 destinatários e 6 MB de anexos por e-mail, 10 envios por minuto. Não é ferramenta de disparo em massa.
