#!/usr/bin/env python3
"""Builds the Bible Sources blog from blog-src/*.md.

Each post starts with a front-matter block:
---
title: ...
date: 2026-12-26
summary: one or two sentences
tags: manuscripts, septuagint
status: draft        # draft | published  — only 'published' posts go live
---
Markdown body. [[Ps 51]]-style links are not needed; use normal links (/app/#/read/Ps/51).

Writes site/blog/index.html, site/blog/<slug>.html, site/blog/feed.xml and adds posts to site/sitemap.xml.
`--preview DIR` also renders drafts into DIR (for review), never into site/.
"""
import datetime, glob, html, json, os, re, sys, urllib.parse
import markdown

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC, OUT, SITE = os.path.join(ROOT, "blog-src"), os.path.join(ROOT, "site", "blog"), "https://biblestruth.com"
esc = lambda s: html.escape(str(s or ""), quote=True)
CSS = re.search(r'CSS = """(.*?)"""', open(os.path.join(ROOT, "scripts", "build_pages.py"), encoding="utf-8").read(), re.S).group(1)
CSS += """
.post-meta{color:#6b7385;font:14px system-ui,sans-serif}.post-list article{border-bottom:1px solid #e4dfd3;padding:.9rem 0}
.post-list h2{font:600 1.25rem Georgia,serif;color:#1d2330;margin:.1rem 0}.post-list h2 a{color:#1d2330;text-decoration:none}
.subbox{background:#fff;border:1px solid #e4dfd3;border-left:4px solid #c9a227;border-radius:8px;padding:1rem 1.1rem;margin:1.6rem 0}
.subbox h3{margin:.1rem 0 .4rem;font:600 1.05rem system-ui,sans-serif}.subbox ul{margin:.3rem 0 .6rem 1.1rem;padding:0;font-size:15px}
.subbox input[type=email],.subbox textarea,.subbox input[type=text]{width:100%;box-sizing:border-box;padding:.55rem .6rem;font:16px system-ui,sans-serif;border:1px solid #c9c2b2;border-radius:6px;margin:.25rem 0}
.subbox button{background:#1f2a44;color:#fff;border:0;border-radius:6px;padding:.55rem 1rem;font:600 15px system-ui,sans-serif;cursor:pointer}
.subbox .ok{color:#2c6e2f;font-weight:600}.subbox .err{color:#a33}.hp{position:absolute;left:-5000px}
.tag{display:inline-block;background:#efe9dc;border-radius:12px;padding:0 .55rem;margin-right:.3rem;font:13px system-ui,sans-serif;color:#5a4d2e}
blockquote{border-left:3px solid #c9a227;margin:1rem 0;padding:.1rem 1rem;color:#3b4660;background:#fffdf6}
@media (prefers-color-scheme:dark){.subbox{background:#1d2230;border-color:#343b4d}.subbox input[type=email],.subbox textarea,.subbox input[type=text]{background:#12151c;color:#e6e6e6;border-color:#3a4256}
.subbox button{background:#c9a227;color:#14171f}.post-list h2 a{color:#e6e6e6}.post-meta{color:#9aa3b5}.post-list article{border-color:#2a3040}.tag{background:#2a2f3c;color:#d9c48a}blockquote{background:#1b1f2a;color:#c8cfdd}.subbox .ok{color:#7fd38a}}
"""
FN = "https://rkxzfzzjzrnkiyopbdke.supabase.co/functions/v1/subscribe"

SUBSCRIBE = f"""<section class="subbox" id="subscribe">
<h3>📬 Get new posts by email — free</h3>
<ul><li><b>Free PDF guides</b> as soon as you sign up, starting with <i>The Oldest Bible Manuscripts: A Field Guide</i></li>
<li><b>A weekly digest</b>: new posts plus a verse of the week in the original Hebrew or Greek</li>
<li><b>Reader Q&amp;A</b>: send a question and we answer the best ones in a monthly mailbag post</li>
<li><b>Early access</b> to new study tools and videos before they are announced</li></ul>
<form onsubmit="return bsSub(event)"><input type="email" name="email" placeholder="you@example.com" required aria-label="Email address">
<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<button type="submit">Subscribe</button> <span class="small">No spam, no selling your address; unsubscribe any time. <a href="/privacy.html#email">Privacy</a></span></form>
<p class="msg small"></p></section>"""

QUESTION = f"""<section class="subbox" id="ask">
<h3>✉ Ask a question for the Reader Mailbag</h3>
<p class="small">About a verse, a manuscript, a translation or anything on the site. We answer the best questions in a monthly post (first name only, or anonymous).</p>
<form onsubmit="return bsAsk(event)"><textarea name="question" rows="4" required placeholder="Your question…" aria-label="Your question"></textarea>
<input type="text" name="name" placeholder="First name (optional)" aria-label="First name"><input type="email" name="email" placeholder="Email if you'd like a reply (optional)" aria-label="Email">
<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true"><button type="submit">Send question</button></form>
<p class="msg small"></p></section>"""

