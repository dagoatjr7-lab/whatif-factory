# Connecting YouTube, TikTok and Instagram

Short answer: **I never need your password.** Each platform gives a *token* instead, and you paste that
token into this repo's GitHub Secrets. The factory can then upload on your behalf — but only when you
turn publishing on, which is currently off (`PUBLISHING_ENABLED = False` in `factory/config.py`).

Three things are true for all three platforms:

1. You create a small "app" in the platform's developer console. That app is the factory's identity.
2. You log in once and approve a permission ("upload videos"). The platform hands back a token.
3. Tokens expire, so each app also needs a *refresh token* (YouTube) or a long-lived token you renew
   (Instagram, TikTok).

**The catch to know up front:** all three platforms let an app upload immediately, but they only let
it post *publicly* after they review the app. Until then YouTube locks uploads to private, TikTok saves
them as drafts, and Instagram will not publish. That review is free but takes days to weeks. So the
realistic plan is: build it now, get it public later, post by hand in between.

---

## YouTube

**What you do (about 10 minutes):**

1. Go to <https://console.cloud.google.com> and create a project, e.g. `whatif-factory`.
2. **APIs & Services → Library →** search **YouTube Data API v3** → **Enable**.
3. **OAuth consent screen**: choose **External**, fill in app name and your email, add yourself as a
   **Test user**. Leave it in *Testing* for now — that is enough to upload to your own channel.
4. **Credentials → Create credentials → OAuth client ID → Desktop app**. Copy the **client ID** and
   **client secret**.
5. Run the consent flow once (I can write the 30-line script for this) and copy the **refresh token** it
   prints. That token is the one that lasts.

