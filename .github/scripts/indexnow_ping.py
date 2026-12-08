"""Tell Bing, Yandex and other IndexNow search engines about pages that are new or changed.
Reads recent git history (last 3 days), so nothing is guessed. Public key file sits at the site root."""
import json, subprocess, sys, urllib.request

HOST = "myaitoolsfinder.com"
KEY = "0b8083e55b020134a7a1fd1b36be72fe"
SITE = f"https://{HOST}"

def changed_pages():
    out = subprocess.run(["git", "log", "--since=3 days ago", "--name-only", "--pretty=format:", "--diff-filter=AM"],
                         capture_output=True, text=True).stdout.split()
    urls = set()
    for f in out:
        if f.endswith(".html") and f.split("/")[0] in ("articles", "tools", "categories") or f in ("index.html", "articles.html"):
            urls.add(SITE + "/" + ("" if f == "index.html" else f))
    return sorted(urls)[:500]

def main():
    urls = changed_pages()
    if not urls:
        print("Nothing new to announce."); return
    body = json.dumps({"host": HOST, "key": KEY, "keyLocation": f"{SITE}/{KEY}.txt", "urlList": urls}).encode()
    req = urllib.request.Request("https://api.indexnow.org/indexnow", data=body,
                                 headers={"Content-Type": "application/json; charset=utf-8"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            print(f"IndexNow accepted {len(urls)} URLs (HTTP {r.status})")
    except Exception as e:
        print("IndexNow ping failed:", e); sys.exit(1)

main()