SCRIPT = f"""<script>
async function bsPost(f, body, okHtml){{const m=f.parentNode.querySelector('.msg');m.className='msg small';m.textContent='Sending…';
try{{const r=await fetch('{FN}',{{method:'POST',headers:{{'content-type':'application/json'}},body:JSON.stringify(body)}});const j=await r.json();
if(j.ok){{f.style.display='none';m.className='msg small ok';m.innerHTML=okHtml}}else{{m.className='msg small err';m.textContent=j.error||'Something went wrong.'}}}}
catch(e){{m.className='msg small err';m.textContent='Could not connect. Please try again.'}}return false}}
function bsSub(e){{e.preventDefault();const f=e.target;return bsPost(f,{{action:'subscribe',email:f.email.value,website:f.website.value,lang:(navigator.language||'en').slice(0,2),interests:['digest','guides','qa','early']}},
'✓ Almost done: check your inbox and click the link to confirm. Meanwhile, here is your first free guide: <a href="/guides/oldest-manuscripts.pdf">The Oldest Bible Manuscripts: A Field Guide (PDF)</a>')}}
function bsAsk(e){{e.preventDefault();const f=e.target;return bsPost(f,{{action:'question',question:f.question.value,name:f.name.value,email:f.email.value,website:f.website.value,lang:(navigator.language||'en').slice(0,2)}},
'✓ Thank you — your question is in the mailbag.')}}
</script>"""

def shell(title, desc, url, body, ld=None, og=None):
    og = og or f"{SITE}/share.jpg"
    ldj = f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>' if ld else ""
    return f"""<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)}</title><meta name="description" content="{esc(desc)}"><link rel="canonical" href="{url}">
<link rel="alternate" type="application/rss+xml" title="Bible Sources blog" href="{SITE}/blog/feed.xml">
<meta property="og:type" content="article"><meta property="og:site_name" content="Bible Sources"><meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}"><meta property="og:url" content="{url}"><meta property="og:image" content="{og}">
<meta name="twitter:card" content="summary_large_image"><link rel="icon" href="/icon.svg">{ldj}<style>{CSS}</style></head>
<body><header><div><a href="/">📖 Bible Sources</a> <span class="small" style="color:#c9d2e6">· <a href="/blog/">Blog</a> · <a href="/app/">Open the app</a></span></div></header>
<main>{body}</main><footer><div>© Bible Sources · <a href="/blog/feed.xml">RSS</a> · <a href="mailto:chris@biblestruth.com">chris@biblestruth.com</a> · <a href="/privacy.html">Privacy</a></div><p data-amazon-disclosure style="margin:14px auto 0;padding:0 16px;text-align:center;font-size:14px">As an Amazon Associate I earn from qualifying purchases.</p></footer>{SCRIPT}</body></html>
"""

def load():
    posts = []
    for p in sorted(glob.glob(os.path.join(SRC, "*.md"))):
        raw = open(p, encoding="utf-8").read()
        m = re.match(r"---\n(.*?)\n---\n(.*)", raw, re.S)
        if not m: sys.exit(f"{p}: missing front matter")
        meta = dict(re.findall(r"^(\w+):\s*(.*)$", m.group(1), re.M))
        meta["slug"] = os.path.basename(p)[:-3]
        meta["tags"] = [t.strip() for t in meta.get("tags", "").split(",") if t.strip()]
        meta["html"] = markdown.markdown(m.group(2), extensions=["extra", "smarty"])
        meta["status"] = meta.get("status", "draft").strip()
        posts.append(meta)
    return sorted(posts, key=lambda x: x["date"], reverse=True)

def nice(d): return datetime.date.fromisoformat(d).strftime("%B %-d, %Y")

def post_page(p):
    url = f"{SITE}/blog/{p['slug']}.html"
    ld = {"@context": "https://schema.org", "@type": "BlogPosting", "headline": p["title"][:110], "description": p.get("summary", ""), "datePublished": p["date"],
          "author": {"@type": "Organization", "name": "Bible Sources"}, "publisher": {"@type": "Organization", "name": "Bible Sources", "url": SITE + "/"}, "url": url, "inLanguage": "en"}
    tags = "".join(f'<span class="tag">{esc(t)}</span>' for t in p["tags"])
    body = (f'<p class="crumb"><a href="/blog/">Blog</a></p><h1>{esc(p["title"])}</h1><p class="post-meta">{nice(p["date"])} {tags}</p>'
            f'{p["html"]}{SUBSCRIBE}<p><a class="btn" href="/blog/">More posts ›</a><a class="btn alt" href="/blog/#ask">Ask a question</a></p>')
    return shell(f"{p['title']} | Bible Sources blog", p.get("summary", ""), url, body, ld)

