// Cloudflare Worker que guarda a chave da API da Anthropic e responde ao chat do portal.
// A chave NUNCA fica neste arquivo: ela vai em Settings > Variables and Secrets do Worker.
// Segredos necessários no Worker:
//   ANTHROPIC_API_KEY  -> sua chave da API (começa com sk-ant-)
//   SENHA              -> uma senha sua, que você digita uma vez no chat do portal
// Opcional (variável comum): MODELO -> padrão claude-haiku-5-5 (mais barato)

const ORIGENS = ["https://iarley000.github.io"]; // de onde o chat pode chamar
const MAX_TOKENS = 1500;   // tamanho máximo de cada resposta
const MAX_MENSAGENS = 30;  // histórico enviado por pergunta
const MAX_BYTES = 200000;  // tamanho máximo do pedido

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": ORIGENS.includes(origin) ? origin : ORIGENS[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Torvy-Senha",
    "Vary": "Origin",
  };
}
const json = (obj, status, origin) =>
  new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", ...cors(origin) } });

export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin") || "";
    if (req.method === "OPTIONS") return new Response(null, { headers: cors(origin) });
    if (req.method !== "POST") return json({ erro: "Use POST." }, 405, origin);
    if (!ORIGENS.includes(origin)) return json({ erro: "Origem não permitida." }, 403, origin);
    if (!env.SENHA || !iguais(req.headers.get("X-Torvy-Senha") || "", String(env.SENHA))) return json({ erro: "Senha incorreta." }, 401, origin);

    const raw = await req.text();
    if (raw.length > MAX_BYTES) return json({ erro: "Pergunta grande demais." }, 413, origin);
    let body;
    try { body = JSON.parse(raw); } catch { return json({ erro: "Pedido inválido." }, 400, origin); }

    const messages = (Array.isArray(body.messages) ? body.messages : [])
      .filter(m => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .slice(-MAX_MENSAGENS);
    if (!messages.length || messages[messages.length - 1].role !== "user") return json({ erro: "Sem pergunta." }, 400, origin);

    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: env.MODELO || "claude-haiku-5-5",
        max_tokens: MAX_TOKENS,
        system: typeof body.system === "string" ? body.system.slice(0, 120000) : undefined,
        messages,
      }),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) return json({ erro: (data.error && data.error.message) || "Erro na API." }, r.status, origin);
    const text = (data.content || []).filter(c => c.type === "text").map(c => c.text).join("");
    return json({ text, truncado: data.stop_reason === "max_tokens" }, 200, origin);
  },
};

// Compara sem vazar pelo tempo de resposta quantas letras acertou
function iguais(a, b) { let d = a.length ^ b.length; for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0); return d === 0; }
