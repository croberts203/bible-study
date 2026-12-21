// Optional AI proxy for the Ask tab, so visitors don't need their own key.
// Deploy:  supabase functions deploy ask --no-verify-jwt
// Secret:  supabase secrets set ANTHROPIC_API_KEY=sk-ant-...   (billed to your Anthropic account)
// Then put the function URL in site/app/config.js as aiProxyUrl.
const ALLOWED_ORIGINS = ["https://biblestruth.com", "https://www.biblestruth.com", "https://croberts203.github.io"];
const MAX_TOKENS = 10000;
const MODEL = "claude-haiku-5-5";   // the fast, low-cost model keeps the bill small for a public site
const hits = new Map<string, { n: number; t: number }>();   // simple per-IP limit: 30 questions per hour
const DAILY_CAP = Number(Deno.env.get("BIBLEFACTS_DAILY_CAP") ?? 400);   // all visitors together, per day (US Eastern); caps the Anthropic bill
// Counts today's questions in the database (table biblefacts_usage); returns false once the cap is reached.
async function underDailyCap(): Promise<boolean> {
  const url = Deno.env.get("SUPABASE_URL"), svc = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !svc) return true;
  try {
    const r = await fetch(`${url}/rest/v1/rpc/biblefacts_bump`, { method: "POST",
      headers: { "content-type": "application/json", apikey: svc, authorization: `Bearer ${svc}` }, body: JSON.stringify({ cap: DAILY_CAP }) });
    if (!r.ok) return true;          // never block visitors because the counter itself failed
    return (await r.json()) !== -1;
  } catch { return true; }
}

// Fallback when the Anthropic key is missing or rejected: the same open-weight service Fish Tails uses
// (OpenAI-compatible, secret FISHTAILS_API_KEY), answered in Anthropic's format so the page needs no change.
const textOf = (c: unknown): string => typeof c === "string" ? c : Array.isArray(c) ? c.map((b: any) => b?.text ?? "").join("\n") : "";
async function fallback(body: any, cors: Record<string, string>, label: string): Promise<Response> {
  const fk = Deno.env.get("FISHTAILS_API_KEY") ?? Deno.env.get("FISHTALES_API_KEY") ?? "";
  if (!fk) return new Response(`${label} is not available right now.`, { status: 503, headers: cors });
  const base = (Deno.env.get("FISHTAILS_BASE_URL") ?? "https://api.groq.com/openai/v1").replace(/\/$/, "");
  const model = Deno.env.get("FISHTAILS_MODEL") ?? "openai/gpt-oss-120b";
  const sys = textOf(body.system);
  const msgs = (Array.isArray(body.messages) ? body.messages : []).map((m: any) => ({ role: m.role === "assistant" ? "assistant" : "user", content: textOf(m.content) }));
  try {
    const g = await fetch(`${base}/chat/completions`, { method: "POST",
      headers: { Authorization: `Bearer ${fk}`, "content-type": "application/json" },
      body: JSON.stringify({ model, temperature: 0.3, max_tokens: Math.min(Number(body.max_tokens) || 4000, 8000),
        messages: [...(sys ? [{ role: "system", content: sys }] : []), ...msgs] }),
      signal: AbortSignal.timeout(60000) });
    if (!g.ok) { console.error("fallback", g.status, (await g.text()).slice(0, 300)); return new Response(`${label} is not available right now.`, { status: 503, headers: cors }); }
    const d = await g.json();
    const text = String(d?.choices?.[0]?.message?.content ?? "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    const cut = d?.choices?.[0]?.finish_reason === "length";
    if (body.stream === false) return new Response(JSON.stringify({ type: "message", role: "assistant", content: [{ type: "text", text }], stop_reason: cut ? "max_tokens" : "end_turn" }), { headers: { ...cors, "content-type": "application/json" } });
    const ev = (o: unknown) => `data: ${JSON.stringify(o)}\n\n`;
    return new Response(ev({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text } }) + ev({ type: "message_delta", delta: { stop_reason: cut ? "max_tokens" : "end_turn" } }) + ev({ type: "message_stop" }),
      { headers: { ...cors, "content-type": "text/event-stream" } });
  } catch (e) { console.error(e); return new Response(`${label} is not available right now.`, { status: 503, headers: cors }); }
}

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
  if (!(await underDailyCap())) return new Response("BibleFacts has answered its limit of questions for today — please try again tomorrow. Everything else on the site still works.", { status: 429, headers: cors });
  const body = await req.json();
  body.max_tokens = Math.min(body.max_tokens ?? MAX_TOKENS, MAX_TOKENS);
  body.model = MODEL;
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (key) {
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST",
      headers: { "content-type": "application/json", "anthropic-version": "2023-06-01", "x-api-key": key },
      body: JSON.stringify(body) });
    if (r.ok) return new Response(r.body, { status: r.status, headers: { ...cors, "content-type": r.headers.get("content-type") ?? "text/event-stream" } });
    console.error("anthropic", r.status, (await r.text()).slice(0, 300));
  }
  return fallback(body, cors, "BibleFacts");
});
