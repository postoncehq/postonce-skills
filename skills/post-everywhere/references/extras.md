# Extras, only when the user asks

`stats` and the rules are the same as in SKILL.md. Show the result inside the one message, in a few words, not as a report.

## Best time

If you can't run commands, say you can't check it here, and suggest 6 pm in their time zone.

Call `get_analytics` with `days: 90` and one `account_id` at a time, then:

```
stats times answer.json --tz America/Toronto
```

Give it the saved answer, or a small CSV per account, named after it, with every post: `published_at,views`. Add `--skip <post id or link>` for each trial reel you know of, because followers never saw those.

- **It names a time:** the pattern is stronger than luck usually makes. Use the time it prints, and say why: "8 am: your 9 posts from 7 to 10 am got 1.6x your usual". It is a good bet, not proof.
- **NO CLEAR BEST TIME or NOT ENOUGH DATA:** this is normal, most of all under 40 posts. Say so in one line and suggest 6 pm.
- **X, LinkedIn, Threads, Bluesky, Pinterest:** PostOnce has no numbers for them. Suggest 6 pm.

Keep every account within about a day, so that the results can be compared.

## Trial reel

Instagram can show a reel to people who don't follow the user before anyone else, and keep it off the profile grid. Say in one line that **followers won't see it at first**.

```
"platform_options": {"publish_as_trial_reel": true, "trial_graduation": "MANUAL"}
```

With `MANUAL`, nothing reaches followers until the user opens the reel in Instagram and shares it.

It takes exactly one video. Instagram decides who can use it: usually public professional accounts with 200 followers or more. If it refuses, show the error and offer a normal reel. For several versions of one video, use `trial-reel-variations`.

Add ` trial` to its `external_id`: `clip:desk-setup run:1 trial`. PostOnce doesn't record it anywhere else.
