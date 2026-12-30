# Results, and posting the winner again

`stats` and the rules are the same as in SKILL.md. Nothing goes out without a yes.

## Where did it win?

Wait until the last post is 48 hours old. If the user wants an answer sooner, give it and say it is early.

1. Find the posts with `list_posts`, by `external_id`, or by caption and date. Check with `get_post` that each one is live.
2. Call `get_analytics` with `days: 30`, one `account_id` at a time.
3. For each answer, run:

```
stats score answer.json --post <post id or link> --skip <any other trial reel>
```

The score is the clip's views next to the middle result of that account's other posts, so that a small account can beat a big one: 900 views on an account that normally gets 300 is a 3x, and 4,000 on one that normally gets 8,000 is only half. Without commands, use `views_vs_account_median` from the answer, which is almost the same.

Keep the answer to this, and nothing after it:

> **TikTok won: 18x your usual.**
>
> | | Views | Your usual | |
> |---|---|---|---|
> | TikTok | 5,400 | 300 | 18x |
> | Facebook | 40 | 35 | about the same |
> | Instagram | 120 | 200 | 0.6x |
>
> Want me to post it again on TikTok, with a new caption and cover?

Add one short line only if one of these applies. Give likes, comments and the rest only when asked.

- **Close scores are a tie.**
- **From 0.7x to 1x in the first week is too early to call.** The clip is compared with older posts that had longer to grow. Offer to look again a week after it went out.
- **Well under 1x everywhere:** nothing won. Say so, and offer `analyze-my-posts` instead of posting it again.
- **A trial reel plays by other rules.** Followers didn't see it, but they saw the posts it is compared with. Show its number, explain that, and don't call it the loser.
- **A trial reel that did well:** suggest opening it in Instagram and sharing it with everyone. That is better than a second post.
- **An empty number is unknown.** Never write it as 0. PostOnce has no watch time, and nothing for X, LinkedIn, Threads, Bluesky or Pinterest: give the links so that the user can look.

If an account won, offer to post the clip there again.

## Post the winner again

Same clip, **only where it won**, about a week after the first time.

1. **Video:** `get_post` has the URL. Uploads stay for 90 days.
2. **First caption:** take it from that account's `get_analytics` answer. `get_post` shows the shared text, which may not be what this account got.
3. **New caption:** come in from another side. If the first one opened with the result, open with the mistake or a question. Recommend one and show one other.
4. **New cover:** a different moment.
5. **Time:** now, or when they say.
6. **Be honest about the risk,** once: a repeat can get less reach than the first post, and Instagram may hold back a reel it has already seen. On Instagram, a version with a new opening from `trial-reel-variations` is the safer choice.
7. Show the plan, get the yes, and send it with `external_id: "clip:<short name> run:2"`.

Two days later, compare the two runs. Stop at two: if the second also did well, the idea is what works, so suggest a new video about it.
