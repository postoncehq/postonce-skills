# Extras, only when the user asks

The rules are the same as in SKILL.md. Show the result inside the one message, in a few words, not as a report.

## Best time

Don't work out a best time from a few posts: under about 40 posts per account, the pattern is mostly luck. Say in one line that you can't check it here, and suggest 6 pm in their time zone.

Keep every account within about a day, so that the results can be compared.

## Trial reel

Instagram can show a reel to people who don't follow the user before anyone else, and keep it off the profile grid. Say in one line that **followers won't see it at first**.

```
"platform_options": {"publish_as_trial_reel": true, "trial_graduation": "MANUAL"}
```

With `MANUAL`, nothing reaches followers until the user opens the reel in Instagram and shares it.

It takes exactly one video. Instagram decides who can use it: usually public professional accounts with 200 followers or more. If it refuses, show the error and offer a normal reel.

Add ` trial` to its `external_id`: `clip:desk-setup run:1 trial`. PostOnce doesn't record it anywhere else.
