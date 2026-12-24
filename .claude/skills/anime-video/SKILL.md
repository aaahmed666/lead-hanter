---
name: anime-video
description: Making the "movie scene as Japanese anime" videos that trend on Facebook, with Japanese voices and Arabic subtitles, using AI video models. Use for أنمي, انمي ياباني, تريند الأنمي, Kling, Google Flow, Veo, character sheets, or any request for an AI-generated cartoon or anime reel.
---

# Anime videos in the Facebook trend style

Researched 24 December 2026. Prices, limits and models change: check the tool's own page before relying on a number.

## Never do this
- Do not draw the anime in code (SVG, HyperFrames, GSAP). The user rejected that look as weak. Code is only for subtitles, the end card and joining clips.
- No film scenes, film dialogue, or likeness of an actor in company videos, living or dead. Write an original scene with original characters. A film needs written permission from its owners.
- No generation that costs credits or money before the user approves the cost.

## What the trend looks like (watched on Facebook)
- Semi-realistic adults with real proportions, not chibi: small detailed irises, wrinkles, thick brows with hatching, medium ink lines, soft cel shading.
- Painted warm background with strong light and shadow, such as sunset on stone and dark wood.
- Calm medium shots, then an extreme close-up of the eyes with one sweat drop, then huge laughing mouths.
- The joke: an ordinary line grows into a shonen battle, with golden aura, glowing hands and a tie flying in the wind.
- Japanese voices played completely seriously. Small white Arabic subtitles with a black outline, bottom centre.

## Tools
| Tool | Cost | Notes |
|---|---|---|
| Google Flow (flow.google.com) | Free, 50 credits a day, no rollover | Works in Egypt and Saudi Arabia, 18+. Veo 3.1 Lite: 8 s at 720p with reference images = 10 credits. Omni Flash: up to 10 s, 1 credit/s at 360p, 3 at 720p. Free generation may pause 2 to 5 PM UTC. SynthID mark is always inside; the visible mark can be switched off. Commercial use follows Google's terms. |
| Kling 4.5 Preview (kling.ai) | Paid for company use. Standard about $8.80 a month, 660 credits | Best match to the trend. 3 to 45 s in one pass, Japanese voice and lip-sync. About 15 credits/s at 1080p, 4 at 480p draft. Free plan: watermark, no commercial use. |
| Kling connector for Claude | Paid credits only | `claude mcp add --transport http klingai --scope user https://kling.ai/mcp`, then sign in through /mcp. |
| Higgsfield connector | Paid | `https://mcp.higgsfield.ai/mcp`. Many models. No spending cap of its own: quote the cost first. |
| LTX-2.5 | Free weights, commercial use free under $10M revenue | Needs an NVIDIA card (CUDA). Does not run on the user's 8 GB Mac. |
| `anima` (github.com/rajendrakrdangi/anima) | MIT | A free Claude skill that plans and assembles. It still needs a video model. Very new, 2 stars. |

Start with Flow. Move to Kling only if the result is not good enough.

## Steps
1. Write an original scene of 24 to 32 s: one joke, two characters, five to eight short lines.
2. Character sheet for each: three full-body views and four head close-ups on plain light grey. The close-ups keep the face from drifting.
3. An empty location image, no people.
4. One prompt per clip: style, characters by reference, camera, timed action, the Japanese line in 「」 with who says it and how, sound, then the limits.
5. Test the cheapest quality first, fix, then the final quality.
6. Join the clips, add Arabic subtitles and the end card with HyperFrames or CapCut. Never ask the video model for Arabic text.
7. Show the user. Publish only after a clear yes, and label it as AI-made.

## Style wording that works
> Hand-drawn 2D TV anime for adults, semi-realistic proportions, clean ink contour lines of medium weight, flat cel colours with one soft shadow tone, fine hatching on eyebrows, small dark irises of normal size, painted background with warm sunset light, light film grain. Not 3D, not a photo, no doll-like eyes.

## Mistakes to avoid
- The sheet showing up inside the video: say "use as reference only, full-frame shots, no panels, no text".
- Faces drifting: repeat the clothes and hair in the same words in every clip.
- The wrong mouth moving: name the only speaker in each shot, and say the other keeps the mouth closed.
- Too many lines: about 12 to 18 Japanese syllables for each 3 seconds.

## Learned from the first Flow video (24 Dec 2026)
- Make a still key image for each shot first (Nano Banana, no credits used), check clothes and positions, then animate it. Fixing a still is free; a wrong clip costs 10 credits.
- "Audio generation failed" is refunded. Longer Japanese lines and simpler sound directions fixed it.
- Say "LONG-SLEEVED" and repeat every garment. One clip still changed the student's hoodie to a grey shirt; a tighter crop on the other character saved it.
- Clips often dissolve between two shots. Cut the dissolve out and keep a hard cut.
- Speech times: measure the level between 250 and 3000 Hz per quarter second, then set the subtitles from it. Someone who can hear still has to check them.
- Working example outside the repo: `studio/anime/03-principal-ai/build.py` (cuts, crop, subtitles, end card).
- A live scene as source: the user and friends who agreed act it on a phone (20 to 45 s), and that video is the reference for faces, timing and gestures.
