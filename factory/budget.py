"""Spending ledger and hard safety caps.

Every paid action asks this module first. Nothing here can buy anything: it
only counts and refuses. Two things live here:

* the ledger `data/costs.jsonl`, one JSON object per line, so spending is a
  fact you can read later instead of a number buried in a log;
* daily caps from `config.py` (videos, ElevenLabs credits, AI calls) plus the
  `STOP` kill switch.

    python -m factory.budget status
    python -m factory.budget stop "why we stop"
    python -m factory.budget resume
"""
import datetime as dt
import json
import sys

from . import config

LEDGER = config.DATA_DIR / "costs.jsonl"


# ------------------------------------------------------------------ kill switch
def stopped() -> str:
    """Return the reason if the STOP file exists, else an empty string."""
    p = config.STOP_FILE
    if not p.exists():
        return ""
    try:
        return p.read_text(encoding="utf-8").strip() or "reason not given"
    except OSError:
        return "reason not given"


def require_running() -> None:
    why = stopped()
    if why:
        raise RuntimeError(f"STOP file present: {why}")


# ------------------------------------------------------------------ ledger
def entries(day: str | None = None) -> list[dict]:
    day = day or dt.date.today().isoformat()
    if not LEDGER.exists():
        return []
    out = []
    for line in LEDGER.read_text(encoding="utf-8").splitlines():
        try:
            e = json.loads(line)
        except json.JSONDecodeError:
            continue
        if e.get("date") == day:
            out.append(e)
    return out


def spent(day: str | None = None) -> dict:
    """What today has used so far, by kind."""
    es = entries(day)
    kinds: dict[str, int] = {}
    for e in es:
        k = e.get("kind", "other")
        kinds[k] = kinds.get(k, 0) + 1
    return {
        "credits": sum(float(e.get("credits", 0)) for e in es),
        "kinds": kinds,
        "videos": kinds.get("video", 0),
        "llm_calls": kinds.get("llm_call", 0),
    }


def record(kind: str, credits: float = 0, **extra) -> dict:
    """Append one spending line. Never raises on a read-only checkout."""
    e = {"date": dt.date.today().isoformat(), "kind": kind,
         "credits": round(float(credits), 2), **extra}
    try:
        config.DATA_DIR.mkdir(parents=True, exist_ok=True)
        with LEDGER.open("a", encoding="utf-8") as f:
            f.write(json.dumps(e, ensure_ascii=False) + "\n")
    except OSError as err:  # a render machine may be read-only; the meta JSON still records it
        print(f"[budget ledger not writable: {err}]")
    return e


# ------------------------------------------------------------------ checks
def can_call_llm() -> tuple[bool, str]:
    why = stopped()
    if why:
        return False, f"STOP: {why}"
    n = spent()["llm_calls"]
    if n >= config.MAX_LLM_CALLS_PER_DAY:
        return False, f"daily AI call cap reached ({n}/{config.MAX_LLM_CALLS_PER_DAY})"
    return True, f"AI call {n + 1}/{config.MAX_LLM_CALLS_PER_DAY}"


def can_use_eleven(credits: float) -> tuple[bool, str]:
    why = stopped()
    if why:
        return False, f"STOP: {why}"
    used = spent()["credits"]
    cap = config.MAX_ELEVEN_CREDITS_PER_DAY
    if used + credits > cap:
        return False, f"daily ElevenLabs cap ({used:.0f}+{credits:.0f} > {cap} credits)"
    return True, f"ElevenLabs {used:.0f}+{credits:.0f}/{cap} credits"


def can_start_video() -> tuple[bool, str]:
    why = stopped()
    if why:
        return False, f"STOP: {why}"
    n = spent()["videos"]
    if n >= config.MAX_VIDEOS_PER_DAY:
        return False, f"daily video cap reached ({n}/{config.MAX_VIDEOS_PER_DAY})"
    return True, f"video {n + 1}/{config.MAX_VIDEOS_PER_DAY}"


# ------------------------------------------------------------------ CLI
def _status() -> str:
    s = spent()
    return json.dumps({
        "stopped": stopped() or None,
        "today": s,
        "caps": {
            "videos": config.MAX_VIDEOS_PER_DAY,
            "eleven_credits": config.MAX_ELEVEN_CREDITS_PER_DAY,
            "llm_calls": config.MAX_LLM_CALLS_PER_DAY,
            "redos_per_video": config.MAX_REDOS_PER_VIDEO,
        },
    }, indent=2)


def _cli(argv: list[str]) -> int:
    cmd = argv[0] if argv else "status"
    if cmd == "stop":
        reason = " ".join(argv[1:]).strip() or "stopped by owner"
        config.STOP_FILE.write_text(reason + "\n", encoding="utf-8")
        print(f"STOP created ({config.STOP_FILE.name}): {reason}")
    elif cmd == "resume":
        if config.STOP_FILE.exists():
            config.STOP_FILE.unlink()
        print("STOP removed: the factory can run again")
    elif cmd == "status":
        print(_status())
    else:
        print(__doc__)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(_cli(sys.argv[1:]))
