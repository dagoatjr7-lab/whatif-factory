# What If Factory

A cloud system that writes, voices, animates and edits "What If" shorts every day, then sends each one
to your phone for approval. **Your PC can be off.** Nothing is ever published without your approval.

## How a day works
1. **About 09:00 UTC**: the Claude cloud scheduled task (your Claude Pro plan) writes up to 10 scripts and saves them in `queue/<date>/`.
2. **The moment they're saved**, GitHub Actions (`render.yml`) starts one cloud computer per video and makes the MP4s.
3. **11:17 UTC**: the backup writer (`write.yml`, free Cloudflare AI) fills any missing scripts, so there are always 10.
4. Each finished video arrives in **Telegram** with Approve / Reject / Redo buttons. Files are kept 30 days in GitHub Actions ("Artifacts").

## Folders
| Folder | What's in it |
|---|---|
| `factory/` | The Python code. `config.py` has every setting, including the publishing lock. |
| `prompts/` | The writing rules the AI follows. Edit these to change the style. |
| `queue/` | Scripts waiting to become videos (one JSON file per video). |
| `data/` | Past titles, the render log and learnings from analytics. |
| `assets/music/` | Optional licensed music. If it's empty, music is synthesized. |
| `.github/workflows/` | The cloud schedules. |

## Safety locks
* `PUBLISHING_ENABLED = False` in `factory/config.py`. No publishing code runs while it's False.
* ElevenLabs budget guard: never more than 90% of the monthly credits, spread evenly over the month.
  When a video would cross that line, the free Kokoro voice is used instead.
* Daily hard caps in `factory/config.py`: `MAX_VIDEOS_PER_DAY`, `MAX_ELEVEN_CREDITS_PER_DAY`,
  `MAX_LLM_CALLS_PER_DAY`, plus `MAX_REDOS_PER_VIDEO` for the Redo button. Every paid call is
  counted in `data/costs.jsonl` (`python -m factory.budget status` shows today).
* **STOP file** (kill switch). `python -m factory.budget stop "why"` creates it; nothing writes,
  renders or redos while it exists. `python -m factory.budget resume` removes it. The cloud only
  sees it once it is committed and pushed, so commit `STOP` to halt GitHub Actions.
* No code path buys anything or turns on a paid plan.

## Approve / Reject / Redo
The buttons on each Telegram video now do something. `approvals.yml` runs every 15 minutes,
reads your taps and writes them to `data/approvals.jsonl` (Approve/Reject are recorded only:
nothing publishes). Redo re-renders the same script, at most `MAX_REDOS_PER_VIDEO` times
(default 2). Only the chat in `TELEGRAM_CHAT_ID` can decide.

## Make one video by hand
GitHub → **Actions** → **Render videos** → **Run workflow** → type a script path, for example `queue/2026-12-14/what-if-the-moon-vanished.json`.

## Secrets (GitHub → Settings → Secrets and variables → Actions)
| Name | Where it comes from |
|---|---|
| `ELEVENLABS_API_KEY` | elevenlabs.io → Developers → API Keys (set a credit limit on the key) |
| `CF_ACCOUNT_ID`, `CF_API_TOKEN` | Cloudflare dashboard → Workers AI → "Use REST API" |
| `PIXABAY_API_KEY` | pixabay.com/api/docs (shown when logged in) |
| `GEMINI_API_KEY`, `GROQ_API_KEY`, `PEXELS_API_KEY` | optional extras; not needed |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | @BotFather in Telegram (see the setup guide) |

Variable (not secret): `ELEVEN_VOICE_ID`, the ElevenLabs voice to use.
