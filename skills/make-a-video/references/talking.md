# Talking videos

`video cut <name> <clip>` starts this file in the project's folder. Add the rest once you've read the words.

```json
{
  "look": "proof",
  "clip": "/full/path/clip.mov",
  "fix": {"post ones": "PostOnce", "customers yet": "customers yet."},
  "drop": ["but that wasn't even the"],
  "pictures": [
    {"from": 0, "to": "@turned", "show": "photo", "img": "/full/path/call.png", "title": "1 call → $5,000"},
    {"from": "@turned", "to": "@but", "show": "photo", "img": "/full/path/email.png", "look": [0, 0.1, 1, 0.4], "at": "@five"},
    {"from": "@one of my", "to": "@just", "show": "photo", "img": "/full/path/call2.png", "stack": 2},
    {"from": "@180", "to": "@But", "show": "number", "value": "180", "full": true},
    {"from": "@I was presenting", "to": "@30", "show": "clip", "file": "/full/path/webinar.mp4", "start": 3.5}
  ]
}
```

- `from` and `to`: seconds, or the words said then. Capital letters make no difference. The first match after the picture before it counts, so use two or three words: `"@You never"`, not `"@You"`.
- `drop`: words to cut out, as said in the clip. The first time they are said is the one that goes; `"the words#2"` is the second time. `cut` already removes long pauses, stutters and most repeated takes, and lists them. `keep` brings one back, same form. Run `cut` again after a change.
- `fix`: changes the captions, never the sound. It works from the next `look`, without cutting again, and `@words` then means the fixed words. If you aren't sure what was said, ask.
- `backdrop`: a colour behind the pictures above the speaker. Without it, their own clip shows there, blurred.

| show | what it does |
| --- | --- |
| `photo` | A real picture above the speaker. `full`: true fills the frame with it instead. `stack`: 2 (or 3) fills the frame with a wide picture cut in parts, one above the other: a video call becomes two large faces. `label` says what it is. `title` puts the promise above it in large letters: use it on the first picture, up to 6 words, only what they really say. `look`: [x, y, w, h] moves in on a part at `at`, in shares of the picture from 0 to 1. |
| `clip` | The user's own video over the whole frame, without its sound: a screen recording, an event, them at work. `file`, and `start`: from which second. |
| `number` | One real number: `value`, `label`. `full`: true fills the frame; leave out `label` when the caption says it. |
| `message` | Real messages, word for word: `messages`: [{from, text}]. `from` is who wrote it, or "In the chat" when they didn't agree to be named. |
| `words` | A headline: `text`, a list of up to three lines, and `at`, when each is said. Best for the lesson at the end. |

**Mix them.** All pictures above the speaker looks flat. Start with the speaker and one picture, so people see who is talking. Then let about half of the proof fill the frame, for 1 to 3 seconds each, and come back to the speaker in between. Use `full` for the big moment (the win, the number), `stack` for calls and group photos, `clip` wherever the user has video of what they are saying. Ask once if they have such clips. Only use clips of what is really being said, or plain ones of them at work.

`full` puts a light screenshot on the brand's colour, so set `"brand": {"name": "...", "color": "#2f6bff"}`. Full pictures should be at least 1000 pixels wide. Below 600, keep them above the speaker.

**Crop before you place.** On a phone, text smaller than the captions can't be read. Cut a screenshot down to the one line that matters, about 3 wide to 2 high, so it fills the space. For example, `ffmpeg -i in.png -vf "crop=600:400:20:80" out.png` (width:height:left:top). Look at the result: no word cut in half, no strangers' names. Blur names and addresses of people who didn't agree to be shown: `ffmpeg -i in.png -filter_complex "[0]crop=300:50:20:340,gblur=sigma=14[b];[0][b]overlay=20:340" out.png` (the same left:top twice).

Two pictures one after another: let the first end where the next begins. Leave the speaker alone for a few seconds when they say something personal. Right after the first sentence isn't the place for that: keep pictures coming for the first 10 seconds.
