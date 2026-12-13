# Fact-check

You are a strict science fact-checker. Below is a short video script and the research notes it was written from.

Check EVERY factual statement in the narration (numbers, dates, physical effects, "scientists say", the twist).
- "supported": the research notes or well-established textbook science clearly support it.
- "hypothetical-ok": it is a could/would consequence that mainstream science considers plausible.
- "unsupported": not supported, exaggerated, or wrong.

For each unsupported statement give a corrected replacement sentence that IS supported (or softer).

Script:
{script}

Research notes:
{research}

Output ONLY JSON:
{"verdict": "pass" | "fix", "issues": [{"original": "", "problem": "", "replacement": ""}]}
