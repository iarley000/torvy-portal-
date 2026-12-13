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

- Conexão sempre por HTTPS. O servidor responde com cabeçalhos de segurança (dados nunca ficam em cache e as respostas não podem ser abertas dentro de outro site).
- Quem erra a senha 8 vezes em 15 minutos fica bloqueado por 15 minutos.
- Mensagens do WhatsApp só são aceitas com a assinatura da Meta (`APP_SECRET`).
- O robô ignora números fora de `NUMEROS_PERMITIDOS`.
- Cada pessoa tem a própria área no banco; um convidado não vê os dados de outro nem a lista de convidados.
- Links da agenda e da Siri ficam guardados só como código embaralhado e podem ser trocados a qualquer hora.
- O app tem política de conteúdo (CSP): só roda o próprio código e não carrega fontes ou scripts de fora.

## Vigilância automática (desde dezembro de 2026)

O Torvy vigia sozinho, sem atrapalhar quem usa normalmente:

- **Entrada presa ao lugar:** cada entrada no app fica ligada ao país e ao tipo de aparelho (Apple, Android, Windows) em que começou. Se o mesmo token aparecer em outro país, em outro tipo de aparelho ou pela rede Tor, a entrada é encerrada na hora e você recebe um alerta. A pessoa só precisa entrar de novo com usuário e senha.
- **Senha errada:** 8 erros do mesmo endereço em 15 minutos bloqueiam o endereço; 10 erros no mesmo usuário (de qualquer endereço) travam esse usuário por 15 minutos. Os dois avisam você.
- **Volume fora do normal:** mais de 20 perguntas por minuto à IA pelo app, ou mais de 30 mensagens por minuto no WhatsApp, são seguradas por 1 minuto e avisam você. Isso protege o crédito da IA.
- **Entrada nova do dono:** quando você entra de um país ou tipo de aparelho novo, o Torvy avisa.
- **Onde ver:** no app, em Ajustes > Segurança > Alertas de segurança; no WhatsApp, escreva **alertas**. O aviso no WhatsApp só chega se você falou com o Torvy nas últimas 24 horas (regra da Meta); no app ele sempre fica guardado (criptografado, por 90 dias).
- **Privacidade:** o endereço IP nunca é guardado, só um resumo que não dá para reverter. Usuário e senha não andam mais em todo pedido: só no login, que devolve uma sessão.
