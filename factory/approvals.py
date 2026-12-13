"""The approval desk: turns Telegram button taps into decisions.

Run every 15 minutes by `.github/workflows/approvals.yml`, or by hand:

    python -m factory.approvals

It reads pending callback queries (Approve / Reject / Redo), records each one
in `data/approvals.jsonl`, removes the buttons from the message, and prints
the queue files that need re-rendering (one per line). The workflow then
starts those renders. Nothing is ever published.

Safety:
* only taps from the owner's chat (TELEGRAM_CHAT_ID) are accepted;
* Redo is capped at `config.MAX_REDOS_PER_VIDEO` per video;
* the STOP file blocks new redos;
* video ids from Telegram are sanitised before they touch the filesystem.
"""
import datetime as dt
import json
import re
import sys

import requests

from . import budget, config

API = "https://api.telegram.org"
OFFSET_FILE = config.DATA_DIR / "telegram_offset.json"
APPROVALS_FILE = config.DATA_DIR / "approvals.jsonl"
ACTIONS = {"approve": "✅ Approved", "reject": "❌ Rejected", "redo": "🔁 Redo queued"}
SAFE_ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,120}")


def _token() -> str:
    return config.env("TELEGRAM_BOT_TOKEN")


def _post(method: str, **data) -> None:
    try:
        requests.post(f"{API}/bot{_token()}/{method}", data=data, timeout=30)
    except requests.RequestException as e:
        print(f"telegram {method} failed: {e}", file=sys.stderr)


def _answer(cq_id: str, text: str) -> None:
    _post("answerCallbackQuery", callback_query_id=cq_id, text=text[:190])


def _clear_buttons(cq: dict) -> None:
    msg = cq.get("message") or {}
    chat = (msg.get("chat") or {}).get("id")
    if chat and msg.get("message_id"):
        _post("editMessageReplyMarkup", chat_id=chat, message_id=msg["message_id"],
              reply_markup=json.dumps({"inline_keyboard": []}))


# ------------------------------------------------------------------ data files
def _load_offset() -> int:
    if not OFFSET_FILE.exists():
        return 0
    try:
        return int(json.loads(OFFSET_FILE.read_text(encoding="utf-8")).get("offset", 0))
    except (json.JSONDecodeError, OSError, TypeError, ValueError):
        return 0


def _save_offset(n: int) -> None:
    OFFSET_FILE.parent.mkdir(parents=True, exist_ok=True)
    OFFSET_FILE.write_text(json.dumps({"offset": n}, indent=1), encoding="utf-8")


def decisions(vid: str | None = None) -> list[dict]:
    if not APPROVALS_FILE.exists():
        return []
    out = []
    for line in APPROVALS_FILE.read_text(encoding="utf-8").splitlines():
        try:
            d = json.loads(line)
        except json.JSONDecodeError:
            continue
        if vid is None or d.get("id") == vid:
            out.append(d)
    return out


def redo_count(vid: str) -> int:
    return sum(1 for d in decisions(vid) if d.get("action") == "redo")


def find_script(vid: str):
    hits = sorted(config.QUEUE_DIR.glob(f"*/{vid}.json"))
    return hits[-1] if hits else None


def _record(entry: dict) -> None:
    APPROVALS_FILE.parent.mkdir(parents=True, exist_ok=True)
    with APPROVALS_FILE.open("a", encoding="utf-8") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")


# ------------------------------------------------------------------ one tap
def _handle(cq: dict) -> str | None:
    """Record one tap. Returns a script path when it needs re-rendering."""
    msg = cq.get("message") or {}
    chat = msg.get("chat") or {}
    owner = config.env("TELEGRAM_CHAT_ID")
    if not owner or str(chat.get("id")) != owner:
        _answer(cq.get("id", ""), "This bot only takes decisions from its owner.")
        return None

    action, _, raw_vid = (cq.get("data") or "").partition(":")
    vid = raw_vid if SAFE_ID.fullmatch(raw_vid) else ""
    if action not in ACTIONS or not vid:
        _answer(cq.get("id", ""), "Unknown button.")
        return None

    path = find_script(vid)
    entry = {
        "time": dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "date": dt.date.today().isoformat(),
        "id": vid,
        "action": action,
        "from": chat.get("id"),
    }
    if path:
        entry["script"] = path.relative_to(config.ROOT).as_posix()

    if action == "redo":
        why = budget.stopped()
        if why:
            _answer(cq.get("id", ""), f"Factory is stopped: {why}")
            return None
        n = redo_count(vid)
        if n >= config.MAX_REDOS_PER_VIDEO:
            _answer(cq.get("id", ""), f"Redo limit reached ({n}/{config.MAX_REDOS_PER_VIDEO})")
            return None
        if path is None:
            _answer(cq.get("id", ""), "Script file not found; cannot redo.")
            return None
        entry["redo"] = n + 1
        _record(entry)
        _answer(cq.get("id", ""), f"Redo queued ({n + 1}/{config.MAX_REDOS_PER_VIDEO}).")
        _clear_buttons(cq)
        return entry["script"]

    prior = next((d["action"] for d in reversed(decisions(vid))
                  if d.get("action") in ("approve", "reject")), None)
    entry["previous"] = prior
    _record(entry)
    _answer(cq.get("id", ""), ACTIONS[action] + ("" if not prior else f" (was {prior})"))
    _clear_buttons(cq)
    return None


# ------------------------------------------------------------------ main
def run() -> list[str]:
    if not (_token() and config.env("TELEGRAM_CHAT_ID")):
        print("Telegram not configured; nothing to read.", file=sys.stderr)
        return []
    offset = _load_offset()
    try:
        r = requests.get(
            f"{API}/bot{_token()}/getUpdates",
            params={"offset": offset, "timeout": 0,
                    "allowed_updates": json.dumps(["callback_query"])},
            timeout=60)
        r.raise_for_status()
        updates = r.json().get("result", [])
    except (requests.RequestException, ValueError) as e:
        print(f"Could not read Telegram updates: {e}", file=sys.stderr)
        return []

    redos: list[str] = []
    for update in updates:
        offset = max(offset, int(update.get("update_id", 0)) + 1)
        cq = update.get("callback_query")
        if not cq:
            continue
        try:
            path = _handle(cq)
            if path:
                redos.append(path)
        except Exception as e:  # one bad tap must not lose the others
            print(f"tap failed: {e}", file=sys.stderr)

    if updates:
        _save_offset(offset)
        print(f"Read {len(updates)} update(s); queued {len(redos)} redo(s).", file=sys.stderr)
    for path in redos:
        print(path)
    return redos


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    run()
