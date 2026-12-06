#!/usr/bin/env python3
"""
Daily sign-up funnel check (the Growth Hacker's shift)  ->  data/funnel.json
Proves, from outside, that a visitor can actually subscribe and that the pages meant to
turn readers into subscribers are in place. Read-only: nothing is stored or changed.

The sign-up test uses the form's hidden "honeypot" field, so the Worker answers
"success" without saving anything. No real or fake email is ever added to the list.
Exit code 1 (a red run, shown as "Needs help" in the Admin AI Office) if any check fails.
"""
import json
import re
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
OUT = ROOT / "data" / "funnel.json"
SITE = "https://myaitoolsfinder.com"
WORKER = "https://admin-auth.info-myaitoolbox.workers.dev"
UA = {"User-Agent": "Mozilla/5.0 (compatible; MyAIToolsFinderFunnelCheck/1.0)"}

checks = []


def add(name, ok, detail):
    checks.append({"name": name, "ok": bool(ok), "detail": detail})


def fetch(url, data=None, headers=None, method=None, timeout=30):
    req = urllib.request.Request(url, data=data, headers={**UA, **(headers or {})}, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "replace"), dict(r.headers)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace"), dict(e.headers)
    except Exception as e:  # network trouble
        return 0, str(e), {}


# 1. The private sign-up service answers, and accepts a browser from the real site
status, body, _ = fetch(WORKER + "/")
add("Sign-up service is up", status == 200 and '"subscribers":true' in body.replace(" ", ""), f"HTTP {status}")
for origin in (SITE, "https://www.myaitoolsfinder.com"):
    boundary = "----funnelcheck"
    parts = (f"--{boundary}\r\nContent-Disposition: form-data; name=\"EMAIL\"\r\n\r\nfunnel-check@example.invalid\r\n"
             f"--{boundary}\r\nContent-Disposition: form-data; name=\"email_address_check\"\r\n\r\nx\r\n--{boundary}--\r\n").encode()
    status, body, hdr = fetch(WORKER + "/subscribe", data=parts, method="POST",
                              headers={"Origin": origin, "Content-Type": f"multipart/form-data; boundary={boundary}"})
    allow = {k.lower(): v for k, v in hdr.items()}.get("access-control-allow-origin", "")
    ok = status == 200 and '"success":true' in body.replace(" ", "") and allow == origin
    add(f"Sign-up accepted from {origin.replace('https://', '')}", ok, f"HTTP {status}, browser access {'allowed' if allow == origin else 'BLOCKED'}")

# 2. The home page still has its sign-up form and loads the scripts that send it
status, home, _ = fetch(SITE + "/")
add("Home page sign-up form is present", status == 200 and 'id="nl-form"' in home and "js/home-app.js" in home, f"HTTP {status}")
status, js, _ = fetch(SITE + "/js/home-app.js")
add("Home sign-up code points at the private service", status == 200 and WORKER in js, f"HTTP {status}")

# 3. Reading pages carry the sign-up and keep-reading helpers
status, eng, _ = fetch(SITE + "/js/engage.js")
add("Sign-up helper script is live", status == 200 and WORKER in eng and "newsletter_success" in eng, f"HTTP {status}")
status, latest, _ = fetch(SITE + "/data/articles-latest.json")
try:
    hrefs = [a["href"] for a in json.loads(latest)["articles"][:3]]
except Exception:
    hrefs = []
add("Latest articles list is readable", len(hrefs) > 0, f"{len(hrefs)} articles")
pages = [(h.split("/")[-1], SITE + "/" + h) for h in hrefs] + [("a category page", SITE + "/categories/ai-seo-tools.html"), ("the quiz", SITE + "/quiz.html")]
for label, url in pages:
    status, html, _ = fetch(url)
    ok = status == 200 and "js/engage.js" in html and "js/track.js" in html
    add(f"Sign-up helpers on {label}", ok, f"HTTP {status}" + ("" if ok else ", script tags missing"))

# 4. Reading-time and sign-up events are being sent to Analytics
status, trk, _ = fetch(SITE + "/js/track.js")
add("Analytics events for sign-ups exist", status == 200 and "newsletter_view" in trk, f"HTTP {status}")
add("Reading-time events (30s / 60s / 120s) exist", "engaged_" in eng, "in the sign-up helper script")

# 5. Reader survey ("What should we write next?"): counts only. Not a failure if switched off,
#    because the pages hide the survey until the service answers.
survey = {"on": False, "total": 0, "themes": {}}
status, body, _ = fetch(WORKER + "/survey/top", headers={"Origin": SITE})
try:
    d = json.loads(body)
    if status == 200 and d.get("ok"):
        survey = {"on": True, "total": d.get("total", 0), "themes": d.get("themes", {})}
except Exception:
    pass
add("Reader survey service answers", True, f"{survey['total']} votes" if survey["on"] else "not switched on yet (update the Cloudflare Worker)")
add("Share links are on article pages", "share_click" in eng and "reader_share" in eng, "in the sign-up helper script")

failed = [c for c in checks if not c["ok"]]
OUT.write_text(json.dumps({
    "generated_at": datetime.now(timezone.utc).isoformat(),
    "ok": not failed,
    "failed": len(failed),
    "checks": checks,
    "survey": survey,
}, indent=1))
for c in checks:
    print(("ok   " if c["ok"] else "FAIL ") + c["name"] + " | " + c["detail"])
if failed:
    print(f"::error title=Sign-up funnel broken::{failed[0]['name']} ({len(failed)} failing)")
    sys.exit(1)
