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
PUBLISHING_ENABLED = False

# ---------------------------------------------------------------- PRODUCTION
VIDEOS_PER_DAY = int(os.getenv("VIDEOS_PER_DAY", "10"))
WIDTH, HEIGHT, FPS = 1080, 1920, 30
MIN_SECONDS, MAX_SECONDS = 25, 75
CRF = 18                             # lower = higher quality (18 is visually lossless)

# ---------------------------------------------------------------- VOICE
ELEVEN_MODEL = "eleven_flash_v2_5"   # owner chose Flash (0.5 credit / character)
ELEVEN_CREDITS_PER_CHAR = 0.5
ELEVEN_VOICE_ID = os.getenv("ELEVEN_VOICE_ID") or "pNInz6obpgDQGcFmaJgB"  # "Adam"; owner can change
# Never use more than this share of the monthly allowance (hard stop):
ELEVEN_MAX_FRACTION = 0.90
ELEVEN_EST_COST_PER_VIDEO = 450   # ~900 characters x 0.5 credit
KOKORO_VOICE = os.getenv("KOKORO_VOICE", "am_michael")  # free fallback voice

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
