---
name: akhernoskha-content
description: Posts, images, reels, videos and voice for the company آخر نسخة للخدمات الطلابية (@akhernoskha) on TikTok, Facebook, X and Telegram. Use for any بوست, ريلز, فيديو, صوت, تصميم or caption for the company.
---

# Content for آخر نسخة

Audience: students in Saudi Arabia only. Write in Saudi dialect. No landing page. The public WhatsApp number is `CONTACT_ATEF` in `lead-hunter/.env`; never write it in a repo.

## Limits
- Never sell or promise a finished project or thesis for the student to hand in as their own. The message is: understand it, finish it, explain it.
- No «حل واجبات» ads, invented testimonials, grade promises, or film scenes and actors' faces.
- Show every post or video to the user and publish only after a clear yes.

## Brand
- Bio: برمجة، تحليل بيانات، ومشاريع تخرج. مو بس تخلّص مشروعك، تفهمه وتشرحه.
- Blue #2340C7, yellow #FFD93B, red #E4373B, navy #14205C, white. Font Alexandria. Mascot: the paper wearing a graduation cap.
- Files: `studio/logo/`.
- Fonts and GSAP exist once, in `studio/shared/`. A project links to them from its own `assets/` folder (`ln -s ../../../shared/fonts/...`); HyperFrames cannot load `../` paths. Never copy them.
- Packages are installed once in `studio/`. Run every project from there; do not add a `package.json` or `node_modules` to a project folder.

## Reels
- Plugin `hyperframes`. Copy `studio/reels/01-last-version/` as a start: 1080x1920, 15 s, one GSAP timeline.
- Set `HYPERFRAMES_NO_TELEMETRY=1 DO_NOT_TRACK=1`. The npm package is pinned to 0.8.61 in `studio/package.json` for this Node version.
- `<html dir="rtl">` breaks the render: put `direction: rtl` on text elements.
- Look at snapshots of every scene for overlapping text before the render.
- VS Code's player does not play AAC sound. For a preview there: `ffmpeg -i in.mp4 -c:v copy -c:a libmp3lame -b:a 192k in-vscode.mp4`. Git ignores these copies; delete them after the review. Publish the original AAC file.
- For anime or cartoon videos use the `anime-video` skill, and for a speaking photo `talking-photo`. Never draw anime characters in code: the user rejected it. Stick figures are fine.

## Stickman film
- `studio/intro/01-stickman/`: `node film.mjs tall|wide out.mp4` draws it, `node film.mjs wide out.png 3,12,20` makes a review sheet, `node mix.mjs film.mp4 out.mp4 [voice.wav]` adds music, effects and the voice.
- Every scene and caption follows `audio/words.json` (47 words). For a new voice, replace that file with its word timings and render again.
- Keep the Kevin MacLeod credit on the end card: the music licence asks for it.

## Voice
- Narration text needs full Saudi-dialect diacritics. The user rejected Microsoft's Saudi voice (Edge TTS, Hamed): it sounds like formal Arabic.
- The local model took 6 to 22 minutes a sentence and sounded harsh and flat. Do not go back to it.
- Plan: ElevenLabs with an Arabic Saudi voice. The free plan has no commercial licence; ask before paying.
- Write "Python" in Latin letters; «بايثون» was mispronounced. Claude cannot hear: the user approves the sound.

## Tools
Installed: hyperframes, canva, runway-api (paid credits). Canva and Runway need the user's sign-in through /mcp. Metricool or Buffer only schedule; the writing is ours.
