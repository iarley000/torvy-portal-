# Ligar a página E-mail ao Outlook

A página E-mail usa a integração oficial da Microsoft (Microsoft Graph). O cadastro é feito uma vez, pelo dono do Torvy. Depois, cada pessoa liga a própria conta dentro do app.

## 1. Cadastro na Microsoft

1. Abra https://entra.microsoft.com e entre com a sua conta. Conta pessoal sem diretório precisa abrir antes uma conta gratuita do Azure, que no Brasil pede cartão de crédito para conferir a identidade.
2. **Registros de aplicativo > Novo registro**.
3. Nome: `Torvy`.
4. Tipos de conta com suporte: **qualquer diretório organizacional e contas pessoais da Microsoft**.
5. URI de redirecionamento: tipo **Web**, endereço `https://torvy.iarleyassis.workers.dev/email/retorno`.
6. Registrar e copiar o **ID do aplicativo (cliente)**.

## 2. Permissões

**Permissões de API > Adicionar > Microsoft Graph > Permissões delegadas**: `User.Read`, `Mail.ReadWrite`, `Mail.Send`, `offline_access`, `openid`, `email`, `profile`.

## 3. Segredo

**Certificados e segredos > Novo segredo do cliente**. Copie o **Valor** na hora (ele só aparece uma vez) e anote a data em que vence. Nunca coloque esse valor no repositório nem em conversas.

## 4. Cloudflare

No Worker, em **Configurações > Variáveis e segredos**:

| Nome | Tipo | Valor |
|---|---|---|
| `OUTLOOK_ID` | Texto | ID do aplicativo (cliente) |
| `OUTLOOK_SEGREDO` | Segredo | Valor do segredo |

Opcionais: `OUTLOOK_TENANT` (padrão `common`) e `OUTLOOK_RETORNO` (se o endereço do Worker mudar; precisa ser igual ao cadastrado na Microsoft).

Cole o código novo, toque em **Implantar** e abra `/saude`. Deve aparecer "E-mail do Outlook: pronto para ligar contas".

## 5. No app

Menu > **E-mail** > **Ligar minha conta**. A Microsoft pode avisar que o aplicativo não foi verificado: isso é normal enquanto o Torvy não tem empresa verificada lá.

## Se der erro

| Mensagem | O que fazer |
|---|---|
| A chave do Torvy na Microsoft venceu ou está errada | Crie outro segredo e troque `OUTLOOK_SEGREDO`. Confira se copiou o Valor, não o ID do segredo |
| `redirect_uri` não corresponde (site da Microsoft) | O endereço do item 1.5 precisa ser exatamente igual |
| Entre de novo nesta conta | A autorização venceu (90 dias sem usar), a senha mudou ou o acesso foi cancelado. Toque em Entrar de novo |
