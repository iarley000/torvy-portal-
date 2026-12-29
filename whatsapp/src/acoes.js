// O formato das ações que a IA devolve para o app.
// REGRA: nenhum campo opcional aqui. Cada campo opcional quase dobra a gramática que a Anthropic monta para garantir o JSON;
// com 23 opcionais ela recusava o pedido ("Schema is too complex for compilation", 29/12/2026) e toda pergunta caía na reserva.
// Por isso cada ação é { tipo, dados: [{ nome, conteudo }] } e acoesPlanas() devolve o objeto simples que torvy.js usa.
// Campo novo: acrescente em CAMPOS (e em NUMEROS ou INTEIROS, se for número).
export const TIPOS = ["gasto", "receita", "criar_empresa", "meta_empresa", "agendar", "desmarcar", "tarefa", "concluir_tarefa", "criar_habito", "habito_feito",
  "refeicao", "peso", "meta_peso", "nota", "memoria", "conta_criar", "conta_paga", "cartao_criar", "cartao_saldo", "cartao_final", "pendencia_ignorar", "criar_projeto", "projeto_nota", "projeto_status", "projeto_etapa", "projeto_etapa_ok", "projeto_prazo", "meta_kcal", "orcamento", "nome", "horario_avisos", "consultar", "lembrete", "apagar_lembrete", "perfil", "apagar", "editar", "simular", "cartao_vencimento", "banco_saldo", "receber_criar", "receber_ok", "meta", "meta_ok"];
export const CAMPOS = ["texto", "valor", "data", "hora", "hora_fim", "titulo", "categoria", "empresa", "projeto", "status", "nota", "dia", "parcelas", "cartao", "pagamento", "bandeira", "kcal", "proteina", "refeicao", "repetir", "campo", "subtipo", "vezes", "antes"];
const NUMEROS = ["valor", "kcal", "proteina"], INTEIROS = ["dia", "parcelas", "vezes", "antes"];

const objeto = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });
export const FORMATO = {
  type: "json_schema",
  schema: objeto({
    acoes: { type: "array", items: objeto({
      tipo: { type: "string", enum: TIPOS },
      dados: { type: "array", items: objeto({ nome: { type: "string", enum: CAMPOS }, conteudo: { type: "string" } }) },
    }) },
    resposta: { type: "string" },
  }),
};
export const COMO_ESCREVER_ACOES = `Como escrever cada ação: "tipo" e a lista "dados", com um item {"nome", "conteudo"} para cada campo. Só os campos que a pessoa informou ou que você calculou; campo sem valor fica fora da lista. "conteudo" é sempre texto entre aspas; número vai só com algarismos e ponto decimal ("1250.5"). Exemplo, "gastei 20 no uber e me lembra da luz às 18h":
{"acoes":[{"tipo":"gasto","dados":[{"nome":"valor","conteudo":"20"},{"nome":"texto","conteudo":"uber"},{"nome":"categoria","conteudo":"Transporte"}]},{"tipo":"lembrete","dados":[{"nome":"texto","conteudo":"pagar a luz"},{"nome":"hora","conteudo":"18:00"}]}],"resposta":""}`;

// "1250.5", "1.250,50", "R$ 20", "2 mil", "82,5 kg" viram número. O que não for um número só vira null (o app pergunta em vez de chutar).
export function numeroDe(x) {
  if (typeof x === "number") return Number.isFinite(x) ? x : null;
  const m = String(x ?? "").trim().match(/^(?:R\$)?\s*(-?\d[\d.,]*)\s*(mil)?\s*(?:reais|kg|kcal|cal|g|x|vezes|%)?\.?$/i);
  if (!m) return null;
  let s = m[1].replace(/[.,]$/, "");
  if (s.includes(",")) s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s) * (m[2] ? 1000 : 1);
  return Number.isFinite(n) ? n : null;
}
// Aceita o formato novo ({ tipo, dados }) e o simples ({ tipo, valor, texto… }), que a IA ainda pode mandar sem o formato fixo.
export function acoesPlanas(lista) {
  return (Array.isArray(lista) ? lista : []).filter((a) => a && typeof a === "object" && TIPOS.includes(a.tipo)).map((a) => {
    const pares = Array.isArray(a.dados) ? a.dados.map((d) => [d?.nome, d?.conteudo]) : Object.entries(a.dados && typeof a.dados === "object" ? { ...a, ...a.dados } : a);
    const o = { tipo: a.tipo };
    for (const [nome, v] of pares) {
      if (!CAMPOS.includes(nome) || nome in o || v == null || typeof v === "object" || String(v).trim() === "") continue;
      if (NUMEROS.includes(nome) || INTEIROS.includes(nome)) {
        const n = numeroDe(v);
        if (n != null) o[nome] = INTEIROS.includes(nome) ? Math.round(n) : n;
        else if (a.tipo === "perfil" && nome === "valor") o.texto ??= String(v).trim();
      } else o[nome] = String(v).trim();
    }
    return o;
  });
}
