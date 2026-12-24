// Fly Bench weekly email (function slug: "newsletter").
// Reconstructed 2026-12-24 after it was accidentally overwritten; behaviour matches the tables and cron jobs it uses:
//  POST {action:"subscribe", email, source?}  from the Fly Bench app (Authorization bearer = the signed-in user, optional)
//  GET|POST ?unsub=<token>                    one-click unsubscribe
//  POST {action:"run"}                        hourly (pg_cron "newsletter-hourly"): reads the Pattern of the Month RSS on
//                                             flytyingrecipes.org, records new posts, and emails each unfinished, non-skipped post
//                                             to active subscribers who haven't had it (newsletter_deliveries). Publishing on
//                                             Squarespace is the approval step. "newsletter-recycle-weekly" re-queues an older post.
import { createClient } from "npm:@supabase/supabase-js@2";

const SITE = "https://www.flytyingrecipes.org";
const APP = "https://app.flytyingrecipes.org";
const RSS = `${SITE}/pattern-of-the-month?format=rss`;
const FN_URL = `${Deno.env.get("SUPABASE_URL")}/functions/v1/newsletter`;
const RESEND_KEY = Deno.env.get("RESEND_API_KEY") ?? "";
const FROM = Deno.env.get("NEWSLETTER_FROM") ?? "Fly Bench <newsletter@flytyingrecipes.org>";
const REPLY_TO = Deno.env.get("NEWSLETTER_REPLY_TO") ?? "chris@flytyingrecipes.org";
const POSTAL = "1879 Willesdon Dr. West, Jacksonville, FL 32246"; // CAN-SPAM
const DAILY_CAP = Number(Deno.env.get("NEWSLETTER_DAILY_CAP") ?? "50"); // Resend free plan: 100/day shared across all sites

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const validEmail = (e: string) => /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 254;
const page = (title: string, msg: string) => new Response(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · Fly Bench</title>
<body style="margin:0;font-family:system-ui,sans-serif;background:#f6f3ec;color:#14213d"><div style="background:#14213d;padding:14px 20px"><a href="${SITE}" style="color:#f5efe1;text-decoration:none;font-weight:700;font-size:20px">Fly Bench · Tie &amp; Tide</a></div>
<div style="max-width:460px;margin:60px auto;padding:0 24px;text-align:center"><h1 style="font-size:28px">${esc(title)}</h1><p style="font-size:17px;line-height:1.5">${esc(msg)}</p>
<p style="margin-top:28px"><a href="${APP}" style="display:inline-block;background:#14213d;color:#f5efe1;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">Open Fly Bench</a></p></div></body>`, { headers: { "Content-Type": "text/html; charset=utf-8" } });

const tag = (x: string, t: string) => (x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)) || [])[1]?.replace(/^<!\[CDATA\[|\]\]>$/g, "").trim() ?? "";
const strip = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, " ").trim();
async function feed() {
  const r = await fetch(RSS, { headers: { "User-Agent": "FlyBench-newsletter" } });
  if (!r.ok) throw new Error(`RSS ${r.status}`);
  const xml = await r.text();
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
    const it = m[1], desc = tag(it, "description");
    const img = (it.match(/<media:content[^>]+url="([^"]+)"/) || desc.match(/<img[^>]+src="([^"]+)"/) || [])[1] || null;
    return { url: tag(it, "link"), title: strip(tag(it, "title")), excerpt: strip(desc).slice(0, 420), img };
  }).filter((p) => p.url);
}

function email(p: { title: string; url: string; excerpt: string; img: string | null }, unsub: string) {
  const html = `<!doctype html><html><body style="margin:0;background:#f6f3ec;font-family:Arial,Helvetica,sans-serif;color:#14213d">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#fff;border-radius:12px;overflow:hidden">
<tr><td style="background:#14213d;padding:16px 24px;color:#f5efe1;font:700 20px Arial,Helvetica,sans-serif">Fly Bench <span style="font:13px Arial;color:#c8c2b0">· Tie what's biting.</span></td></tr>
${p.img ? `<tr><td><img src="${esc(p.img)}" alt="" width="580" style="display:block;width:100%;height:auto;border:0"></td></tr>` : ""}
<tr><td style="padding:24px;font:16px/1.6 Arial,Helvetica,sans-serif"><h1 style="margin:0 0 12px;font:700 24px/1.25 Arial,Helvetica,sans-serif">${esc(p.title)}</h1><p style="margin:0 0 18px">${esc(p.excerpt)}${p.excerpt.length >= 420 ? "…" : ""}</p>
<p><a href="${esc(p.url)}" style="display:inline-block;background:#14213d;color:#f5efe1;text-decoration:none;font:bold 16px Arial;padding:12px 20px;border-radius:10px">Read the full post</a></p>
<p style="font-size:14px">Recipes, materials and your fish log are in the <a href="${APP}" style="color:#14213d;font-weight:bold">Fly Bench app</a>.</p></td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid #eee;font:12px/1.5 Arial;color:#6b6157">You're getting this because you signed up for Fly Bench emails. <a href="${unsub}" style="color:#6b6157">Unsubscribe</a><br>Fly Tying Recipes · ${esc(POSTAL)}</td></tr>
</table></td></tr></table></body></html>`;
  const text = `${p.title}\n\n${p.excerpt}\n\nRead it: ${p.url}\n\n--\nFly Bench: ${APP}\nUnsubscribe: ${unsub}\nFly Tying Recipes · ${POSTAL}`;
  return { html, text };
}

async function sentLast24h() {
  const { count } = await db.from("newsletter_deliveries").select("*", { count: "exact", head: true }).gt("sent_at", new Date(Date.now() - 864e5).toISOString());
  return count ?? 0;
}

async function run() {
  // 1. record posts we haven't seen
  let items: Awaited<ReturnType<typeof feed>> = [];
  try { items = await feed(); } catch (e) { console.error(e); }
  if (items.length) {
    const { data: known } = await db.from("newsletter_posts").select("url").in("url", items.map((i) => i.url));
    const have = new Set((known ?? []).map((k) => k.url));
    const fresh = items.filter((i) => !have.has(i.url)).map((i) => ({ url: i.url, title: i.title }));
    if (fresh.length) await db.from("newsletter_posts").insert(fresh);
  }
  // 2. send the oldest unfinished, non-skipped post
  const { data: posts } = await db.from("newsletter_posts").select("url,title").is("finished_at", null).eq("skipped", false).order("first_seen", { ascending: true }).limit(1);
  const post = posts?.[0];
  if (!post) return { sent: 0, note: "nothing to send" };
  if (!RESEND_KEY) return { sent: 0, note: "no RESEND_API_KEY" };
  let room = DAILY_CAP - await sentLast24h();
  if (room <= 0) return { sent: 0, note: "daily cap reached; continues next run" };
  const meta = items.find((i) => i.url === post.url) ?? { url: post.url, title: post.title, excerpt: "", img: null };
  const { data: done } = await db.from("newsletter_deliveries").select("subscriber_id").eq("post_url", post.url);
  const doneSet = new Set((done ?? []).map((d) => d.subscriber_id));
  const { data: subs } = await db.from("newsletter_subscribers").select("id,email,token").is("unsubscribed_at", null);
  const todo = (subs ?? []).filter((s) => !doneSet.has(s.id));
  let sent = 0;
  while (todo.length && room > 0) {
    const batch = todo.splice(0, Math.min(100, room));
    const r = await fetch("https://api.resend.com/emails/batch", { method: "POST", headers: { Authorization: `Bearer ${RESEND_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify(batch.map((s) => { const unsub = `${FN_URL}?unsub=${s.token}`; const e = email(meta, unsub);
        return { from: FROM, to: [s.email], reply_to: REPLY_TO, subject: post.title, html: e.html, text: e.text, headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } }; })) });
    if (!r.ok) { console.error("Resend", r.status, await r.text()); return { sent, error: `Resend ${r.status}` }; }
    await db.from("newsletter_deliveries").insert(batch.map((s) => ({ post_url: post.url, subscriber_id: s.id })));
    sent += batch.length; room -= batch.length;
  }
  if (!todo.length) await db.from("newsletter_posts").update({ finished_at: new Date().toISOString() }).eq("url", post.url);
  return { sent, post: post.title, remaining: todo.length };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const u = new URL(req.url);
  const unsub = u.searchParams.get("unsub");
  if (unsub && /^[0-9a-f-]{36}$/i.test(unsub)) {
    await db.from("newsletter_subscribers").update({ unsubscribed_at: new Date().toISOString() }).eq("token", unsub);
    return req.method === "POST" ? new Response("ok") : page("You're unsubscribed", "You won't get Fly Bench emails any more. You can sign up again any time in the app.");
  }
  if (req.method !== "POST") return json({ error: "not found" }, 404);
  let body: any = {}; try { body = await req.json(); } catch { /* empty */ }
  if (body.action === "run") { try { return json(await run()); } catch (e) { console.error(e); return json({ error: String(e) }, 500); } }
  if (body.action === "subscribe") {
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!validEmail(email)) return json({ error: "Please enter a valid email address." }, 400);
    let user_id: string | null = null;
    const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (jwt && jwt.split(".").length === 3) { try { const { data } = await db.auth.getUser(jwt); user_id = data.user?.id ?? null; } catch { /* anon key */ } }
    const source = typeof body.source === "string" && body.source.length < 30 ? body.source : "signup";
    const { data: existing } = await db.from("newsletter_subscribers").select("id").ilike("email", email.replace(/[%_\\]/g, "\\$&")).maybeSingle();
    if (existing) await db.from("newsletter_subscribers").update({ unsubscribed_at: null, ...(user_id ? { user_id } : {}) }).eq("id", existing.id);
    else { const { error } = await db.from("newsletter_subscribers").insert({ email, source, user_id }); if (error) return json({ error: "Couldn't sign you up. Please try again." }, 500); }
    return json({ ok: true });
  }
  return json({ error: "unknown action" }, 400);
});
