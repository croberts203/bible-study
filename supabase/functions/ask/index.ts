// Optional AI proxy for the Ask tab, so visitors don't need their own key.
// Deploy:  supabase functions deploy ask --no-verify-jwt
// Secret:  supabase secrets set ANTHROPIC_API_KEY=sk-ant-...   (billed to your Anthropic account)
// Then put the function URL in site/app/config.js as aiProxyUrl.
const ALLOWED_ORIGINS = ["https://biblestruth.com", "https://www.biblestruth.com", "https://croberts203.github.io"];
const MAX_TOKENS = 1800;
const MODELS = new Set(["claude-sonnet-5-5", "claude-haiku-5-5"]);
const hits = new Map<string, { n: number; t: number }>();   // simple per-IP limit: 30 questions per hour

Deno.serve(async (req) => {
  const origin = req.headers.get("origin") ?? "";
  const cors = { "access-control-allow-origin": ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
    "access-control-allow-headers": "content-type, anthropic-version", "access-control-allow-methods": "POST, OPTIONS" };
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST" || !ALLOWED_ORIGINS.includes(origin)) return new Response("Forbidden", { status: 403, headers: cors });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0] ?? "?";
  const now = Date.now(), h = hits.get(ip);
  if (h && now - h.t < 3600_000 && h.n >= 30) return new Response("Too many questions — try again later.", { status: 429, headers: cors });
  hits.set(ip, h && now - h.t < 3600_000 ? { n: h.n + 1, t: h.t } : { n: 1, t: now });
  const body = await req.json();
  body.max_tokens = Math.min(body.max_tokens ?? MAX_TOKENS, MAX_TOKENS);
  if (!MODELS.has(body.model)) body.model = "claude-sonnet-5-5";
  const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST",
    headers: { "content-type": "application/json", "anthropic-version": "2023-06-01", "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")! },
    body: JSON.stringify(body) });
  return new Response(r.body, { status: r.status, headers: { ...cors, "content-type": r.headers.get("content-type") ?? "text/event-stream" } });
});
