---
name: make-a-video
description: Make a finished vertical video (Reel, TikTok, Short) on the user's own computer, for free. Three kinds - a drawn video from a script with no camera (faceless), a talking video cut and captioned from the user's own clip with real proof on screen (also as a reaction, in front of a post or article like a green screen), and a product demo. Use for "make a video about this", "turn this script into a video", "edit my talking video", "add captions and cut the pauses", "make a reaction video", "green screen me over this post", "make a faceless video", "make a demo of my app". To write a script like a video they show you, use make-one-like-this first. To check a finished video, use video-check.
metadata:
  author: PostOnce
  version: "0.1.0"
---

# Make a video

You write one short file that says what is said and what is shown. The tool draws it, times it to the voice, adds captions and checks the result.

`video` means `node "<this skill's folder>/scripts/video.mjs"`. It needs Node.js 22+, ffmpeg and [uv](https://docs.astral.sh/uv/). It works on this computer only, with no account or key. Without commands (Claude on the web or phone), say that this one needs Claude Code, Codex or another app that can run commands, and offer to write the script instead.

## 1. Which kind

Don't ask what you can see. A clip of the user talking means **talking**. An app or a product to show means **demo**. A script or a topic means **drawn**. Only ask when it really could be two of them.

| Kind | Look | Setup |
| --- | --- | --- |
| Drawn (faceless) | `paper`: hand-drawn, a small character | `video setup script` |
| Demo | `night`: dark, clean screens and real logos | `video setup script` |
| Talking | `proof`: their face, with real pictures above them, filling the screen, or behind them (a reaction) | `video setup talking` |

Before the first setup, say it once: **"I need to install the video tools, about 1 GB, one time. OK?"** Wait for the yes. For a script video with the user's own recording, run both setups.

## 2. What you need from them

Ask for everything missing in **one** message, and offer to go on without it:

- **Their real pictures**: screenshots, photos, their logo. For a talking video also short clips, such as a screen recording or them at work. This decides how good the video is. A real screenshot beats anything drawn.
- **Their voice** (script videos): a phone recording of the script is best. Or the free voice, English only sounds best. Say it's a computer voice.

Never invent proof. Numbers, messages, reviews and results on screen are the user's real ones. For made-up example posts, set `"example": true`, and a small tag says so. That also goes for a made-up "Posted" or a made-up schedule.

## 3. Script videos (drawn and demo)

1. No script yet? Write one: 40 to 75 words (about 2.5 words a second, so 15 seconds is 38 words), short sentences, the result in the first one. Don't say web addresses: show them. If `~/.postonce/voice.md` exists, use it. **Show it and get a yes before the voice.**
2. `video new <name>` prints the folder. Write `video.json` there. See [references/scenes.md](references/scenes.md) for every scene and an example.
3. `video voice <name> [recording]` prints each word with its time.
4. `video look <name>` makes one picture of the whole video. **Open it yourself**, fix what's wrong, then show it: **"This is how it will look. Make it?"**
5. After the yes: `video make <name>`.

What makes these good:

- **One sentence, one scene.** Nothing stays longer than about 4 seconds. Never the same scene three times in a row.
- **The first scene shows the result**, not a logo or a title, and it is full from the first moment: start its `at` with 0. That frame is also the cover.
- Things appear **when they are said**: `"at": "@word"`. That is what makes it feel edited.
- Use the real product's words and buttons. If you don't know what a screen says, ask for a screenshot and use `screen`. No screenshot? Leave that step out or show the result instead (`flow`, `plan`). Don't make up a screen.

## 4. Talking videos

1. `video cut <name> <clip>` cuts long pauses, stutters and repeated takes, prints the words, and lists what it cut. The first time takes a few minutes. The original clip is never changed.
2. **Read the words.** Fix names and wrong words with `"fix": {"what it wrote": "what was said"}`, and add missing full stops the same way. If you aren't sure of a name, ask. If they said to just make it, use your best guess and name it when you send the video.
3. Something said twice is still there, or something good is gone? Use `"drop"` or `"keep"` and cut again. See [references/talking.md](references/talking.md).
4. Go through the words and place their real pictures **when they are talked about**. Something new every 3 to 5 seconds, most of all in the first 5. Let about half fill the screen (`full`, `stack`, `clip`), the rest sit above them.
5. **Reacting to a post, article or video?** Put it `behind` them from the first second, and mark the words they talk about. See "Reaction" in talking.md. No screenshot yet? Take one yourself if you can open the page, or ask for it.
6. `video look <name>`, open it, fix it, show it, then `video make <name>` after the yes.

**Never change what they said.** Cutting is fine. Joining words from different places into a sentence they never said is not.

## 5. Finish

`make` checks the size, sound, captions and covered areas. Fix every FAIL and make it again. A WARN is something to look at: if a caption is right and it only misheard a name, leave it; a caption that is wrong goes in `fix`. Then look at the check picture it names, and send the video with one line on what you'd still improve.

Then ask one thing: **"Want to change anything, or post it?"** To change something, edit `video.json` and run `look` and `make` again. The new video gets the next number, such as `name-2.mp4`; the old one stays. A changed sentence needs `voice` again. To post, use `post-everywhere`. Don't post without a yes.

Only promise a comment word ("Comment GUIDE") when the user really sends something back. PostOnce doesn't send those messages for them.

If it says something is missing, run the setup for that kind. If a command fails twice the same way, stop, show the message, and offer the script and scene plan instead.

The engine is a slim version of [ContentSkills](https://github.com/blotato/contentskills) (MIT). Its licence and the fonts' licences are in `engine/`.
