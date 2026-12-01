#!/usr/bin/env python3
"""
Daily health / security / popularity report  ->  data/health.json
Shown in Admin -> Health. Everything here is read-only: it never changes the site.

Checks
  * Repo popularity  : stars, forks, watchers, (traffic views/clones if the token allows)
  * Intruders        : commit authors not on the known list, collaborators, deploy keys, webhooks
  * Compromise       : leaked keys committed in files, obfuscated code, unknown external scripts
  * Bugs             : failing GitHub Actions jobs, merge-conflict markers, broken JSON data files,
                       live pages / private Worker not answering
No secret value is ever written to the output - only the file name and the kind of secret.
"""
import json
import os
import re
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
OUT = ROOT / "data" / "health.json"
NOW = datetime.now(timezone.utc)
REPO = os.environ.get("GITHUB_REPOSITORY", "theaitoolfinder/toolfinder-ai")
TOKEN = os.environ.get("HEALTH_TOKEN") or os.environ.get("GITHUB_TOKEN") or ""
SITE = "https://myaitoolsfinder.com"
WORKER = "https://admin-auth.info-myaitoolbox.workers.dev/"

# People / bots that are expected to commit. Anything else is flagged for review.
KNOWN_EMAILS = {
    "bot@myaitoolsfinder.com", "info.myaitoolbox@gmail.com",
    "benjiegadiaza@benjies-macbook-air.local", "noreply@github.com",
}
KNOWN_LOGINS = {"theaitoolfinder", "web-flow", "github-actions[bot]"}
KNOWN_COLLABORATORS = {"theaitoolfinder"}
# Hosts the site is expected to load scripts from.
KNOWN_SCRIPT_HOSTS = {
    "www.googletagmanager.com", "www.google-analytics.com", "pagead2.googlesyndication.com",
    "cdnjs.cloudflare.com", "cdn.jsdelivr.net", "unpkg.com", "fonts.googleapis.com",
    "cdn.tailwindcss.com", "code.jquery.com", "googleads.g.doubleclick.net",
    "adservice.google.com", "www.paypal.com", "tpc.googlesyndication.com", "static.cloudflareinsights.com",
}
SECRET_PATTERNS = {
    "GitHub token": re.compile(r"\bgh[pousr]_[A-Za-z0-9]{36,}\b"),
    "GitHub fine-grained token": re.compile(r"\bgithub_pat_[A-Za-z0-9_]{50,}\b"),
    "Anthropic API key": re.compile(r"\bsk-ant-[A-Za-z0-9_-]{30,}\b"),
    "OpenAI-style API key": re.compile(r"\bsk-[A-Za-z0-9]{40,}\b"),
    "AWS access key": re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    "Private key block": re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"),
    "Brevo API key": re.compile(r"\bxkeysib-[a-f0-9]{40,}\b"),
}
OBFUSCATION = re.compile(r"eval\(\s*atob\(|document\.write\(\s*unescape\(|String\.fromCharCode\([^)]{200,}\)")
SKIP_DIRS = {".git", "node_modules", "__pycache__"}


def api(path, auth=True):
    """GET the GitHub API. Returns (status, json|None)."""
    req = urllib.request.Request("https://api.github.com" + path, headers={
        "Accept": "application/vnd.github+json", "User-Agent": "toolfinder-health",
        **({"Authorization": "Bearer " + TOKEN} if (TOKEN and auth) else {})})
    try:
        with urllib.request.urlopen(req, timeout=25) as r:
            return r.status, json.loads(r.read().decode("utf-8") or "null")
    except urllib.error.HTTPError as e:
        return e.code, None
    except Exception:
        return 0, None