**What goes in GitHub Secrets:** `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `YOUTUBE_REFRESH_TOKEN`.

**How an upload works:** exchange the refresh token for an access token (1 hour), then one resumable
`videos.insert` call with the file, title, description and `privacyStatus`.

**Two limits that actually bite:**

- **Quota.** 10,000 units a day, and one upload costs 1,600 → about **6 videos/day**, and nothing left
  for anything else. Fine for now; it caps the channel at 6/day.
- **The unverified-app rule.** An API project created after July 2020 that has not passed YouTube's
  audit can only upload **private** videos. To publish publicly you apply for the *YouTube API Services
  audit* (Console → OAuth consent screen → **Publish app**, then the audit form). It is free and asks
  what your app does. This is the single most confusing part of YouTube automation; expect one round of
  questions before it is granted.

---

## TikTok

**What you do:**

1. Your account must be a **Business** or **Creator** account (Settings → Account → Switch to Business).
2. Go to <https://developers.tiktok.com>, create an app, and add the **Content Posting API** product.
3. Request the scopes `video.upload` (draft to the inbox) and `video.publish` (direct post).
4. Add your own TikTok account as a **target user** in the sandbox.
5. OAuth 2.0 with PKCE; the tokens last 24 h and the refresh token 365 days, so the factory keeps a
   refresh token and renews quietly.

**What goes in GitHub Secrets:** `TIKTOK_CLIENT_KEY`, `TIKTOK_CLIENT_SECRET`, `TIKTOK_REFRESH_TOKEN`.

**The catch:** until TikTok approves your app, `video.publish` posts land as **private (SELF_ONLY)** and
only sandbox users can see them. `video.upload` works right away and puts the video in the account's
inbox, where you open the app and tap post — that is a genuinely good middle step: the file and the
caption are already there, you just add the final tap. Public direct-post needs the audit.

**Also:** TikTok is strict about watermarks and about re-uploads of other platforms' videos, and a
brand-new account that posts 5 videos a day looks like spam. One or two a day is safer.

---

## Instagram (Reels)

**What you do:**

1. Convert the account to **Business** or **Creator** (free, Settings → Account type).
2. Link it to a **Facebook Page** you own.
3. Go to <https://developers.facebook.com>, create an app of type **Business**, add the
   **Instagram Graph API** product.
4. Ask for the permissions `instagram_basic`, `instagram_content_publish`, `pages_show_list`.
5. Get a **long-lived token** (60 days) with the Graph API Explorer, then exchange it for the 60-day
   token and store it. Renew it before it expires; the factory can remind you.

**What goes in GitHub Secrets:** `IG_USER_ID`, `IG_ACCESS_TOKEN`.

**How a post works:** Instagram does not accept a file upload. You first `POST /{ig-user-id}/media`
with `media_type=REELS`, a **public URL** to the MP4, and the caption; it returns a container id. You
poll until the container says `FINISHED`, then `POST /{ig-user-id}/media_publish`.

The public-URL requirement is why Instagram is the one that needs a hosting step: the video has to sit
somewhere public for a minute. GitHub Actions Artifacts are private, so the factory would upload to a
free public bucket (Cloudflare R2, which this repo already has keys for) and give Instagram that link.

**The catch:** development-mode apps can only post to accounts with a role on the app, and App Review
is required before real public posting. Also a hard cap of **50 posts per 24 hours**.

---

## What I recommend, in order

1. **Now:** keep the Telegram approval step and post by hand from the Telegram file. It costs about a
   minute per video and it is the only way to learn which videos actually land. No reviews, no tokens.
2. **Next:** add **TikTok `video.upload` (inbox)**. It works before any audit, so the video and caption
   are already in the app and you only tap post. Highest value for the least paperwork.
3. **Then:** YouTube with the audit, because a private-only upload is useless and the audit is the gate.
4. **Last:** Instagram, because it needs the extra hosting step and the strictest review.

## How this stays safe

- `PUBLISHING_ENABLED = False` blocks every publish path. It only becomes `True` when you say so.
- Tokens live in GitHub Secrets, never in the repo and never in a script.
- Every publish would be its own workflow job, so it shows up in the Actions log with the exact
  video id and account.
- Your passwords, 2FA and passkeys never leave your phone. A token can be revoked from the platform's
  own settings page in seconds if anything looks wrong.

## What I need from you when you're ready

For each platform you want: the client id/secret from step 4 (or the equivalent), and the refresh or
long-lived token from step 5. Send them through **GitHub Secrets** (Settings → Secrets and variables →
Actions), not in chat. Then I write `factory/publish.py` with one adapter per platform, behind the lock,
and you test it on one video with `privacyStatus=private` / `SELF_ONLY` first.

## What is already built

`factory/publish.py` exists now, with a TikTok (inbox draft) and a YouTube (resumable) adapter,
`.github/workflows/publish.yml` runs one of them by hand, and `.github/workflows/publish-next.yml`
repeats it every 30 minutes for the latest approved, not-yet-sent video per platform.

Status as of 2026-12-15:

- **YouTube**: OAuth client created, owner account added as a test user, authorization completed.
  `YOUTUBE_CLIENT_ID/SECRET/REFRESH_TOKEN` are in GitHub Secrets. Uploads land **private** until the
  YouTube API audit clears the project.
- **TikTok**: app + sandbox (`whatif-test`) created with Login Kit and Content Posting API
  (`video.upload`); @actuallyhappened3d connected as sandbox target user and OAuth scopes granted.
  `TIKTOK_CLIENT_KEY/SECRET/REFRESH_TOKEN` in GitHub Secrets currently hold the **sandbox** pair.
  A sandbox draft upload of a real episode was verified end-to-end (`SEND_TO_USER_INBOX`).
  Production review still needs a demo video in the portal form; afterwards the production
  key/secret pair must be re-stored.
- **Public pages**: terms and privacy are live at
  `https://dagoatjr7-lab.github.io/whatif-factory/`, and TikTok verified that URL prefix.

The only gate left is **the lock**: `PUBLISHING_ENABLED = True` in `factory/config.py`, a one-line
change I only make when you say "turn publishing on".

Even then, the Publish workflow refuses unless the video's Telegram card was tapped **Approve**
(the latest decision in `data/approvals.jsonl` must be `approve`). A later Reject blocks it again.
TikTok lands as a draft in your inbox — you tap Post. YouTube uploads as `private` until the API
audit clears the project.
