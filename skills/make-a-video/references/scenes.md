# Scenes for script videos

```json
{
  "title": "Post once, not six times",
  "look": "paper",
  "brand": {"name": "PostOnce", "logo": "/full/path/logo.svg", "color": "#2f6bff", "url": "postonce.to"},
  "voice": "free",
  "scenes": [
    {"say": "You made one video.", "show": "person", "pose": ["hold", "cheer"], "at": "@one", "holds": {"img": "/full/path/thumb.jpg"}},
    {"say": "One video, three apps, three uploads.", "show": "tally", "word": "uploads", "items": [{"img": "app:tiktok"}, {"img": "app:instagram"}, {"img": "app:youtube"}]},
    {"say": "PostOnce sends it everywhere.", "show": "flow", "from": {"img": "/full/path/logo.svg", "label": "PostOnce"}, "to": [{"img": "app:tiktok"}, {"img": "app:instagram"}, {"img": "app:youtube"}], "at": ["@sends"]}
  ]
}
```

- **Pictures**: a full path, or a file beside `video.json`. `app:tiktok`, `instagram`, `youtube`, `facebook`, `linkedin`, `threads`, `x`, `pinterest`, `bluesky` are the apps' logos. A `.jpg` fills its frame; a `.png` or `.svg` sits inside it, like a logo.
- **Times** (`at`): seconds from the start of that sentence, or `"@word"` for when it's said, or `"@word+0.3"`. Give a list when several things appear. Leave it out and they are spread evenly.
- **No picture of it?** In `paper`, `{"draw": "camera", "label": "film"}` draws one: `camera`, `phone`, `calendar`, `clock`, `money`, `heart`, `mail`, `laptop`, `idea`, `book`, `cup`, `home`, `shop`, `cart`, `star`, `mic`, `bread`, `bag`, `chart`, `play`, `dumbbell`, `plant`. Something else: write a simple black-line `.svg` yourself and use it as `img`. A video of words in boxes looks like any other.
- An item is a word, `{"label"}`, `{"img"}` or `{"draw"}`, and `img` and `draw` can have a `label`.
- `"example": true` works on every scene and shows a small tag.
- One look per video. You can't mix `paper` and `night`.
- `brand.color` colours everything. The name and logo only show in the scenes where you put them, so put them in at least one. `"sounds": false` turns off the small clicks.
- `"voice"`: `"free"`, or leave it out and give the recording to `video voice`.

## `paper`: drawn by hand

| show | what it does |
| --- | --- |
| `person` | The character. `pose`: one or a list of `stand`, `think`, `tired`, `cheer`, `point`, `hold`, `shrug`. `holds`: {img or label}. `says`: a speech bubble, with `saysAt`. |
| `tally` | The same job again and again: `items` land, a counter goes up, `word` is what is counted. |
| `flow` | One thing goes to many: `from`, `to` (1 to 9). `"way": "in"` turns it round. `what`: {img} goes into the middle first. |
| `versus` | `bad` is crossed out, `good` is circled. Each {title, items}. `at`: [bad, crossed out, good, circled]. `"person": true` adds the happy character. |
| `list` | 2 to 5 `items` get ticked: words, or {img, label}. |
| `picture` | The user's own `img`, taped to the page. `ring`: [x, y, w, h] circles a part, in shares of the picture from 0 to 1. |
| `words` | One or two big words: `text`. `logo` puts their logo above. |
| `comment` | The ending: `word`. |

## `night`: product demos

| show | what it does |
| --- | --- |
| `screen` | Their **real** screenshot, `img`. `look`: [x, y, w, h] moves in on a part at `at`. `press`: [x, y] taps there. `label` sits above. Shares of the picture from 0 to 1. Best scene there is: use it whenever you have a screenshot. |
| `plan` | The finished week, a strong first scene. `posts`: up to 7 of {day, img, time, apps: [{img}]}, `title`, `by`: the logos that did it. |
| `posts` | Their posts are read, then the best stand out. `posts`: up to 9 of {img, views}, `best`: [2, 7] (the first is 0), `account`: {img, label}, `at`: [reading, best]. |
| `chat` | `app`: {img, label}. `ask` is typed, `reply` lines arrive. |
| `menu` | A settings screen: `title`, `rows` of {label, img, note}, `pick` is pressed, or `button` is. `done`: what it then says. |
| `cards` | 1 to 4 `items` of {title, text, img, value}. |
| `week` | A week that fills up: `posts` of {day: 0 to 6, time, img}. |
| `flow` | One thing goes to many: `from` {img, label}, `what`: {img} goes in first, `to`: 1 to 9 {img, label}, each gets a tick. |
| `join` | Two logos snap together: `a`, `b`. |
| `film` | A phone recording: `line`, or `img`. |
| `words` | Up to three big lines: `text`. `logo` puts their logo above. A good ending when there is no comment word. |
| `comment` | The ending: `word`, and `gift`: {img, from, text}, the message they get. |
