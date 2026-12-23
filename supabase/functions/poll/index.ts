// Reader polls for biblestruth.com (Difficult passages, Good Ideas).
// GET  ?poll=hard&item=ID            -> { counts: [n0..n5], total }
// POST { poll, item, choice, voter } -> records or changes this reader's vote, returns the new counts.
// Anonymous: the voter id is a random id kept in the reader's browser; IPs are only stored hashed, for rate limiting.
import { createClient } from "jsr:@supabase/supabase-js@2";

const ORIGINS = ["https://biblestruth.com", "https://www.biblestruth.com", "https://croberts203.github.io", "http://localhost:8765", "http://localhost:8799"];
const cors = (o: string | null) => ({
  "Access-Control-Allow-Origin": o && ORIGINS.includes(o) ? o : ORIGINS[0],
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
  "Vary": "Origin",
});
const POLLS = new Set(["hard", "firsts"]);
const okItem = (s: unknown): s is string => typeof s === "string" && /^[A-Za-z0-9_:.-]{1,80}$/.test(s);
async function sha(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s + "bible-sources-poll"));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  const h = { ...cors(origin), "content-type": "application/json", "cache-control": "no-store" };
  const out = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: h });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const tally = async (poll: string, item: string) => {
    const { data, error } = await db.rpc("poll_tally", { p_poll: poll, p_item: item });
    if (error) throw error;
    const counts = [0, 0, 0, 0, 0, 0];
    for (const r of data || []) counts[r.choice] = Number(r.n);
    return { counts, total: counts.reduce((a, b) => a + b, 0) };
  };
  try {
    if (req.method === "GET") {
      const u = new URL(req.url);
      const poll = u.searchParams.get("poll") || "", item = u.searchParams.get("item");
      if (!POLLS.has(poll) || !okItem(item)) return out({ error: "Bad request" }, 400);
      return out(await tally(poll, item));
    }
    if (req.method !== "POST") return out({ error: "Method not allowed" }, 405);
    const b = await req.json().catch(() => ({}));
    const { poll, item, choice, voter } = b as Record<string, unknown>;
    if (typeof poll !== "string" || !POLLS.has(poll) || !okItem(item) || !Number.isInteger(choice) || (choice as number) < 0 || (choice as number) > 5
      || typeof voter !== "string" || !/^[A-Za-z0-9-]{8,64}$/.test(voter)) return out({ error: "Bad request" }, 400);
    const ip_hash = await sha(req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown");
    const since = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await db.from("poll_votes").select("item", { count: "exact", head: true }).eq("ip_hash", ip_hash).gte("updated_at", since);
    if ((count ?? 0) >= 120) return out({ error: "Too many votes from this connection; please try again later." }, 429);
    const { error } = await db.from("poll_votes").upsert({ poll, item, voter, choice, ip_hash, updated_at: new Date().toISOString() }, { onConflict: "poll,item,voter" });
    if (error) throw error;
    return out(await tally(poll, item as string));
  } catch (_e) {
    return out({ error: "Could not reach the poll right now." }, 500);
  }
});

