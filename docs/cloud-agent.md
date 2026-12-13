# Running the agent on a machine that never sleeps

The agent (me) is just a process on the computer it was started on. To keep working
while your PC is off, move that process to an **always-on Linux machine** and connect
to it from your phone or laptop. Nothing about the factory changes: GitHub still does
the writing and rendering, Telegram still does approvals.

## What you get

| | PC setup (today) | Always-on host |
|---|---|---|
| Agent available when PC is off | no | **yes** |
| Session list survives reboots | no | **yes** (sessions live in the host's database) |
| Works from the phone | only while PC is on | **yes** |
| Renders 3D videos | yes (GPU) | **no** — keep that on GitHub Actions |
| Cost | electricity | $0–5/month + model usage |

> The model behind the agent is billed wherever it runs. On a server, the same
> OpenCode account is used, so check your plan's usage limits before leaving a job
> running unattended.

## Pick a host

| Option | Spec | Cost | Notes |
|---|---|---|---|
| **Oracle Cloud Always Free** | 4 ARM cores, 24 GB RAM, 200 GB disk | **$0 forever** | Card required at signup; "out of capacity" errors are common — try another region or retry |
| **Hetzner CX22** | 2 vCPU, 4 GB RAM, 40 GB disk | ~€4/month | Dead simple, no capacity games, EU/US locations |
| **Old laptop / mini PC at home** | anything from 2015+ | $0 + electricity | Same steps; just keep it plugged in and disable sleep |
| GitHub Actions only | runner VM per job | $0 on a public repo | Runs `opencode run` on a schedule; not a live session, and needs a model API key as a repo secret |

Rendering stays on GitHub Actions in every case. None of these hosts has the GPU or
the time budget to render a 60 s 3D video.

## Setup (Ubuntu 22.04+/Debian 12+)

Run this on the new host, from a normal user account (not root):

```bash
git clone https://github.com/dagoatjr7-lab/whatif-factory.git ~/whatif-factory
cd ~/whatif-factory
bash tools/cloud-agent-setup.sh
```

The script:

1. installs OpenCode (`curl -fsSL https://opencode.ai/v2/install | bash`);
2. clones nothing (you cloned it already) and checks dependencies;
3. writes a password to `~/.config/opencode/server-password` (mode 600);
4. installs `/etc/systemd/system/opencode.service` so the server starts at boot and
   restarts if it crashes;
5. leaves the server listening on `127.0.0.1:4096` only — not the open internet.

Then, once:

```bash
opencode auth login     # sign in with the same OpenCode account as on the PC
sudo systemctl restart opencode
```

## Reach it from your phone or laptop

Do **not** open port 4096 to the internet. Two safe ways:

**A. Tailscale (recommended).** Free for personal use, no ports, works through any
router:

```bash
curl -fsSL https://tailscale.com/install.sh | sh
sudo tailscale up
tailscale ip -4          # e.g. 100.101.102.103
```

Install the Tailscale app on the phone, sign in to the same tailnet, then:

* phone: open `http://100.101.102.103:4096` in the browser (web UI), sign in with the
  password from `~/.config/opencode/server-password`;
* laptop: `opencode --server http://100.101.102.103:4096`.

**B. OpenTunnel.** If you prefer `opencode pair --remote`, run it on the host while
you have the phone in hand. It enables the same relay your PC used, and the pairing
link is single-use and expires in 5 minutes.

## Make it work while you sleep (optional)

A cron entry turns the host into a night shift, not just a chat window:

```cron
# every day at 12:00 UTC: check the night's renders and report to Telegram
0 12 * * * cd $HOME/whatif-factory && $HOME/.opencode/bin/opencode run \
  "Read data/videos.jsonl. Report the last 24h: rendered, failed, QC problems. \
   If a render failed on the same step twice, say why and what you would change. \
   Do not push or spend money." >> $HOME/agent.log 2>&1
```

Set hard rules for unattended runs in `AGENTS.md` (no `git push`, no paid API calls,
no workflow dispatch without approval). The factory's own locks still apply: `STOP`,
`PUBLISHING_ENABLED = False`, and the daily caps in `factory/config.py`.

## Security checklist

- [ ] Password stored only in `~/.config/opencode/server-password` (600) and rotated
      with `opencode service set password "..."` if leaked.
- [ ] The server binds to `127.0.0.1` (or the Tailscale IP), never `0.0.0.0` on a
      public VPS without TLS.
- [ ] Unattended jobs run with read-only expectations in `AGENTS.md`.
- [ ] Repo access on the host uses a deploy key or fine-grained token, not a personal
      admin token.

## Moving the current session

Sessions live in the host's database (`opencode debug paths db`), so the server starts
empty. The repository, this doc and `AGENTS.md` carry the project context; copy
anything else you need into `docs/HANDOFF.md` before switching away from the PC.
