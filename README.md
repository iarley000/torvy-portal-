# Torvy

Assessor pessoal: finanças, contas, empresas, agenda, rotina, dieta e notas, pelo app e pelo WhatsApp.

- **App:** pasta [`app/`](app/), publicado no GitHub Pages em https://torvy.com.br/app/ (também https://iarley000.github.io/torvy-portal-/app/). Só abre com usuário e senha.
- **WhatsApp:** pasta [`whatsapp/`](whatsapp/), um Cloudflare Worker que recebe texto, áudio e foto pela API oficial do WhatsApp, entende os mesmos comandos do app e guarda os dados que o app sincroniza. Passo a passo em [`whatsapp/COMO-LIGAR.md`](whatsapp/COMO-LIGAR.md).
- **Portal de criação:** a página inicial (`index.html`), com as etapas para abrir a empresa e lançar o app.

Nenhuma chave, senha ou dado pessoal fica neste repositório. Eles ficam só no Cloudflare e no aparelho de quem usa.

Para gerar de novo o arquivo do Worker depois de mudar `whatsapp/src/`: `cd whatsapp && npm install && npm run build`.

Valores conferidos em 12/12/2026; os marcados como estimativa variam. Não substitui contador ou advogado.
