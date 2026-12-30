# Talking videos

`video cut <name> <clip>` starts this file in the project's folder. Add the rest once you've read the words.

```json
{
  "look": "proof",
  "clip": "/full/path/clip.mov",
  "fix": {"post ones": "PostOnce", "customers yet": "customers yet."},
  "drop": ["but that wasn't even the"],
  "pictures": [
    {"from": 0, "to": "@turned", "show": "photo", "img": "/full/path/call.png"},
    {"from": "@turned", "to": "@but", "show": "photo", "img": "/full/path/email.png", "look": [0, 0.1, 1, 0.4], "at": "@five"},
    {"from": "@180", "to": "@But", "show": "number", "value": "180", "label": "winners"}
  ]
}
```

- `from` and `to`: seconds, or the words said then. Capital letters make no difference. The first match after the picture before it counts, so use two or three words: `"@You never"`, not `"@You"`.
- `drop`: words to cut out, as said in the clip. The first time they are said is the one that goes; `"the words#2"` is the second time. `cut` already removes long pauses, stutters and most repeated takes, and lists them. `keep` brings one back, same form. Run `cut` again after a change.
- `backdrop`: the colour behind the pictures, dark by default.

| show | what it does |
| --- | --- |
| `photo` | A real picture above the speaker. `label` says what it is. `look`: [x, y, w, h] moves in on a part at `at`, in shares of the picture from 0 to 1. |
| `number` | One real number: `value`, `label`. |
| `message` | Real messages, word for word: `messages`: [{from, text}]. |
| `words` | A headline: `text`, a list of up to three lines, and `at`, when each is said. Best for the lesson at the end. |

**Crop before you place.** On a phone, text smaller than the captions can't be read. Cut a screenshot down to the one line that matters, about 3 wide to 2 high, so it fills the space. For example, `ffmpeg -i in.png -vf "crop=600:400:20:80" out.png` (width:height:left:top). Look at the result: no word cut in half, no strangers' names. Blur names and addresses of people who didn't agree to be shown.

Two pictures one after another: let the first end where the next begins. Leave the speaker alone for a few seconds when they say something personal. Right after the first sentence isn't the place for that: keep pictures coming for the first 10 seconds.
