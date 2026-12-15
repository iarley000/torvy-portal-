# Equipe do Torvy: quem responde o quê e quem grava cada dado

O WhatsApp é a porta de entrada. O campo "Acrescentar" e o chat do app usam **o mesmo caminho** (rota `/mensagem` →
`processar()`), então os mesmos especialistas gravam do mesmo jeito, venha a mensagem de onde vier.

| Especialista | Área | Grava (dono do dado) | Só lê | Relatório |
|---|---|---|---|---|
| **Torvy**, seu assessor financeiro pessoal | Finanças | `tx` (gastos e entradas, parcelas), `contas`, `receber`, `cartoes`, `orc`, `emps` | perfil (renda, meta) | Finanças |
| **Rafael**, seu personal de treino | Treino | hábitos de treino (`hab` com nome de treino), `peso`, nota "Plano de treino" | perfil (rotina) | Treino |
| **Marina**, sua nutricionista de bolso | Dieta | `meals`, `metaKcal`, lembretes de água/refeição/suplemento (só com consentimento de saúde) | `peso` | Dieta |
| **Bruno**, seu organizador de rotina | Rotina e agenda | `ev`, `tasks`, hábitos que não são treino, `projetos`, `notes`, `lembretes` | — | Rotina e agenda |

Regras que evitam conflito:

1. **Um dono por dado.** `depDaAcao()` em `src/torvy.js` decide o departamento de cada ação; a resposta sai com o cabeçalho de quem gravou (`*Nome · Área*`). Mensagem com várias áreas responde em blocos, um por especialista (`aplicarPorDep`).
2. **Um caminho de gravação.** Todo gasto passa por `novoGasto()` e toda entrada por `novaEntrada()` (atalho rápido, IA e app). Valores brasileiros (`num`), datas (`lerGastoTexto`), parcelas (1 lançamento por mês) e cartão citado (`cartaoAuto`, nunca número) ficam num lugar só.
3. **Sem duplicar.** Mesmo valor, mesma data, descrição parecida e mesmo cartão em até 20 minutos = já anotado (print e texto da mesma compra viram um lançamento). "outro" força um novo.
4. **Gravação com versão.** `gravar()` só grava se ninguém gravou antes (`u`), e tenta de novo até 4 vezes. O app junta em 3 vias com a "foto" do servidor.
5. **A IA não inventa.** Frases do tipo "registrei/agendei" da IA são tiradas quando a ação não foi aplicada; quem confirma é o código.
6. **Cada pessoa no seu estado.** Dono em `estado`, convidado em `estado:<DDD+8 dígitos>`; testes com 150 pessoas ao mesmo tempo não misturam nada.

Os relatórios (`relatorios/torvy-relatorio.js`) são o mesmo código no app e no servidor: cada especialista se apresenta
com o nome da pessoa, mostra os números do período ("a partir de 14/12/2026"), a leitura dele e os próximos passos,
com a marca Torvy, a assinatura e o rodapé da LGPD.
