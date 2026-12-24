// Bible Sources email: confirmation + welcome (with the free guide), mailbag alerts, and the weekly digest.
// Function slug: bible-newsletter. Sends through Resend (RESEND_API_KEY, shared account) once BIBLE_NEWSLETTER_READY=1; until then every send is skipped and logged.
//
// GET  ?confirm=TOKEN      subscriber confirms → welcome email with the PDF guide → redirect to /blog/confirmed.html
// GET  ?unsubscribe=TOKEN  one-click unsubscribe → /blog/unsubscribed.html
// GET  ?approve=TOKEN      Chris approves this week's digest → it goes to all confirmed subscribers
// POST {action:"confirm-email", id}   (internal, called by `subscribe`) send the confirmation email
// POST {action:"question-alert", id}  (internal) tell Chris a reader question arrived
// POST {action:"digest"}              (pg_cron, weekly) build the digest DRAFT and email Chris a preview with an approve link
// Internal POSTs must carry header x-cron-secret = app_config.cron_secret.
import { createClient } from "jsr:@supabase/supabase-js@2";

const SITE = "https://biblestruth.com";
const FN = "https://rkxzfzzjzrnkiyopbdke.supabase.co/functions/v1/bible-newsletter";
const FROM = "Bible Sources <newsletter@biblestruth.com>";
const OWNER = "chris@biblestruth.com";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

