---
name: akhernoskha-content
description: Posts, images, reels, videos and voice for the company آخر نسخة للخدمات الطلابية (@akhernoskha) on TikTok, Facebook, X and Telegram. Use for any بوست, ريلز, فيديو, صوت, تصميم or caption for the company.
---

# Content for آخر نسخة

Audience: students in Saudi Arabia only. Write in Saudi dialect. No landing page. The public WhatsApp number is `CONTACT_ATEF` in `lead-hunter/.env`; never write it in a repo.

## Limits
- Captions, posts and scripts follow the user's `ai-tells` skill before anyone sees them.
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
- Plugin `hyperframes`. Copy `studio/reels/01-last-version/` as a start: 1080x1920, 23 s, one GSAP timeline. The spoken times are in its `const T` line, and `sfx.py` reads the same line. The published file is `akhernoskha-malafak-nihai.mp4`; `reel-01.mp4` is the first version, without speech.
- Set `HYPERFRAMES_NO_TELEMETRY=1 DO_NOT_TRACK=1`. The npm package is pinned to 0.8.61 in `studio/package.json` for this Node version.
- `<html dir="rtl">` breaks the render: put `direction: rtl` on text elements.
- Look at snapshots of every scene for overlapping text before the render.
- VS Code's player does not play AAC sound. For a preview there: `ffmpeg -i in.mp4 -c:v copy -c:a libmp3lame -b:a 192k in-vscode.mp4`. Git ignores these copies; delete them after the review. Publish the original AAC file.
- For anime or cartoon videos use the `anime-video` skill, and for a speaking photo `talking-photo`. Never draw anime characters in code: the user rejected it. Stick figures are fine.

## Stickman film
- `studio/intro/01-stickman/`: `node film.mjs tall|wide out.mp4` draws it, `node film.mjs wide out.png 3,12,20` makes a review sheet, `node mix.mjs film.mp4 out.mp4` adds the voice, music and effects. The finished films are `intro-tall.mp4` and `intro-wide.mp4`.
- Every scene and caption follows the word times in `audio/koda.json`. For a new recording, add its pauses to `retime.py`, run it, then render with `VOICE=<name>`.
- Keep the Kevin MacLeod credit on the end card: the music licence asks for it.

## Voice
- Narration text needs full Saudi-dialect diacritics. The user rejected Microsoft's Saudi voice (Edge TTS, Hamed): it sounds like formal Arabic.
- The local model took 6 to 22 minutes a sentence and sounded harsh and flat. Do not go back to it.
- **The company voice is Koda**, chosen by the user on 28 December 2026: Google AI Studio, Generate speech, model Gemini 3.8 Flash TTS, speaker Koda. Free, in the user's own account.
- Style text: "Native Saudi man from Riyadh, authentic Najdi Saudi dialect (not Modern Standard Arabic, not Egyptian). Young, warm, friendly, natural conversational storytelling, medium-brisk pace."
- Say in the caption that the voice is made with AI. Google may use text from the free plan to improve its products, so send no private data.
- Write "Python" in Latin letters; «بايثون» was mispronounced. Claude cannot hear: the user approves the sound.

## Publishing
The company has four pages: X, TikTok, Facebook and a Telegram channel, all `akhernoskha`. After a clear yes from the user, publish from their Chrome. Check the active account before each one.
- X: `x.com/compose/post`, under 280 characters.
- TikTok: `tiktok.com/tiktokstudio/upload`. Pick each hashtag from the list, or it stays plain text. Under "Show more", turn on "AI-generated content" and "Disclose post content" with "Your brand". The post stays "Only me" during a review of a few minutes.
- Facebook: switch to the page, and type the text after the video has loaded, because the form resets. Turn on the AI label and leave the paid promotion off. Switch back to the personal profile when done.
- Telegram: Enter sends the message, so paste the whole caption. Readers cannot write to a channel: point to the WhatsApp link in its description.
- Write the links in `studio/posts/`.

## Tools
Installed: hyperframes, canva, runway-api (paid credits). Canva and Runway need the user's sign-in through /mcp. Metricool or Buffer only schedule; the writing is ours.