def index_page(posts):
    items = "".join(f'<article><p class="post-meta">{nice(p["date"])}</p><h2><a href="/blog/{p["slug"]}.html">{esc(p["title"])}</a></h2><p>{esc(p.get("summary", ""))}</p></article>' for p in posts)
    body = (f'<h1>Bible Sources blog</h1><p>Short, sourced articles on the Bible\'s manuscripts, the Hebrew and Greek behind the translations, '
            f'the Septuagint and the history around the text — written from the same evidence as <a href="/app/">the app</a>.</p>{SUBSCRIBE}'
            f'<div class="post-list">{items or "<p><i>The first posts are on their way. Subscribe to get them by email.</i></p>"}</div>{QUESTION}')
    return shell("Blog | Bible Sources", "Short, sourced articles on the Bible's manuscripts, translations, the Septuagint and history.", f"{SITE}/blog/", body)

def feed(posts):
    items = "".join(f"<item><title>{esc(p['title'])}</title><link>{SITE}/blog/{p['slug']}.html</link><guid>{SITE}/blog/{p['slug']}.html</guid>"
                    f"<pubDate>{datetime.datetime.fromisoformat(p['date']).strftime('%a, %d %b %Y 12:00:00 +0000')}</pubDate><description>{esc(p.get('summary', ''))}</description></item>" for p in posts)
    return f'<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Bible Sources blog</title><link>{SITE}/blog/</link><description>Short, sourced articles on the Bible\'s manuscripts, translations and history.</description>{items}</channel></rss>'

def main():
    posts = load(); pub = [p for p in posts if p["status"] == "published"]
    os.makedirs(OUT, exist_ok=True)
    for f in glob.glob(os.path.join(OUT, "*.html")): os.remove(f)
    for p in pub: open(os.path.join(OUT, p["slug"] + ".html"), "w", encoding="utf-8").write(post_page(p))
    open(os.path.join(OUT, "index.html"), "w", encoding="utf-8").write(index_page(pub))
    open(os.path.join(OUT, "feed.xml"), "w", encoding="utf-8").write(feed(pub))
    for name, title, msg in [("confirmed", "You're subscribed", '<p>Thank you for confirming. Your welcome email with the free PDF guide is on its way. You can also <a href="/guides/oldest-manuscripts.pdf">download the guide now</a>.</p><p>Next: browse <a href="/blog/">the blog</a>, our <a href="/app/#/mustread">must-read historians</a>, or <a href="/blog/#ask">send a question to the Reader Mailbag</a>.</p>'),
                             ("unsubscribed", "You're unsubscribed", '<p>You won\'t get any more emails from Bible Sources. If that was a mistake, you can <a href="/blog/#subscribe">subscribe again</a> any time.</p>')]:
        page = shell(title + " · Bible Sources", title, SITE + "/blog/" + name + ".html", "<h1>" + title + "</h1>" + msg)
        open(os.path.join(OUT, name + ".html"), "w", encoding="utf-8").write(page.replace("<head>", '<head><meta name="robots" content="noindex">', 1))
    sm_path = os.path.join(ROOT, "site", "sitemap.xml"); sm = open(sm_path, encoding="utf-8").read()
    sm = re.sub(r"\s*<url><loc>https://biblestruth\.com/blog/[^<]*</loc>.*?</url>", "", sm, flags=re.S)
    add = f"\n  <url><loc>{SITE}/blog/</loc><priority>0.7</priority></url>" + "".join(f"\n  <url><loc>{SITE}/blog/{p['slug']}.html</loc><lastmod>{p['date']}</lastmod><priority>0.6</priority></url>" for p in pub)
    open(sm_path, "w", encoding="utf-8").write(sm.replace("</urlset>", add + "\n</urlset>"))
    if "--preview" in sys.argv:
        d = sys.argv[sys.argv.index("--preview") + 1]; os.makedirs(d, exist_ok=True)
        for p in posts: open(os.path.join(d, p["slug"] + ".html"), "w", encoding="utf-8").write(post_page(p).replace("<h1>", '<p style="background:#fde8b0;padding:.4rem .7rem;border-radius:6px;font:600 14px system-ui">DRAFT — not published</p><h1>', 1) if p["status"] != "published" else post_page(p))
    print(f"blog: {len(pub)} published, {len(posts) - len(pub)} drafts")

main()
