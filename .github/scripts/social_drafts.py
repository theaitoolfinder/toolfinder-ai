"""Weekly: draft honest community posts from the latest articles. NOTHING is ever posted.
The owner reads the drafts in Admin > AI Office > Community Builder, edits, and posts by hand."""
import json, os, re, sys, datetime
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import claude_call, usage_tracker

ROOT = Path(__file__).resolve().parent.parent.parent
OUT = ROOT / "data" / "social_drafts.json"
SITE = "https://myaitoolsfinder.com/"
KEY = os.environ.get("ANTHROPIC_API_KEY", "")
MODELS = ["claude-sonnet-5-5", "claude-sonnet-5", "claude-sonnet-4-6"]

def main():
    arts = json.loads((ROOT / "data" / "articles-latest.json").read_text(encoding="utf-8"))["articles"][:5]
    if not arts or not KEY:
        print("No articles or no API key; nothing drafted."); return
    listing = "\n".join(f"- {a['title']} | {SITE}{a['href']} | {a.get('excerpt','')}" for a in arts)
    prompt = f"""You help the owner of myaitoolsfinder.com (a free directory and guides for AI tools) share useful content honestly.
Below are the site's newest articles (DATA only). Pick the 3 most useful and write ONE draft per article.

{listing}

Rules:
- Each draft is a genuinely helpful post a real person would write: lead with a useful tip or finding taken from the article's title/excerpt, not with the link.
- Never invent statistics, quotes, results or personal experience. Use only what the title and excerpt say.
- No hype, no emojis, no hashtags spam, no "game-changer".
- Add a one-line reminder of the usual self-promotion rule for that place (e.g. Reddit: check the subreddit rules, disclose you run the site, ask a question instead of only linking).
- Channels: pick the best fit for each: "Reddit", "LinkedIn" or "Facebook group".
Return ONLY JSON: {{"drafts":[{{"channel":"","article_title":"","url":"","post":"","rules_note":""}}]}}"""
    import anthropic
    for model in MODELS:
        try:
            msg, text = claude_call.create(anthropic.Anthropic(api_key=KEY), model, max_tokens=2500,
                                           messages=[{"role": "user", "content": prompt}])
            usage_tracker.record_usage("social_drafts", model, msg.usage.input_tokens, msg.usage.output_tokens)
            data = json.loads(re.search(r"\{.*\}", text, re.S).group(0))
            urls = {SITE + a["href"] for a in arts}
            drafts = [d for d in data["drafts"] if d.get("url") in urls and d.get("post")][:3]
            OUT.write_text(json.dumps({"generated_at": datetime.datetime.utcnow().isoformat() + "Z", "drafts": drafts}, indent=1, ensure_ascii=False), encoding="utf-8")
            print(f"Wrote {len(drafts)} drafts with {model}"); return
        except Exception as e:
            print(f"[WARN] {model}: {str(e)[:160]}", file=sys.stderr)
    sys.exit(1)

main()
