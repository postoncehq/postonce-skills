# PostOnce for Claude

Get ideas, write in your own voice, post everywhere and see what worked. This plugin gives Claude nine social media skills and connects it to [PostOnce](https://postonce.to?utm_source=github&utm_campaign=claude-directory), which publishes to LinkedIn, X, Threads, Bluesky, Facebook, Instagram, TikTok, YouTube and Pinterest through each platform's official API.

This plugin is made by PostOnce, not by the social platforms. It contains only text: no scripts and no programs.

```
You:    Turn this blog post into posts for all my accounts and schedule them
        for tomorrow at 9am.
Claude: Wrote a native version for each account and showed you all of them.
        After your yes, they are scheduled for 9:00 AM on 6 accounts.
        Instagram, TikTok and YouTube need an image or a video first.
```

## Skills included

| Skill | What it does |
| --- | --- |
| [`post-everywhere`](skills/post-everywhere/SKILL.md) | Turns one idea, draft, link or video into a native post for every platform and shows it all in one message. Say "post" and it goes out. |
| [`help-me-post`](skills/help-me-post/SKILL.md) | For when you don't know what to post. Gives you three ideas, writes the one you pick and gets it ready to post. |
| [`my-voice`](skills/my-voice/SKILL.md) | Learns how you write from your own past posts, so later posts sound like you. |
| [`long-to-posts`](skills/long-to-posts/SKILL.md) | Turns one long video, podcast, blog post or newsletter into several short posts. |
| [`content-calendar`](skills/content-calendar/SKILL.md) | Plans 1 to 4 weeks of posts across your platforms, then schedules them. |
| [`hook-vault`](skills/hook-vault/SKILL.md) | Writes opening lines from 100 hook templates taken from real viral posts. |
| [`viral-formats`](skills/viral-formats/SKILL.md) | Picks and scripts a video format from 49 formats, each with a real example. |
| [`analyze-my-posts`](skills/analyze-my-posts/SKILL.md) | Finds which of your posts beat or missed your usual views, and the hooks and formats behind them. |
| [`postonce`](skills/postonce/SKILL.md) | The publishing workflow: pick accounts, upload media, schedule, set up automatic crossposting and check delivery. |

## What the server's tools can do

The PostOnce MCP server this plugin connects to (`https://postonce.to/mcp`) has tools that publish, change and delete things in your name. Claude uses them only when you ask:

- **Publish and schedule:** `create_post` publishes a post now, or at a time you set, on the social accounts you choose. It can also publish a first comment, or the next parts of a thread, under that post. `publish_post` publishes an already scheduled post right away.
- **Change or cancel:** `update_post` changes a scheduled post before it goes out. `cancel_post` cancels a scheduled post, and any follow-up comments that haven't gone out yet.
- **Save drafts and upload media:** `create_draft` saves a draft without publishing it, and `update_draft` edits, archives or restores it. `create_upload_url` creates a link for uploading a photo or video; uploaded files get a public URL so the platforms can fetch them.
- **Automate:** `create_workflow` sets up automatic crossposting, so new posts on one account are published to the others without asking each time. `update_workflow` changes, pauses or restarts it. `delete_workflow` deletes it, along with any posts it had queued.
- **Change access:** `connect_account` gives you a link to connect a social account, which you approve in your own browser. `delete_account` disconnects a social account from PostOnce and clears its saved sign-in. Posts already published stay on the platform.

The other tools only read: accounts, brands, posts, drafts, media, workflows and analytics. The server can't send direct messages, make payments, or edit or delete posts that are already live on a platform.

## Setup

1. Install the plugin. It already contains the connection to PostOnce.
2. The first time Claude uses it, your browser opens. Sign in with PostOnce, or start a free trial (7 days, no card).
3. Connect your social accounts. Claude can give you the link.

Help: [postonce.to/integrations/claude-code](https://postonce.to/integrations/claude-code?utm_source=github&utm_campaign=claude-directory) · [contact](https://postonce.to/contact)

## Data and privacy

- The posts, captions and media you ask Claude to publish are sent to PostOnce and on to the platforms you choose. Nothing is published unless you ask for it, or you set up a workflow that crossposts automatically.
- Media files you upload go straight to PostOnce's file storage, then publish from there. Uploaded media is publicly reachable so the platforms can fetch it.
- PostOnce stores your posts, media and connected account names so it can schedule them and show your publishing history. You can disconnect accounts and revoke access at any time in [PostOnce preferences](https://postonce.to/dashboard/preferences).
- `my-voice` saves what it learned in `~/.postonce/voice.md` on your computer, or in your app's own memory. You can read, change or delete it.

Full details: [privacy policy](https://postonce.to/privacy-policy) · [terms](https://postonce.to/tos).

## License

MIT. See [LICENSE](LICENSE).