def fetch(url, timeout=20):
    t0 = time.time()
    req = urllib.request.Request(url, headers={"User-Agent": "toolfinder-health"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            body = r.read(400000)
            return r.status, len(body), int((time.time() - t0) * 1000), body
    except urllib.error.HTTPError as e:
        return e.code, 0, int((time.time() - t0) * 1000), b""
    except Exception:
        return 0, 0, int((time.time() - t0) * 1000), b""


def day(d):
    return d.strftime("%Y-%m-%d")


def last_days(n):
    return [day(NOW - timedelta(days=i)) for i in range(n - 1, -1, -1)]


# ── 1. popularity ────────────────────────────────────────────────────────────
def popularity():
    st, r = api(f"/repos/{REPO}")
    out = {"ok": bool(r)}
    if r:
        out.update(stars=r.get("stargazers_count", 0), forks=r.get("forks_count", 0),
                   watchers=r.get("subscribers_count", r.get("watchers_count", 0)),
                   open_issues=r.get("open_issues_count", 0), size_kb=r.get("size", 0),
                   created=r.get("created_at"), pushed=r.get("pushed_at"),
                   private=r.get("private", False))
    for key, path in (("views", "views"), ("clones", "clones")):
        st, t = api(f"/repos/{REPO}/traffic/{path}")
        if st == 200 and t:
            out[key] = {"count": t.get("count", 0), "uniques": t.get("uniques", 0),
                        "days": [{"d": x["timestamp"][:10], "n": x["count"], "u": x["uniques"]}
                                 for x in t.get(path, [])]}
    st, ref = api(f"/repos/{REPO}/traffic/popular/referrers")
    if st == 200 and ref:
        out["referrers"] = [{"site": x["referrer"], "n": x["count"], "u": x["uniques"]} for x in ref[:6]]
    out["traffic_available"] = "views" in out
    return out


# ── 2. commits / intruders ───────────────────────────────────────────────────
def commits():
    since = (NOW - timedelta(days=30)).strftime("%Y-%m-%dT%H:%M:%SZ")
    st, lst = api(f"/repos/{REPO}/commits?since={since}&per_page=100")
    per_day = {d: 0 for d in last_days(14)}
    unknown = []
    total = 0
    for c in (lst or []):
        total += 1
        ci = c.get("commit", {})
        when = (ci.get("author") or {}).get("date", "")[:10]
        if when in per_day:
            per_day[when] += 1
        a_email = ((ci.get("author") or {}).get("email") or "").lower()
        c_email = ((ci.get("committer") or {}).get("email") or "").lower()
        a_login = (c.get("author") or {}).get("login", "")
        c_login = (c.get("committer") or {}).get("login", "")
        ok_email = a_email in KNOWN_EMAILS or a_email.endswith("@users.noreply.github.com") and a_login in KNOWN_LOGINS
        ok_comm = c_email in KNOWN_EMAILS or c_login in KNOWN_LOGINS
        if not (ok_email and ok_comm):
            unknown.append({"sha": c.get("sha", "")[:7], "date": when,
                            "author": (ci.get("author") or {}).get("name", "?"),
                            "msg": (ci.get("message") or "").split("\n")[0][:80]})
    return {"ok": st == 200, "total_30d": total, "per_day": [{"d": d, "n": n} for d, n in per_day.items()],
            "unknown": unknown[:10]}


def access():
    """Who can touch the repo. Needs admin/push rights; reports 'unavailable' otherwise."""
    res = {}
    st, col = api(f"/repos/{REPO}/collaborators")
    if st == 200 and col is not None:
        names = [x["login"] for x in col]
        res["collaborators"] = {"available": True, "names": names,
                                "unknown": [n for n in names if n not in KNOWN_COLLABORATORS]}
    else:
        res["collaborators"] = {"available": False}
    st, keys = api(f"/repos/{REPO}/keys")
    res["deploy_keys"] = {"available": st == 200, "count": len(keys or []),
                          "titles": [k.get("title", "") for k in (keys or [])][:5]}
    st, hooks = api(f"/repos/{REPO}/hooks")
    res["webhooks"] = {"available": st == 200, "count": len(hooks or []),
                       "urls": [(h.get("config") or {}).get("url", "")[:60] for h in (hooks or [])][:5]}
    st, dep = api(f"/repos/{REPO}/dependabot/alerts?state=open&per_page=50")
    res["dependabot"] = {"available": st == 200, "count": len(dep or [])}
    st, sec = api(f"/repos/{REPO}/secret-scanning/alerts?state=open&per_page=50")
    res["secret_alerts"] = {"available": st == 200, "count": len(sec or [])}
    return res


# ── 3. automation health (bugs) ──────────────────────────────────────────────
def workflows():
    st, r = api(f"/repos/{REPO}/actions/runs?per_page=100")
    runs = (r or {}).get("workflow_runs", []) if r else []
    names = {}
    daily = {d: {"ok": 0, "fail": 0} for d in last_days(14)}
    for run in runs:
        path = run.get("path", "")
        if path.startswith(".github/workflows/") and not (ROOT / path).exists():
            continue  # workflow was deleted on purpose; its old runs are history
        n = run.get("name", "?")
        w = names.setdefault(n, {"name": n, "last": None, "last_at": None, "runs_7d": 0, "fail_7d": 0,
                                 "no_start": n == path})
        created = run.get("created_at", "")
        if w["last"] is None and run.get("status") == "completed":
            w["last"], w["last_at"] = run.get("conclusion"), created
        if run.get("status") != "completed":
            continue
        concl = run.get("conclusion")
        try:
            age = (NOW - datetime.fromisoformat(created.replace("Z", "+00:00"))).days
        except Exception:
            age = 99
        if age < 7:
            w["runs_7d"] += 1
            if concl == "failure":
                w["fail_7d"] += 1
        d = created[:10]
        if d in daily and concl in ("success", "failure"):
            daily[d]["ok" if concl == "success" else "fail"] += 1
    return {"ok": st == 200, "list": sorted(names.values(), key=lambda x: (x["last"] == "success", x["name"])),
            "daily": [{"d": d, **v} for d, v in daily.items()]}


# ── 4. local file scans ──────────────────────────────────────────────────────
def scan_files():
    secrets, obf, conflicts, bad_json, ext = [], [], [], [], {}
    pages = 0
    for p in ROOT.rglob("*"):
        if not p.is_file() or any(part in SKIP_DIRS for part in p.relative_to(ROOT).parts):
            continue
        rel = str(p.relative_to(ROOT))
        suf = p.suffix.lower()
        if suf == ".html":
            pages += 1
        if suf not in {".html", ".js", ".json", ".py", ".yml", ".yaml", ".txt", ".md", ".css", ".xml"}:
            continue
        if p.stat().st_size > 3_000_000:
            continue
        try:
            txt = p.read_text(encoding="utf-8", errors="ignore")
        except Exception:
            continue
        for kind, rx in SECRET_PATTERNS.items():
            if rx.search(txt):
                secrets.append({"file": rel, "kind": kind})
        if suf in {".html", ".js"}:
            if OBFUSCATION.search(txt):
                obf.append(rel)
            if re.search(r"^(<<<<<<< |>>>>>>> )", txt, re.M):
                conflicts.append(rel)
        if suf == ".html":
            for m in re.finditer(r'<script[^>]+src=["\'](https?://[^/"\']+)', txt, re.I):
                h = m.group(1).split("//", 1)[1].lower()
                if h not in KNOWN_SCRIPT_HOSTS:
                    ext.setdefault(h, set()).add(rel)
        if suf == ".json" and rel.startswith("data/"):
            try:
                json.loads(txt)
            except Exception:
                bad_json.append(rel)
    return {"pages": pages, "secrets": secrets[:10], "obfuscated": obf[:10], "conflicts": conflicts[:10],
            "bad_json": bad_json, "unknown_scripts": [{"host": h, "files": sorted(f)[:3], "count": len(f)}
                                                      for h, f in sorted(ext.items())][:10]}


# ── 5. live endpoints ────────────────────────────────────────────────────────
def live():
    checks = []
    for label, url, need in (("Home page", SITE + "/", 5000), ("Articles", SITE + "/articles.html", 3000),
                             ("Prompts", SITE + "/prompts.html", 3000), ("Sitemap", SITE + "/sitemap.xml", 500),
                             ("Admin page", SITE + "/admin.html", 5000)):
        code, size, ms, _ = fetch(url)
        checks.append({"name": label, "url": url, "code": code, "ms": ms, "ok": code == 200 and size >= need})
    code, size, ms, body = fetch(WORKER)
    ok = code == 200 and b'"subscribers":true' in body
    checks.append({"name": "Private subscriber service", "url": WORKER, "code": code, "ms": ms, "ok": ok})
    return checks


def findings(h):
    f = []

    def add(level, area, title, detail=""):
        f.append({"level": level, "area": area, "title": title, "detail": detail})

    c, a, s, wf = h["commits"], h["access"], h["scan"], h["workflows"]
    if c["unknown"]:
        add("bad", "Intruders", f"{len(c['unknown'])} recent commit(s) from an unknown author",
            "; ".join(f"{u['sha']} by {u['author']} ({u['date']})" for u in c["unknown"][:4]))
    elif c["ok"]:
        add("ok", "Intruders", "All commits in the last 30 days are from you or your own bots")
    col = a["collaborators"]
    if col["available"]:
        if col["unknown"]:
            add("bad", "Intruders", "Unknown people have access to the repository", ", ".join(col["unknown"]))
        else:
            add("ok", "Intruders", "Only you have write access to the repository")
    else:
        add("info", "Intruders", "Collaborator list not checked",
            "Needs a token with repo access. Check github.com/theaitoolfinder/toolfinder-ai/settings/access yourself now and then.")
    if a["deploy_keys"]["available"]:
        n = a["deploy_keys"]["count"]
        add("warn" if n else "ok", "Intruders", f"{n} deploy key(s)" if n else "No deploy keys", ", ".join(a["deploy_keys"]["titles"]))
    if a["webhooks"]["available"]:
        n = a["webhooks"]["count"]
        add("warn" if n else "ok", "Intruders", f"{n} webhook(s) send repo events elsewhere" if n else "No webhooks", ", ".join(a["webhooks"]["urls"]))
    if a["secret_alerts"]["available"] and a["secret_alerts"]["count"]:
        add("bad", "Compromised", f"{a['secret_alerts']['count']} leaked-secret alert(s) from GitHub", "Open the repo Security tab.")
    if s["secrets"]:
        add("bad", "Compromised", f"{len(s['secrets'])} possible secret key(s) committed in files",
            "; ".join(f"{x['kind']} in {x['file']}" for x in s["secrets"][:4]) + ". Revoke the key, then remove it.")
    else:
        add("ok", "Compromised", "No passwords or API keys found in the public files")
    if s["obfuscated"]:
        add("bad", "Compromised", "Hidden / obfuscated code found", ", ".join(s["obfuscated"][:4]))
    else:
        add("ok", "Compromised", "No hidden or obfuscated code found")
    if s["unknown_scripts"]:
        add("warn", "Compromised", f"{len(s['unknown_scripts'])} unfamiliar outside script source(s)",
            "; ".join(f"{u['host']} ({u['count']} pages)" for u in s["unknown_scripts"][:4]))
    else:
        add("ok", "Compromised", "Pages only load scripts from known services")
    if a["dependabot"]["available"] and a["dependabot"]["count"]:
        add("warn", "Compromised", f"{a['dependabot']['count']} vulnerable-library alert(s)", "")
    bad = [w for w in wf["list"] if w["last"] == "failure"]
    flaky = [w for w in wf["list"] if w["fail_7d"] >= 2 and w["last"] != "failure"]
    for w in bad:
        if w.get("no_start"):
            add("bad", "Bugs", f"Automation cannot start: {w['name'].split('/')[-1]}",
                "GitHub could not even begin this job, which usually means a typo in the workflow file.")
        else:
            add("bad", "Bugs", f"Automation failing: {w['name']}", f"Latest run failed; {w['fail_7d']} of {w['runs_7d']} runs failed this week.")
    for w in flaky:
        add("warn", "Bugs", f"Automation unreliable: {w['name']}", f"{w['fail_7d']} of {w['runs_7d']} runs failed this week.")
    if wf["ok"] and not bad and not flaky:
        add("ok", "Bugs", "All automatic jobs ran fine")
    if s["conflicts"]:
        add("bad", "Bugs", "Unfinished merge markers in files", ", ".join(s["conflicts"][:4]))
    if s["bad_json"]:
        add("bad", "Bugs", "Broken data file(s)", ", ".join(s["bad_json"]))
    for l in h["live"]:
        if not l["ok"]:
            add("bad", "Bugs", f"{l['name']} is not answering properly", f"HTTP {l['code']} at {l['url']}")
    if all(l["ok"] for l in h["live"]):
        slow = [l for l in h["live"] if l["ms"] > 3000]
        add("warn" if slow else "ok", "Bugs", "Slow page(s): " + ", ".join(l["name"] for l in slow) if slow else "Live site and private service are answering",
            "")
    return f


def main():
    h = {"generated_at": NOW.isoformat(), "repo": REPO}
    h["popularity"] = popularity()
    h["commits"] = commits()
    h["access"] = access()
    h["workflows"] = workflows()
    h["scan"] = scan_files()
    h["live"] = live()
    h["findings"] = findings(h)
    bad = sum(1 for x in h["findings"] if x["level"] == "bad")
    warn = sum(1 for x in h["findings"] if x["level"] == "warn")
    h["score"] = max(0, 100 - bad * 25 - warn * 8)
    h["status"] = "bad" if bad else ("warn" if warn else "ok")
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(json.dumps(h, indent=1), encoding="utf-8")
    print(f"[health] status={h['status']} score={h['score']} bad={bad} warn={warn} "
          f"stars={h['popularity'].get('stars')} commits30d={h['commits']['total_30d']}")


if __name__ == "__main__":
    main()
