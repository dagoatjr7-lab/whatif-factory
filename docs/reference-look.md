# Reference look (owner video, 2026-12-15)

The owner sent a reference short on Telegram ("I need the quality to be better"):
a flat cartoon, 85 s, bean-head characters in close-up against a simple city
street, huge word-by-word captions, clean saturated colors, narration at
-15 LUFS. Our audio already matches that master level.

What differed was framing: our town shots sat far back (tiny cast, empty
pavement filling the foreground), while the reference keeps faces big and the
frame full.

Applied for future renders (owner chose "next videos only"; Sun West and the
in-flight Spin render keep their framing):

- `camAt` in both `story.ts` files multiplies FOV by 0.72 on non-space shots.
  Zooming crops empty foreground without moving the camera through geometry.
  Verified with local stills (spin frames 90/700, sunwest frame 30): cast reads
  big, action still in frame.
- Captions (`captions.tsx`, both videos): font 80 -> 104 px (wide cards 68 -> 84),
  max width 940 -> 1000, start raised slightly. Active word yellow, rest white,
  plum outline — unchanged.
- Space/globe shots are intentionally untouched.

The reference file itself was fetched with `.github/workflows/fetch-reference.yml`
into a workflow artifact (not committed).