async function send(msgs: { to: string; subject: string; html: string; text?: string; headers?: Record<string, string> }[]) {
  const key = Deno.env.get("RESEND_API_KEY");
  // Off until biblestruth.com is verified in Resend (then set BIBLE_NEWSLETTER_READY=1). The Resend account is shared with
  // Fly Bench, Grain & Kerf and others (free plan: 100 emails/day for the whole account), so this site stays under DAILY_CAP.
  if (!key || Deno.env.get("BIBLE_NEWSLETTER_READY") !== "1") { console.log("bible newsletter sending is off; skipped", msgs.length, "emails"); return { skipped: true, sent: 0 }; }
  const cap = Number(Deno.env.get("BIBLE_NEWSLETTER_DAILY_CAP") ?? "30");
  const since = new Date(Date.now() - 864e5).toISOString();
  const { count: c1 } = await db.from("subscribers").select("id", { count: "exact", head: true }).gt("confirm_sent_at", since);
  const { data: dg } = await db.from("digests").select("recipients").gt("sent_at", since);
  const used = (c1 ?? 0) + (dg ?? []).reduce((n, d) => n + (d.recipients ?? 0), 0);
  if (used + msgs.length > cap && msgs.length > 1) { console.log("daily cap would be exceeded", used, msgs.length); return { skipped: true, sent: 0 }; }
  let sent = 0;
  for (let i = 0; i < msgs.length; i += 100) {
    const batch = msgs.slice(i, i + 100).map((m) => ({ from: FROM, reply_to: OWNER, ...m }));
    const r = await fetch("https://api.resend.com/emails/batch", { method: "POST", headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" }, body: JSON.stringify(batch) });
    if (!r.ok) { console.log("resend error", r.status, await r.text()); break; }
    sent += batch.length;
  }
  return { skipped: false, sent };
}

const frame = (title: string, body: string, unsubToken?: string) => `<!DOCTYPE html><html><body style="margin:0;background:#faf8f3;font-family:Georgia,serif;color:#1d2330">
<div style="max-width:600px;margin:0 auto;background:#fff;border:1px solid #e4dfd3">
<div style="background:#1f2a44;color:#fff;padding:14px 20px;font:600 17px system-ui,sans-serif">📖 Bible Sources <span style="font-weight:400;color:#c9d2e6;font-size:13px">· biblestruth.com</span></div>
<div style="padding:20px 22px;font-size:16px;line-height:1.6"><h1 style="font-size:22px;margin:0 0 12px">${esc(title)}</h1>${body}</div>
<div style="padding:14px 22px;border-top:1px solid #eee;font:12px system-ui,sans-serif;color:#6b7385">You're getting this because you subscribed at biblestruth.com.
${unsubToken ? ` <a href="${FN}?unsubscribe=${unsubToken}" style="color:#6b7385">Unsubscribe</a> ·` : ""} <a href="${SITE}/privacy.html#email" style="color:#6b7385">Privacy</a> · Reply to reach us.</div></div></body></html>`;
const btn = (href: string, label: string) => `<p><a href="${href}" style="display:inline-block;background:#1f2a44;color:#fff;text-decoration:none;padding:10px 16px;border-radius:6px;font:600 15px system-ui,sans-serif">${esc(label)}</a></p>`;

// A short, rotating "verse of the week" — reference, why it is interesting, and a link to read it in the original.
const VERSES = [
  ["Isaiah 7:14", "Isa/7", "Hebrew almah ('young woman') became Greek parthenos ('virgin') in the Septuagint — the wording Matthew quotes."],
  ["Psalm 22:16", "Ps/22", "'They pierced my hands and feet' or 'like a lion my hands and feet'? The Hebrew manuscripts and the Greek differ."],
  ["Deuteronomy 32:8", "Deut/32", "The Dead Sea Scrolls and the Septuagint read 'sons of God' where later Hebrew copies read 'sons of Israel'."],
  ["Genesis 1:1", "Gen/1", "Bereshit bara Elohim — a plural-looking word for God with a singular verb."],
  ["John 1:1", "John/1", "'The Word was God' — the Greek word order and the missing article have been debated for centuries."],
  ["Amos 9:12", "Amos/9", "'Edom' in Hebrew, 'humankind' in Greek — and Acts 15 quotes the Greek."],
  ["Mark 16:8", "Mark/16", "The oldest manuscripts end here: 'for they were afraid'."],
  ["Hebrews 10:5", "Heb/10", "'A body you prepared for me' comes from the Greek of Psalm 40, not the Hebrew 'ears you have dug'."],
  ["Numbers 6:24–26", "Num/6", "The priestly blessing — on silver amulets from about 600 BC, the oldest surviving biblical text."],
  ["Psalm 151", "Ps/150", "In the Septuagint and found in Hebrew among the Dead Sea Scrolls; part of Orthodox Bibles."],
  ["1 John 5:7", "1John/5", "The 'Johannine Comma' about three witnesses in heaven is absent from every early Greek manuscript."],
  ["Jeremiah 10:11", "Jer/10", "A single verse written in Aramaic in the middle of a Hebrew book."],
];
const weekKey = (d = new Date()) => { const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return `${t.getUTCFullYear()}-W${String(Math.ceil(((+t - +y) / 864e5 + 1) / 7)).padStart(2, "0")}`; };

async function buildDigest() {
  const week = weekKey();
  const xml = await (await fetch(`${SITE}/blog/feed.xml`)).text();
  const since = Date.now() - 7 * 864e5;
  const items = [...xml.matchAll(/<item><title>(.*?)<\/title><link>(.*?)<\/link>.*?<pubDate>(.*?)<\/pubDate><description>(.*?)<\/description><\/item>/g)]
    .map((m) => ({ title: m[1], link: m[2], date: Date.parse(m[3]), desc: m[4] })).filter((x) => x.date >= since);
  const n = parseInt(week.slice(-2), 10);
  const [ref, path, note] = VERSES[n % VERSES.length];
  const posts = items.length ? items.map((p) => `<h3 style="margin:16px 0 4px;font-size:18px"><a href="${p.link}" style="color:#1f2a44">${p.title}</a></h3><p style="margin:0">${p.desc}</p>`).join("")
    : `<p>No new posts this week — browse <a href="${SITE}/blog/">the blog archive</a> or <a href="${SITE}/app/#/mustread">our must-read list</a>.</p>`;
  const body = `<h2 style="font:600 15px system-ui,sans-serif;color:#5a4d2e;text-transform:uppercase;letter-spacing:.04em">New on the blog</h2>${posts}
<h2 style="font:600 15px system-ui,sans-serif;color:#5a4d2e;text-transform:uppercase;letter-spacing:.04em;margin-top:22px">Verse of the week: ${esc(ref)}</h2><p>${esc(note)}</p>
${btn(`${SITE}/app/#/read/${path}`, `Read ${ref} in Hebrew or Greek`)}
<p style="font-size:14px">Have a question for the Reader Mailbag? <a href="${SITE}/blog/#ask">Send it here</a>.</p>`;
  const subject = items.length ? `${items[0].title} — Bible Sources weekly` : `Verse of the week: ${ref} — Bible Sources weekly`;
  return { week, subject, body };
}

const page = (msg: string) => new Response(`<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="font:17px Georgia,serif;max-width:560px;margin:3rem auto;padding:0 1rem"><h2>📖 Bible Sources</h2><p>${msg}</p><p><a href="${SITE}/blog/">Back to the blog</a></p></body>`, { headers: { "content-type": "text/html; charset=utf-8" } });

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const tok = (k: string) => { const v = url.searchParams.get(k) || ""; return /^[0-9a-f]{32}$/.test(v) ? v : ""; };

  if (req.method === "GET") {
    if (url.searchParams.has("confirm")) {
      const t = tok("confirm"); if (!t) return page("That link isn't valid.");
      const { data } = await db.from("subscribers").select("id,email,confirmed").eq("unsub_token", t).maybeSingle();
      if (!data) return page("That link isn't valid.");
      if (!data.confirmed) {
        await db.from("subscribers").update({ confirmed: true, confirmed_at: new Date().toISOString(), unsubscribed_at: null }).eq("id", data.id);
        await send([{ to: data.email, subject: "Welcome to Bible Sources — your free guide inside", headers: { "List-Unsubscribe": `<${FN}?unsubscribe=${t}>` },
          html: frame("Welcome — here is your free guide", `<p>Thanks for confirming. As promised, here is your field guide to the oldest Bible manuscripts:</p>
${btn(`${SITE}/guides/oldest-manuscripts.pdf`, "Download the PDF guide")}
<p>What to expect: a weekly digest with new posts and a verse of the week in the original Hebrew or Greek, more free guides as we make them, a monthly Reader Mailbag (<a href="${SITE}/blog/#ask">send a question</a>), and early access to new tools.</p>`, t) }]);
      }
      return Response.redirect(`${SITE}/blog/confirmed.html`, 302);
    }
    if (url.searchParams.has("unsubscribe")) {
      const t = tok("unsubscribe"); if (t) await db.from("subscribers").update({ unsubscribed_at: new Date().toISOString() }).eq("unsub_token", t);
      return Response.redirect(`${SITE}/blog/unsubscribed.html`, 302);
    }
    if (url.searchParams.has("approve")) {
      // Two steps, so an email scanner that pre-opens links can't send the digest by itself.
      const t = tok("approve"); if (!t) return page("That link isn't valid.");
      const { data: d } = await db.from("digests").select("subject,status,recipients").eq("approve_token", t).maybeSingle();
      if (!d) return page("That link isn't valid.");
      if (d.status === "sent") return page(`This digest was already sent to ${d.recipients} subscribers.`);
      return page(`Send "${esc(d.subject)}" to all confirmed subscribers?</p><form method="post" action="${FN}?approve=${t}"><button style="font:600 16px system-ui;padding:10px 18px;background:#1f2a44;color:#fff;border:0;border-radius:6px">Yes, send it now</button></form><p>`);
    }
    return page("Nothing to do here.");
  }
  if (req.method === "POST" && url.searchParams.has("approve")) {
    {
      const t = tok("approve"); if (!t) return page("That link isn't valid.");
      const { data: d } = await db.from("digests").select("*").eq("approve_token", t).maybeSingle();
      if (!d) return page("That link isn't valid.");
      if (d.status === "sent") return page(`This digest was already sent to ${d.recipients} subscribers.`);
      const { data: subs } = await db.from("subscribers").select("email,unsub_token").eq("confirmed", true).is("unsubscribed_at", null);
      const r = await send((subs || []).map((s) => ({ to: s.email, subject: d.subject, html: frame(d.subject, d.html, s.unsub_token), headers: { "List-Unsubscribe": `<${FN}?unsubscribe=${s.unsub_token}>` } })));
      if (r.skipped) return page("Email sending isn't set up yet (no Resend key), so nothing was sent.");
      await db.from("digests").update({ status: "sent", sent_at: new Date().toISOString(), recipients: r.sent }).eq("id", d.id);
      return page(`Sent "${esc(d.subject)}" to ${r.sent} subscribers.`);
    }
  }

  // Internal POSTs
  const { data: cfg } = await db.from("app_config").select("value").eq("key", "cron_secret").maybeSingle();
  if (!cfg || req.headers.get("x-cron-secret") !== cfg.value) return new Response("forbidden", { status: 403 });
  const body = await req.json().catch(() => ({}));
  if (body.action === "confirm-email") {
    const { data: s } = await db.from("subscribers").select("id,email,unsub_token,confirmed").eq("id", body.id).maybeSingle();
    if (!s || s.confirmed) return Response.json({ ok: true });
    const r = await send([{ to: s.email, subject: "Please confirm your Bible Sources subscription",
      html: frame("One click to confirm", `<p>Please confirm that you'd like Bible Sources emails at this address. Your free PDF guide comes right after.</p>${btn(`${FN}?confirm=${s.unsub_token}`, "Yes, subscribe me")}<p style="font-size:14px;color:#6b7385">If you didn't sign up, ignore this email and nothing more will be sent.</p>`) }]);
    if (!r.skipped) await db.from("subscribers").update({ confirm_sent_at: new Date().toISOString() }).eq("id", s.id);
    return Response.json({ ok: true, ...r });
  }
  if (body.action === "question-alert") {
    const { data: q } = await db.from("reader_questions").select("*").eq("id", body.id).maybeSingle();
    if (!q) return Response.json({ ok: true });
    return Response.json(await send([{ to: OWNER, subject: "New Reader Mailbag question", html: frame("New mailbag question",
      `<p>${esc(q.question).replace(/\n/g, "<br>")}</p><p style="font-size:14px;color:#6b7385">From: ${esc(q.name || "anonymous")}${q.email ? " · " + esc(q.email) : ""} · ${q.lang || ""}</p>`) }]));
  }
  if (body.action === "digest") {
    const { week, subject, body: html } = await buildDigest();
    const { data: existing } = await db.from("digests").select("id,status,approve_token").eq("week", week).maybeSingle();
    if (existing?.status === "sent") return Response.json({ ok: true, note: "already sent" });
    // An unsent draft for this week is rebuilt, so the preview always shows the current posts.
    const row = existing ? (await db.from("digests").update({ subject, html }).eq("id", existing.id).select("id,status,approve_token").single()).data
      : (await db.from("digests").insert({ week, subject, html }).select("id,status,approve_token").single()).data;
    if (!row) return Response.json({ ok: false, note: "could not save draft" });
    const { count } = await db.from("subscribers").select("id", { count: "exact", head: true }).eq("confirmed", true).is("unsubscribed_at", null);
    return Response.json(await send([{ to: OWNER, subject: `[Approve?] ${subject}`, html: frame(`Draft digest for ${week}`,
      `<p style="background:#fde8b0;padding:8px 10px;border-radius:6px;font:14px system-ui,sans-serif">This is a preview. Nothing has gone to subscribers. Click the button to send it to ${count ?? 0} confirmed subscribers, or ignore it to skip this week.</p>
${btn(`${FN}?approve=${row.approve_token}`, `Send to ${count ?? 0} subscribers`)}<hr>${html}`) }]));
  }
  return new Response("unknown action", { status: 400 });
});
