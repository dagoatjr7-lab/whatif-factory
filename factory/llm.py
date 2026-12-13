"""Backup AI writer: Gemini / Groq free tiers if keys exist, else Cloudflare Workers AI (free daily quota).

(The main writer is the Claude Code cloud scheduled task, which uses the
owner's Claude Pro plan. This module is used when Claude's scripts are
missing, and for research/fact-check inside GitHub Actions.)
"""
import json
import re

import requests

from . import budget, config


def _gemini(prompt: str) -> str:
    key = config.env("GEMINI_API_KEY")
    if not key:
        raise RuntimeError("no GEMINI_API_KEY")
    r = requests.post(
        f"https://generativelanguage.googleapis.com/v1beta/models/{config.GEMINI_MODEL}:generateContent",
        params={"key": key},
        json={"contents": [{"parts": [{"text": prompt}]}],
              "generationConfig": {"responseMimeType": "application/json", "temperature": 0.9}},
        timeout=180,
    )
    r.raise_for_status()
    return r.json()["candidates"][0]["content"]["parts"][0]["text"]


def _groq(prompt: str) -> str:
    key = config.env("GROQ_API_KEY")
    if not key:
        raise RuntimeError("no GROQ_API_KEY")
    r = requests.post(
        "https://api.groq.com/openai/v1/chat/completions",
        headers={"Authorization": f"Bearer {key}"},
        json={"model": config.GROQ_MODEL, "messages": [{"role": "user", "content": prompt}],
              "response_format": {"type": "json_object"}, "temperature": 0.9},
        timeout=180,
    )
    r.raise_for_status()
    return r.json()["choices"][0]["message"]["content"]


def _cloudflare(prompt: str) -> str:
    acct, token = config.env("CF_ACCOUNT_ID"), config.env("CF_API_TOKEN")
    if not (acct and token):
        raise RuntimeError("no Cloudflare keys")
    r = requests.post(
        f"https://api.cloudflare.com/client/v4/accounts/{acct}/ai/run/{config.CF_TEXT_MODEL}",
        headers={"Authorization": f"Bearer {token}"},
        json={"messages": [{"role": "system", "content": "Reply with valid JSON only."},
                           {"role": "user", "content": prompt}], "max_tokens": 3000},
        timeout=180,
    )
    r.raise_for_status()
    res = r.json()["result"]
    if isinstance(res, dict) and "response" in res:
        out = res["response"]
        return out if isinstance(out, str) else json.dumps(out)
    # OpenAI-style result (used by some models)
    return res["choices"][0]["message"]["content"]


def _parse(text: str) -> dict:
    text = text.strip()
    m = re.search(r"\{.*\}", text, re.S)
    return json.loads(m.group(0) if m else text)


def _configured(fn) -> bool:
    if fn is _gemini:
        return bool(config.env("GEMINI_API_KEY"))
    if fn is _groq:
        return bool(config.env("GROQ_API_KEY"))
    return bool(config.env("CF_ACCOUNT_ID") and config.env("CF_API_TOKEN"))


def ask_json(prompt: str) -> dict:
    """Ask the free providers in order. Only configured providers are tried,
    every attempt is counted in the ledger, and the daily AI-call cap or the
    STOP file stops the loop immediately."""
    budget.require_running()
    providers = [fn for fn in (_gemini, _groq, _cloudflare) if _configured(fn)]
    if not providers:
        raise RuntimeError("No AI provider keys are set (GEMINI, GROQ or Cloudflare)")
    errors = []
    for _round in range(max(1, config.MAX_RETRIES)):
        for fn in providers:
            ok, why = budget.can_call_llm()
            if not ok:
                raise RuntimeError(f"AI calls stopped: {why}" + (" | " + " | ".join(errors)[-800:] if errors else ""))
            budget.record("llm_call", provider=fn.__name__, note=why)
            try:
                return _parse(fn(prompt))
            except Exception as e:
                errors.append(f"{fn.__name__}: {e}")
    raise RuntimeError("All free AI providers failed: " + " | ".join(errors)[-1500:])
