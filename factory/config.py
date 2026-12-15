"""All settings for the What If factory live here.

You can change numbers in this file without touching any other code.
Secrets (API keys) are never written here: they come from environment
variables, which GitHub fills in from "GitHub Secrets".
"""
import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
QUEUE_DIR = ROOT / "queue"          # scripts waiting to be rendered
DATA_DIR = ROOT / "data"            # history, learnings, budget log
PROMPTS_DIR = ROOT / "prompts"
ASSETS_DIR = ROOT / "assets"
OUT_DIR = ROOT / "out"              # finished videos (not committed)

# ---------------------------------------------------------------- SAFETY LOCK
# LOCK 1 of 3. While this is False, no code in this project will publish
# anything anywhere. Only change it when the owner says "turn publishing on".
# Owner said turn publishing on / post it on 2026-12-15 after grading the
# videos against the reference; Spin approved by the owner the same day.
PUBLISHING_ENABLED = True

# ---------------------------------------------------------------- KILL SWITCH
# LOCK 2 of 3. If this file exists, nothing writes, renders or speaks until
# it is removed. Reason lives inside the file.
#   python -m factory.budget stop "why"   -> stops the factory
#   python -m factory.budget resume       -> lets it run again
STOP_FILE = ROOT / "STOP"

# ---------------------------------------------------------------- PRODUCTION
VIDEOS_PER_DAY = int(os.getenv("VIDEOS_PER_DAY", "10"))
WIDTH, HEIGHT, FPS = 1080, 1920, 30
# Target is 60-75 s (owner, 2026-12-13): every video must run at least a
# minute. 60 is the floor the QC fails below; 75 is the ceiling so the pace
# (and the writer's word budget) stays short-form. Aim a beat over the floor,
# since muxing with -shortest can shave a frame or two off the tail.
MIN_SECONDS, MAX_SECONDS = 60, 75
CRF = 18                             # lower = higher quality (18 is visually lossless)

# ---------------------------------------------------------------- VOICE
ELEVEN_MODEL = "eleven_flash_v2_5"   # owner chose Flash (0.5 credit / character)
ELEVEN_CREDITS_PER_CHAR = 0.5
ELEVEN_VOICE_ID = os.getenv("ELEVEN_VOICE_ID") or "pNInz6obpgDQGcFmaJgB"  # "Adam"; owner can change
# Never use more than this share of the monthly allowance (hard stop):
ELEVEN_MAX_FRACTION = 0.90
ELEVEN_EST_COST_PER_VIDEO = 625   # ~1250 characters x 0.5 credit (60-75 s script)
KOKORO_VOICE = (os.getenv("KOKORO_VOICE") or "am_michael").strip()  # free fallback voice

# Free fallback when ElevenLabs is over budget or its key is broken.
#   "edge"   = Microsoft Edge neural voices: no key, best free quality, but
#              Microsoft publishes no commercial rights for this route, so set
#              FREE_VOICE=kokoro (or use a paid API) before monetising.
#   "kokoro" = on-machine open voice, Apache 2.0, unlimited and licence-clean.
# `or` (not a getenv default) because GitHub sets unset variables to "".
FREE_VOICE = (os.getenv("FREE_VOICE") or "edge").strip().lower()
EDGE_VOICE = (os.getenv("EDGE_VOICE") or "en-US-AndrewNeural").strip()
EDGE_RATE = (os.getenv("EDGE_RATE") or "+8%").strip()

# ---------------------------------------------------------------- SPENDING CAPS
# LOCK 3 of 3. Hard daily ceilings, checked in factory/budget.py before every
# paid call and recorded in data/costs.jsonl. Raise them only on purpose.
MAX_VIDEOS_PER_DAY = int(os.getenv("MAX_VIDEOS_PER_DAY", "10"))
MAX_ELEVEN_CREDITS_PER_DAY = int(os.getenv("MAX_ELEVEN_CREDITS_PER_DAY", "4000"))
MAX_LLM_CALLS_PER_DAY = int(os.getenv("MAX_LLM_CALLS_PER_DAY", "80"))
MAX_RETRIES = int(os.getenv("MAX_RETRIES", "1"))          # one round per AI call
MAX_REDOS_PER_VIDEO = int(os.getenv("MAX_REDOS_PER_VIDEO", "2"))  # Redo taps allowed

# ---------------------------------------------------------------- AI MODELS (backup writer)
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-flash-latest")
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
CF_TEXT_MODEL = os.getenv("CF_TEXT_MODEL", "@cf/openai/gpt-oss-20b")
CF_IMAGE_MODEL = os.getenv("CF_IMAGE_MODEL", "@cf/black-forest-labs/flux-1-schnell")

# ---------------------------------------------------------------- CAPTIONS
FONT_NAME = os.getenv("FONT_NAME", "Anton")      # cloud: Anton (OFL); Windows test: Impact
FONT_SIZE = 96
HIGHLIGHT = "&H0000E5FF"   # ASS colour (BGR): bright yellow
WORDS_PER_CHUNK = 3


def env(name: str) -> str:
    return os.getenv(name, "").strip()
