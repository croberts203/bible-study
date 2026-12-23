// Receives "Suggest a correction" messages from biblestruth.com and quransources.com and stores them in public.corrections.
// Public endpoint: validates input, limits each visitor to 8 suggestions an hour, and never returns stored data.
import { createClient } from "jsr:@supabase/supabase-js@2";

const ORIGINS = ["https://biblestruth.com", "https://www.biblestruth.com", "https://quransources.com", "https://www.quransources.com", "http://quransources.com", "https://croberts203.github.io", "http://localhost:8765", "http://localhost:8799"];
const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && ORIGINS.includes(origin) ? origin : ORIGINS[0],
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
  "Vary": "Origin",
});
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max) : "");

async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s + "bible-sources-salt"));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  const h = { ...cors(origin), "content-type": "application/json" };
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "POST only" }), { status: 405, headers: h });
  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { return new Response(JSON.stringify({ error: "Bad request" }), { status: 400, headers: h }); }
  if (clean(body.website, 10)) return new Response(JSON.stringify({ ok: true }), { headers: h }); // honeypot: bots fill hidden fields
  const message = clean(body.message, 4000);
  if (message.length < 3) return new Response(JSON.stringify({ error: "Please write a few words about what should change." }), { status: 400, headers: h });
  const site = origin && origin.includes("quransources") ? "quransources" : "biblestruth";
  const page = clean(body.page, 300) || "unknown";
  const row = {
    page: site === "quransources" && !page.startsWith("quransources:") ? "quransources:" + page : page,
    item: clean(body.item, 200) || null,
    title: clean(body.title, 300) || null,
    message,
    contact: clean(body.contact, 200) || null,
    lang: clean(body.lang, 10) || null,
    ip_hash: await sha(req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown"),
  };
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await db.from("corrections").select("id", { count: "exact", head: true }).eq("ip_hash", row.ip_hash).gte("created_at", since);
  if ((count ?? 0) >= 8) return new Response(JSON.stringify({ error: "Thank you! You've sent several suggestions already; please try again in an hour." }), { status: 429, headers: h });
  const { error } = await db.from("corrections").insert(row);
  if (error) return new Response(JSON.stringify({ error: "Could not save right now." }), { status: 500, headers: h });
  return new Response(JSON.stringify({ ok: true }), { headers: h });
});

