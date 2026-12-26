# Choosing moments

## Worth offering

The best clips show **someone doing something in a real place, filmed by a camera set apart from them**, as if somebody were watching. Look for at least one of these:

- **Something happens.** Someone makes, carries, opens, wins, drops or reacts to something.
- **Real emotion shows** on a face or in a body: laughing, relief, nerves, exhaustion, pride.
- **A real place** says where or when: a street, a workshop, an airport, a kitchen at night.

Every part of life counts, not only work: events, travel, family, friends, parties, fireworks, sport, the gym, wins and failures. A shaky clip of a real event beats a pretty shot where nothing happens.

Quiet moments count too when the feeling is clear: sitting alone, staring out of a window, walking home in the rain. They are rare in most archives and hard to replace, so don't pass over them for lack of action.

## Leave out

- Selfie-style talking to the camera, including outtakes, even with strong emotion. An event where someone presents or teaches is fine.
- Props, symbols and acted scenes standing in for a feeling.
- Flat shots: nothing moves, nobody reacts, the place says nothing.
- Saved memes and videos made by other people.
- Anything private, and people in distress. When unsure whether someone would mind, leave it out.

## Search wide, let the person choose

People keep clips you would not expect and reject ones you were sure of. A score from you does not predict their taste, so don't rate clips or hide the weaker ones. Say no only to the clear misses.

Never drop a whole subject, such as "training" or "family", because most of it looks alike. The best moment is often inside it.

Go through long videos in short windows of about 5 seconds. One great moment can sit inside ten flat minutes. If a stretch looks promising, run `strip` on it.

## Videos first

Fill each round with videos. Offer a photo only as proof (a letter, an award, a first sale) or when no video shows that moment.

**Proof clips** are a separate kind: dashboards, revenue, documents, screens. Mark them `"proof": true`. They are used only for a line about what they show, never as filler. They don't need movement, but they must be readable. Point out anything private on them, such as names or emails.

## Set the exact seconds

- `from` is the first moment something is already moving: a person acting, or the camera swinging to them. No still lead-in. The cut adds spare seconds by itself, so don't add your own.
- Find it by eye, frame by frame, with `strip --fps 15`. Don't trust a movement number: a shaking hand scores high with nothing happening, and people far away score low while they run.
- `to` is where the action ends. Most clips are 2 to 6 seconds; the tool accepts 0.8 to 30.
- One video can give several moments. Give each its own entry.

## Contests and results

Stills rarely show who won. Look at the seconds after the end, where the reaction is: a raised arm, a hug, a head going down. Write only what you can see, such as "a match ends and one player raises an arm". If it matters who won or who is who, ask the user.

## Write labels people can search

| Field | How to fill it |
|---|---|
| `what` | One plain sentence on what is visible, up to about 10 words. It becomes the file name, so leave out private names. |
| `bucket` | The one main subject; it becomes the folder. |
| `buckets` | Optional. Other subjects it also fits. |
| `emotion` | What shows on the person, in a few words: "laughing", "head down, tense". |
| `feelings` | 1 to 3 from the fixed list, strongest first. See below. |
| `energy` | `low`, `medium` or `high`: how much is going on. |
| `beat` | Where in a story it fits: `before`, `struggle`, `turning point`, `win` or `after`. Leave it out when it could be any. |
| `shot` | `close`, `medium`, `wide`, `pov` or `screen`. Helps an editor vary the shots. |
| `good_for` | 2 to 4 kinds of script lines it suits, in the words a person would say: "nobody saw the work", not "perseverance". |
| `not_for` | Optional. Lines it seems to suit but doesn't, such as smiling in a clip about fear. |
| `text` | `true` when words are burned into the picture. Say in `what` what the clip shows, not what the words say. |
| `people` | Optional. "none", "one person", "a group", or "me" when the user is in it, going by how they described themselves. Names only if the user gives them. |

**Suggest the buckets from this person's own footage and topics.** After the first few sheets, propose 6 to 12 that fit their life, such as "Orders and stock" for a shop owner or "Matches" for an athlete, and agree on them before labelling the rest. Then keep to that list.

Judge emotion from several stills around the moment, never one, and write down what is visible. Never guess who somebody is.

## Choosing the feelings

Run `broll feelings` for the list and what each one looks like. People search with these words, so choose them with care.

- **Ask what a viewer would feel with the sound off.** If you need the backstory to feel it, that feeling isn't in the clip.
- **Read the body, the place and the light together.** Standing alone in the rain at night is `sad` or `lonely` with no tears. The same person laughing in the rain is `free`.
- **Mixed is normal.** Crying at a finish line is `achievement` first, not `sad`.
- **Keep the close ones apart:**
  - `achievement` shows the result: the medal, the finished thing, the hug after. `determined` shows the work before it.
  - `inspired` makes the viewer want to go and do something: a big step, going on alone, a long climb. A pretty view on its own is `calm`.
  - `sad` is hurt or loss, `tired` is no energy left, `stuck` is the same day again, `lonely` is nobody there.
  - `excited` is about to happen or happening now. `happy` is simply enjoying it.
- **Use `neutral` honestly.** A useful shot of hands typing has no feeling. A false `inspired` spoils every later search.

## Feeling and pace

When you suggest clips for a script, let the feeling set the pace. Happy or busy lines take several short, high-energy shots. Heavy lines take one low-energy shot that is held, and there a nearly still picture can be right, the one exception to opening on movement.
