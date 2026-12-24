// Free email list and reader questions for biblestruth.com.
// POST {action:"subscribe", email, lang, interests[]} · {action:"question", question, name?, email?} · {action:"unsubscribe", token}
// Public endpoint: validates input, rate-limits by hashed IP, never returns stored data.
import { createClient } from "jsr:@supabase/supabase-js@2";

const ORIGINS = ["https://biblestruth.com", "https://www.biblestruth.com", "https://croberts203.github.io", "http://localhost:8765"];
const cors = (o: string | null) => ({ "Access-Control-Allow-Origin": o && ORIGINS.includes(o) ? o : ORIGINS[0], "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Allow-Headers": "content-type", "Vary": "Origin" });
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max) : "");
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[a-z]{2,24}$/i;
const INTERESTS = ["digest", "guides", "qa", "early"];
// Ask the newsletter function to email (confirmation or mailbag alert). Fire-and-forget; failures never block the visitor.
async function notify(db: ReturnType<typeof createClient>, action: string, id: number) {
  try {
    const { data } = await db.from("app_config").select("value").eq("key", "cron_secret").maybeSingle();
    if (data) await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/bible-newsletter", { method: "POST", headers: { "content-type": "application/json", "x-cron-secret": data.value }, body: JSON.stringify({ action, id }) });
  } catch (_) { /* ignore */ }
}
async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s + "bible-sources-salt"));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  const h = { ...cors(origin), "content-type": "application/json" };
  const out = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: h });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "POST") return out({ error: "POST only" }, 405);
  let body: Record<string, unknown> = {};
  try { body = await req.json(); } catch { return out({ error: "Bad request" }, 400); }
  if (clean(body.website, 10)) return out({ ok: true }); // honeypot
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const ip_hash = await sha(req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown");
  const since = new Date(Date.now() - 3600_000).toISOString();
  const action = clean(body.action, 20);

  if (action === "subscribe") {
    const email = clean(body.email, 254).toLowerCase();
    if (!EMAIL.test(email)) return out({ error: "Please enter a valid email address." }, 400);
    const { count } = await db.from("subscribers").select("id", { count: "exact", head: true }).eq("ip_hash", ip_hash).gte("created_at", since);
    if ((count ?? 0) >= 5) return out({ error: "Too many sign-ups from here; please try again later." }, 429);
    const interests = Array.isArray(body.interests) ? body.interests.map((x) => clean(x, 20)).filter((x) => INTERESTS.includes(x)) : INTERESTS;
    const { data: row, error } = await db.from("subscribers").upsert({ email, site: "biblestruth", lang: clean(body.lang, 10) || null, interests, early_access: interests.includes("early"), ip_hash, unsubscribed_at: null },
      { onConflict: "email,site" }).select("id").single();
    if (error) return out({ error: "Could not save right now." }, 500);
    if (row) await notify(db, "confirm-email", row.id);
    return out({ ok: true });
  }
  if (action === "question") {
    const question = clean(body.question, 3000);
    if (question.length < 10) return out({ error: "Please write your question in a sentence or two." }, 400);
    const { count } = await db.from("reader_questions").select("id", { count: "exact", head: true }).eq("ip_hash", ip_hash).gte("created_at", since);
    if ((count ?? 0) >= 5) return out({ error: "Thanks! You've sent several questions; please try again in an hour." }, 429);
    const email = clean(body.email, 254).toLowerCase();
    const { data: row, error } = await db.from("reader_questions").insert({ question, name: clean(body.name, 120) || null, email: EMAIL.test(email) ? email : null, lang: clean(body.lang, 10) || null, ip_hash }).select("id").single();
    if (error) return out({ error: "Could not save right now." }, 500);
    if (row) await notify(db, "question-alert", row.id);
    return out({ ok: true });
  }
  if (action === "unsubscribe") {
    const token = clean(body.token, 64);
    if (!/^[0-9a-f]{32}$/.test(token)) return out({ error: "Invalid link." }, 400);
    await db.from("subscribers").update({ unsubscribed_at: new Date().toISOString() }).eq("unsub_token", token);
    return out({ ok: true });
  }
  return out({ error: "Unknown action" }, 400);
});
