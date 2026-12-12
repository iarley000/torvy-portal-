# Como ligar a IA no site do GitHub (cerca de R$ 30, uma vez)

A IA do portal no Claude é grátis, mas só funciona dentro do Claude. Para ela responder também em
https://iarley000.github.io/torvy-portal-/ é preciso um intermediário que guarde a chave da API.
O intermediário é um Cloudflare Worker (grátis até 100 mil pedidos por dia). A chave nunca fica no GitHub.

## 1. Chave da API da Anthropic (US$ 5, cerca de R$ 30)
1. Entre em https://console.anthropic.com e crie a conta.
2. Em Billing, compre o crédito mínimo de US$ 5. **Deixe a recarga automática desligada.**
3. Em API Keys, crie uma chave e copie (começa com `sk-ant-`). Não mande essa chave para ninguém.

Com o Claude Haiku, US$ 5 dão para cerca de 3.000 perguntas (estimativa).

## 2. Cloudflare Worker (grátis)
1. Entre em https://dash.cloudflare.com e crie a conta grátis.
2. Vá em **Workers & Pages > Create > Create Worker**, dê o nome `torvy-ia` e clique em Deploy.
3. Clique em **Edit code**, apague tudo, cole o conteúdo do arquivo `cloudflare-worker.js` deste repositório e clique em **Deploy**.
4. Em **Settings > Variables and Secrets**, adicione dois segredos (tipo *Secret*):
   - `ANTHROPIC_API_KEY` = a chave do passo 1
   - `SENHA` = uma senha sua
5. Copie o endereço do Worker, algo como `https://torvy-ia.SEU-NOME.workers.dev`.

## 3. No portal
1. Abra o site do GitHub, toque em **Tirar dúvida**.
2. Cole o endereço do Worker e a senha, e toque em **Salvar e usar a IA**. Fica salvo só no aparelho.

Para trocar a senha ou a chave, mude os segredos no Cloudflare. Para parar todo gasto, apague a chave no console da Anthropic.
