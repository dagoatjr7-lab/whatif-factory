"""Backup writers' room: topics -> research -> script -> fact-check -> queue file.

    python -m factory.write --count 10

It only fills the GAP: if the Claude cloud task already wrote 7 scripts
today, this writes 3 more. Prints the new file paths (one per line).
"""
import argparse
import datetime as dt
import json
import re
import sys
from pathlib import Path

import requests

from . import budget, config, llm

UA = {"User-Agent": "whatif-factory/1.0 (educational shorts research bot)"}


def today_dir() -> Path:
    d = config.QUEUE_DIR / dt.date.today().isoformat()
    d.mkdir(parents=True, exist_ok=True)
    return d


def history() -> list[str]:
    p = config.DATA_DIR / "history.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else []


def save_history(titles: list[str]) -> None:
    (config.DATA_DIR / "history.json").write_text(json.dumps(titles, indent=1, ensure_ascii=False), encoding="utf-8")


def learnings() -> str:
    p = config.DATA_DIR / "learnings.md"
    return p.read_text(encoding="utf-8")[-3000:] if p.exists() else "(no data yet)"


# ------------------------------------------------------------------ topic discovery
def trend_seeds() -> list[str]:
    seeds = []
    for sub in ("hypotheticalsituation", "whatif", "askscience"):
        try:
            r = requests.get(f"https://www.reddit.com/r/{sub}/top.json?t=week&limit=15", headers=UA, timeout=20)
            seeds += [c["data"]["title"] for c in r.json()["data"]["children"]]
        except Exception:
            pass
    try:
        y = dt.date.today() - dt.timedelta(days=1)
        r = requests.get(f"https://api.wikimedia.org/feed/v1/wikipedia/en/featured/{y:%Y/%m/%d}", headers=UA, timeout=20)
        seeds += [a["normalizedtitle"] for a in r.json().get("mostread", {}).get("articles", [])[:25]]
    except Exception:
        pass
    return seeds


def pick_topics(n: int) -> list[dict]:
    past = history()[-150:]
    prompt = f"""You run a viral "What If" YouTube Shorts / TikTok channel (science, space, nature, history, human body).
Propose {n + 4} NEW video topics. Each must be a gripping hypothetical with a real, surprising scientific or
historical twist available. Mix categories. Avoid anything too similar to these past videos:
{json.dumps(past, ensure_ascii=False)}

Trending right now (use as inspiration when relevant, ignore if not):
{json.dumps(trend_seeds()[:60], ensure_ascii=False)}

What has worked for us so far:
{learnings()}

Score each 1-10 for viral potential (curiosity, stakes, simplicity of the question).
Output ONLY JSON: {{"topics": [{{"topic": "What if ...?", "score": 8, "wikipedia": ["Exact Article Title", "Another"]}}]}}
"wikipedia" = 2-4 English Wikipedia article titles that contain the key facts."""
    topics = llm.ask_json(prompt).get("topics", [])
    topics.sort(key=lambda t: -t.get("score", 0))
    return topics[:n]


# ------------------------------------------------------------------ research
def research(articles: list[str]) -> str:
    notes = []
    for title in articles[:4]:
        try:
            r = requests.get("https://en.wikipedia.org/w/api.php", headers=UA, timeout=20, params={
                "action": "query", "prop": "extracts", "explaintext": 1, "redirects": 1,
                "titles": title, "format": "json"})
            page = next(iter(r.json()["query"]["pages"].values()))
            text = page.get("extract", "")
            if text:
                url = "https://en.wikipedia.org/wiki/" + page["title"].replace(" ", "_")
                notes.append(f"SOURCE {url}\n{text[:5000]}")
        except Exception:
            pass
    return "\n\n".join(notes)


# ------------------------------------------------------------------ script + fact-check
def fill(template: str, **kw) -> str:
    for k, v in kw.items():
        template = template.replace("{" + k + "}", v)
    return template


def valid(script: dict) -> list[str]:
    errs = []
    scenes = script.get("scenes", [])
    if not 6 <= len(scenes) <= 14:
        errs.append(f"{len(scenes)} scenes")
    words = sum(len(s.get("text", "").split()) for s in scenes)
    # 175-225 words lands at 60-75 s in every voice this project uses; the
    # floor keeps the "must run past a minute" promise (owner, 2026-12-13).
    if not 175 <= words <= 225:
        errs.append(f"{words} words")
    if not script.get("claims"):
        errs.append("no sourced claims")
    return errs


def fact_check(script: dict, notes: str) -> dict:
    tmpl = (config.PROMPTS_DIR / "factcheck_prompt.md").read_text(encoding="utf-8")
    for round_ in range(2):
        narration = "\n".join(s["text"] for s in script["scenes"])
        res = llm.ask_json(fill(tmpl, script=narration, research=notes))
        issues = res.get("issues", [])
        if res.get("verdict") == "pass" or not issues:
            script["fact_check"] = "pass"
            return script
        for iss in issues:
            for s in script["scenes"]:
                if iss.get("original") and iss["original"] in s["text"] and iss.get("replacement"):
                    s["text"] = s["text"].replace(iss["original"], iss["replacement"])
        script["fact_check"] = f"fixed round {round_ + 1}"
    script["needs_review"] = True
    script["review_notes"] = [f"{i.get('original', '')} -> {i.get('problem', '')}" for i in issues]
    return script


def slug(title: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:60]


def write(count: int) -> list[Path]:
    why = budget.stopped()
    if why:
        print(f"STOP file present ({why}): no scripts written", file=sys.stderr)
        return []
    folder = today_dir()
    target = min(count, config.MAX_VIDEOS_PER_DAY)
    missing = target - len(list(folder.glob("*.json")))
    if missing <= 0:
        return []
    tmpl = (config.PROMPTS_DIR / "script_prompt.md").read_text(encoding="utf-8")
    hist = history()
    made = []
    for t in pick_topics(missing):
        try:
            notes = research(t.get("wikipedia", []))
            if len(notes) < 500:
                continue
            script = llm.ask_json(fill(tmpl, topic=t["topic"], research=notes, learnings=learnings()))
            if valid(script):
                script = llm.ask_json(fill(tmpl, topic=t["topic"], research=notes, learnings=learnings())
                                      + f"\n\nYour previous attempt had problems: {valid(script)}. Fix them.")
                if valid(script):
                    continue
            script = fact_check(script, notes)
            script["writer"] = "backup-ai"
            path = folder / f"{slug(script['title'])}.json"
            if path.exists():
                continue
            path.write_text(json.dumps(script, indent=2, ensure_ascii=False), encoding="utf-8")
            hist.append(script["title"])
            made.append(path)
        except Exception as e:
            print(f"topic failed: {t.get('topic')}: {e}", file=sys.stderr)
    save_history(hist)
    return made


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--count", type=int, default=config.VIDEOS_PER_DAY)
    for p in write(ap.parse_args().count):
        print(p.relative_to(config.ROOT).as_posix())
