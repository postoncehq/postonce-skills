# carousel.json

Pictures are paths next to `carousel.json`, or full paths. JPG, PNG or WebP. iPhone HEIC photos work on a Mac.

## For the whole carousel

| Field | What it does |
| --- | --- |
| `look` | `bold`, `photo` or `post` |
| `slides` | 2 to 35 slides |
| `name`, `handle`, `avatar` | Who it's from. `post` needs `name`. `photo` doesn't show them: the app already puts the name above the post. |
| `color` | Their colour, as `#1f5eff`. Text on it turns black or white by itself. In `photo` it's the background behind `whole` pictures. |
| `dark` | `true` for dark slides (`bold` and `post`) |
| `tall` | `true` for 1080x1920, TikTok only. Otherwise 1080x1350. |

Text gets smaller until it fits. If it still doesn't fit, nothing is saved and you hear which slide to cut. Start a new line with `\n`: a title then gets small enough to keep your lines.

## bold

Any of these on a slide: `label` (small line on top), `number` (very big), `title`, `text`, `list`, `compare`, `picture`, `ask` (a button shape, for the last slide). Put `*stars*` around one or two short words in a title to mark them, on two slides at most. In other text, stars make words heavier.

- `list`: up to 3 items with `{"title", "text"}`, or up to 6 short strings. The numbers carry on over the next slides, so a list of 9 takes three slides. On a slide that repeats all the steps, add `"restart": true` to count from 1 again.
- `compare`: exactly two `{"title", "text"}`. The better one goes second: it gets the colour.
- `number`: a figure or one short word, such as `"4"`, `"$5k"`, `"73%"` or `"Half"`.
- One step on each slide: put `"Step 1"` in `label`.

```json
{"look": "bold", "handle": "@pawsandclaws", "color": "#0f8a5f", "slides": [
  {"title": "Your dog *hates* nail day", "text": "Two things to do first, and one to stop."},
  {"title": "Before you start", "list": [{"title": "Walk first", "text": "A tired dog sits still."}, {"title": "Show the clipper", "text": "Let them smell it. No cutting yet."}]},
  {"title": "How much to cut", "compare": [{"title": "A lot", "text": "You hit the quick and it bleeds."}, {"title": "A little", "text": "Two small cuts on each nail."}]},
  {"title": "Save this for Sunday", "ask": "Follow for calmer grooming"}
]}
```

## photo

Slide 1 needs a `picture`. Use one on most slides; a slide without one is plain `color`, good for a strong quote. Add a `title` (black on white), `text` (white), or both, or nothing.

- `place`: `top`, `middle` (normal) or `bottom`. Keep it off faces.
- `focus`: which part of the photo stays when it's cropped, as `"50% 20%"`: from the left, then from the top. A lower second number keeps more of the top. A tall photo only moves up and down, a wide one only sideways.
- `whole`: `true` shows the whole picture under the words, on `color`, or on a blurred copy if there is no `color`. Use it for screenshots and wide photos. A thin strip of text looks small: crop it tighter, or write the quote as `title`.

```json
{"look": "photo", "slides": [
  {"picture": "shop.jpg", "title": "We open in 9 days", "text": "and there is no floor", "place": "top"},
  {"picture": "quote.png", "text": "The quote we got", "whole": true}
]}
```

## post

Any of these on a slide: `title` (big and heavy), `text`, `picture`, `ask`. `*stars*` make words heavier.

```json
{"look": "post", "name": "Maya Lin", "handle": "@mayalin", "avatar": "maya.jpg", "slides": [
  {"title": "I raised my prices and lost two clients."},
  {"text": "Both had paid late every month.\n\nI didn't miss them."},
  {"text": "What would you do?", "ask": "Tell me below"}
]}
```
