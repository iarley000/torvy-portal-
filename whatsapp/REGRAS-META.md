# Regras da Meta e da LGPD: conferir antes de cada atualização

Padrão combinado com o Iarley em 15/12/2026, depois que a Meta restringiu o portfólio por "automação que imita atividade humana".
Antes de qualquer PR que mexa no WhatsApp: ler as regras atuais da Meta (links abaixo), explicar os riscos ao Iarley em poucas linhas e só então seguir.

Links para ler a cada vez (mudam com frequência):
- Política de Mensagens do WhatsApp Business: https://business.whatsapp.com/policy
- Termos da Solução WhatsApp Business (IA, dados): https://www.whatsapp.com/legal/business-solution-terms
- Integridade de contas comerciais (Meta): Central de Ajuda para Empresas > "Business Support Home"

## Checklist do código (o que este repositório faz para seguir as regras)

1. **Só responder ao que a pessoa pediu.** Mensagem que a pessoa não pediu não sai pelo WhatsApp (o aviso de versão nova vai só pelo app, notificação e e-mail). Relatório diário só para quem pediu ("relatório todo dia às 7h") e só dentro das 24 h da última mensagem dela; fora disso vai por e-mail.
2. **Deixar claro que é automático.** Boas-vindas e ajuda dizem "assistente automático com inteligência artificial (não sou uma pessoa)"; cada resposta assina "*Nome (IA) · Área*".
3. **Sempre ter uma pessoa para atender.** "atendimento" responde com o contato torvy.app@outlook.com.
4. **Sem disparo em massa.** No máximo 12 relatórios e 10 avisos por volta do agendador; números só da lista permitida (NUMEROS_PERMITIDOS) e que falaram com o Torvy antes.
5. **Só pelos caminhos oficiais.** Tudo pela WhatsApp Cloud API com o token do Usuário do sistema. Nada de robô clicando no painel, extensão ou login com senha de pessoa.
6. **LGPD.** Dados de saúde só com consentimento; "apagar meus dados" apaga tudo; nenhum dado é usado para treinar IA; o relatório tem o rodapé LGPD.

## Ritmo de atualizações

- Juntar várias correções num PR só e implantar **no máximo uma vez por semana** (antes foram mais de 20 em 4 dias).
- Não mexer em configurações da Meta (webhook, tokens, usuários do sistema, chave secreta) junto com uma implantação, e nunca várias vezes no mesmo dia.
- Com o portfólio em análise, não criar app, portfólio ou número novo para contornar: piora a análise.
