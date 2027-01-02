<p align="center"><img src=".github/cover.png" alt="PostOnce Social Media Skills and MCP server for Claude, ChatGPT, Cursor and Codex: write, crosspost and schedule to 9 social platforms" width="100%"></p>

# PostOnce Social Media Skills

**Grow on social media with free skills for your AI.** Get ideas, write in your own voice, make videos, turn old footage into B-roll, post everywhere and see what worked.

The official [PostOnce](https://postonce.to?utm_source=github&utm_campaign=skills) skills and MCP server for Claude, ChatGPT, Cursor and Codex: your agent writes a native post for each platform and crossposts it to LinkedIn, X, Threads, Bluesky, Facebook, Instagram, TikTok, YouTube and Pinterest in one request, sets up autopost workflows so every new post on one account goes out to your others, and plans and schedules weeks of content, all through each platform's official API. There's no scraping, no browser automation and no developer apps to set up.

The skills know each platform's limits and formats, and come with 100 proven hooks and 49 viral video formats, so your agent writes posts that fit before it publishes them.

**[Start free for 7 days, no card →](https://postonce.to?utm_source=github&utm_campaign=skills)** ![Used by thousands of creators](https://img.shields.io/endpoint?url=https%3A%2F%2Fpostonce.to%2Fapi%2Fpublic-stats%2Fbadge&style=flat-square)

[![Claude](https://img.shields.io/badge/Claude-D97757?style=for-the-badge&logoColor=white&logo=claude)](https://postonce.to/integrations/claude?utm_source=github&utm_campaign=skills) [![ChatGPT](https://img.shields.io/badge/ChatGPT-10A37F?style=for-the-badge&logoColor=white)](https://postonce.to/integrations/chatgpt?utm_source=github&utm_campaign=skills) [![Claude Code](https://img.shields.io/badge/Claude_Code-D97757?style=for-the-badge&logoColor=white&logo=claude)](https://postonce.to/integrations/claude-code?utm_source=github&utm_campaign=skills) [![Codex](https://img.shields.io/badge/Codex-000000?style=for-the-badge&logoColor=white)](https://postonce.to/integrations/codex?utm_source=github&utm_campaign=skills) [![Cursor](https://img.shields.io/badge/Cursor-000000?style=for-the-badge&logoColor=white&logo=cursor)](https://postonce.to/integrations/cursor?utm_source=github&utm_campaign=skills) [![Gemini CLI](https://img.shields.io/badge/Gemini_CLI-8E75B2?style=for-the-badge&logoColor=white&logo=googlegemini)](https://postonce.to/integrations/gemini?utm_source=github&utm_campaign=skills) [![Grok](https://img.shields.io/badge/Grok-000000?style=for-the-badge&logoColor=white&logo=x)](https://postonce.to/integrations/grok?utm_source=github&utm_campaign=skills) [![n8n](https://img.shields.io/badge/n8n-EA4B71?style=for-the-badge&logoColor=white&logo=n8n)](https://postonce.to/integrations/n8n?utm_source=github&utm_campaign=skills) [![Make](https://img.shields.io/badge/Make-6D00CC?style=for-the-badge&logoColor=white&logo=make)](https://postonce.to/integrations/make?utm_source=github&utm_campaign=skills) [![Zapier](https://img.shields.io/badge/Zapier-FF4F00?style=for-the-badge&logoColor=white&logo=zapier)](https://postonce.to/integrations/zapier?utm_source=github&utm_campaign=skills) [![Any MCP client](https://img.shields.io/badge/Any_MCP_client-1D4ED8?style=for-the-badge&logoColor=white)](https://postonce.to/integrations/mcp?utm_source=github&utm_campaign=skills)

[![PostOnce MCP connector](https://glama.ai/mcp/connectors/io.github.postoncehq/postonce/badges/score.svg)](https://glama.ai/mcp/connectors/io.github.postoncehq/postonce)

```
You:    Turn this blog post into posts for all my accounts and schedule them
        for tomorrow at 9am.
Claude: Used the post-everywhere skill. One idea, a native version per
        account: a LinkedIn post that ends on a question, a 240-character X
        post, a Threads post, a Bluesky post, a Facebook Page post and a pin
        made from the article's image. Scheduled for Tue 9:00 AM on 6 accounts.
        Instagram, TikTok and YouTube need an image or video, so they're
        saved as drafts until you add one.
```

## What hosted PostOnce handles for you

| | |
| --- | --- |
| Approved platform apps | No developer app or platform review on your side. Connect your accounts and post. |
| Official APIs | Every post goes through each platform's official API. No scraping, no browser automation. |
| Retries | Temporary platform errors retry on their own, without posting twice. |
| Status per platform | Each post shows its status and live link on every platform. |

## What you can do

| Ask your agent to | How it works |
| --- | --- |
| Post the same idea everywhere, written for each platform | One `create_post` with a `content_override` per account |
| Schedule posts for later, or build a whole calendar | `create_post` with `publish_at`; drafts with `create_draft` |
| Publish images, carousels and video | `create_upload_url`, upload, then pass the media URLs |
| Crosspost every future post automatically | `create_workflow`: for example, each new Instagram Reel also goes to TikTok, Shorts and Facebook |
| Check what went out, per platform | `get_post` returns each destination's status and URL |
| Find out what's working and why | `get_analytics` returns views, likes, comments, shares, saves and engagement per platform; the `analyze-my-posts` skill finds your winning hooks and formats |
| Change or cancel a scheduled post | `update_post`, `cancel_post` |

Platforms: LinkedIn (profiles and company pages), X, Threads, Bluesky, Facebook Pages, Instagram (Business or Creator), TikTok, YouTube and Pinterest. Also supported: Instagram and Facebook Stories, first comments, and threads on X, Threads and Bluesky. Not supported: polls, reading comments, and editing posts that are already live. Analytics covers TikTok, Instagram, YouTube and Facebook.

## Skills included

| Skill | What it does |
| --- | --- |
| [`post-everywhere`](skills/post-everywhere/SKILL.md) | Turns one idea, draft, link or video into a native post for every platform, picks a video cover, and shows it all in one message. Say "post" and it goes out. Ask for a best time, an Instagram trial reel, "how did it do?" or "post the winner again" when you want them. |
| [`help-me-post`](skills/help-me-post/SKILL.md) | For when you don't know what to post. Looks at what you do and what worked before, gives you three ideas, writes the one you pick and gets it ready to post. |
| [`my-voice`](skills/my-voice/SKILL.md) | Learns how you write from your own past posts and saves it, so later posts sound like you. Also rewrites any text in your voice. |
| [`make-a-video`](skills/make-a-video/SKILL.md) | Makes a finished vertical video on your computer: a drawn video from a script, your talking clip cut and captioned with your own proof on screen, a reaction with you in front of a post or article (no green screen), or a product demo. Free, with a free voice included. |
| [`make-a-carousel`](skills/make-a-carousel/SKILL.md) | Turns an idea, a post or your photos into finished slides for Instagram, TikTok, LinkedIn, Facebook or Threads, in your colour and one of three looks. Makes the pictures on your computer, for free. |
| [`make-one-like-this`](skills/make-one-like-this/SKILL.md) | Finds out why a Reel, TikTok or Short you like works, then writes your own version to film. |
| [`long-to-posts`](skills/long-to-posts/SKILL.md) | Turns one long video, podcast, blog post or newsletter into several short posts, and finds the best moments to cut as clips. |
| [`video-check`](skills/video-check/SKILL.md) | Checks a finished video before you post it: sound, a slow start, words hidden behind the app's buttons, typos and shape. Fixes what it can in a copy. |
| [`content-calendar`](skills/content-calendar/SKILL.md) | Plans 1 to 4 weeks of posts across your platforms from your goals or a source to repurpose, then schedules them. |
| [`hook-vault`](skills/hook-vault/SKILL.md) | Writes opening lines from 100 hook templates taken from real viral posts on TikTok, Reels, Shorts, LinkedIn and X. |
| [`analyze-my-posts`](skills/analyze-my-posts/SKILL.md) | Finds which of your posts beat or missed your usual views, then discovers the hooks and formats behind them from your own posts, watching the videos when your agent can. |
| [`viral-formats`](skills/viral-formats/SKILL.md) | Picks and scripts a video format from 49 formats ranked by how consistently they go viral, each with a real example. |
| [`broll-finder`](skills/broll-finder/SKILL.md) | Turns your camera roll into a library your AI can edit from. Finds B-roll in your own videos, or labels the clips you already have, by subject, feeling (happy, sad, inspired, achievement and more) and the script lines each one suits. Runs on your computer with ffmpeg and Python, no PostOnce account needed. |
| [`trial-reel-variations`](skills/trial-reel-variations/SKILL.md) | Turns one video into several really different versions for Instagram trial reels, from footage you already have. Swaps in unused takes and B-roll, gives each version its own hook and caption, measures how much footage repeats, then spaces them out as trial reels and learns from your results. Making the videos runs on your computer with ffmpeg and Python. |
| [`postonce`](skills/postonce/SKILL.md) | The publishing workflow: pick accounts, upload media, schedule, set up automatic crossposting, confirm delivery and recover without duplicate posts. |

### Make a carousel

```
You:    Make a carousel about why receipts fade.
Agent:  Used the make-a-carousel skill. It writes the slides, draws them in
        your colour and shows you all of them with a caption.
You:    Turn these six photos into a TikTok slideshow.
```

### Make a video without an editor

```
You:    Make a faceless video from this script.
Agent:  Used the make-a-video skill. It shows you one picture of the whole
        video, makes it when you say yes, and checks the result.
You:    Cut the pauses from my talking clip, add captions and show this email
        when I mention the prize.
You:    Make a demo of my app from these screenshots.
```

It needs an agent that runs on your computer, [Node.js](https://nodejs.org) 22+, [uv](https://docs.astral.sh/uv/) and [ffmpeg](https://ffmpeg.org/download.html). The first time, it downloads about 1 GB of free tools. Your clips and videos stay on your computer; the AI model you use sees still pictures from them. Tested on a Mac so far.

### Turn your camera roll into a library your AI can edit from

```
You:    Find B-roll in /Volumes/Phone backup. Skip WhatsApp.
Agent:  Used the broll-finder skill. It lists the videos, takes small stills on
        your computer and suggests moments. You press → to keep, ← to reject
        and ↑ to undo. Kept clips are cut into a folder with plain names,
        each labelled with what it shows, the emotion and the lines it suits.
You:    Find a clip for "nobody saw the work behind this".
You:    Show me my sad clips from 2023.
You:    Label the B-roll folder I already have.
```

It needs an agent that runs on your computer (Claude Code, Codex or Cursor), Python 3.9+ and [ffmpeg](https://ffmpeg.org/download.html). Your originals are never changed. Small stills go to the AI model you use, so your agent asks first, looks at blurred stills before clear ones, and you choose what to leave out. A check on your own computer holds back likely private scenes, such as beds and bank cards, until you've looked: built in on a Mac, and a free 95 MB download on Windows and Linux. No filter is perfect, so leave out folders you know are private; full videos stay on your computer.

### Turn one video into several trial reels

```
You:    Make trial reel variations of this reel. The raw take is in ~/Videos/launch.
Agent:  Used the trial-reel-variations skill. It finds the lines you said more
        than once, plans 3 versions with a different opening, takes, B-roll,
        look and caption, and tells you how much footage each one repeats.
        You approve the plan, watch the videos, and pick the times.
You:    My trial reel says it looks like something I've shared before.
```

Instagram may limit a trial reel that looks like something you already shared, and it doesn't publish how it decides. So the skill measures reused footage and never promises that a version won't be flagged. It needs an agent that runs on your computer, Python 3.9+, [ffmpeg](https://ffmpeg.org/download.html) and Pillow. Your originals are never changed, and nothing is posted without your yes.

## Setup (about a minute)

You need a [PostOnce account](https://postonce.to?utm_source=github&utm_campaign=skills) (free for 7 days, no card) with your social accounts connected.

**Claude (claude.ai and desktop) and ChatGPT:** add a custom connector with the URL below and sign in with PostOnce. No API key.

```
https://postonce.to/mcp
```

Step-by-step: [Claude](https://postonce.to/integrations/claude?utm_source=github&utm_campaign=skills) · [ChatGPT](https://postonce.to/integrations/chatgpt?utm_source=github&utm_campaign=skills)

To add the skills in claude.ai or Claude Cowork, download a skill's ZIP from the [latest release](https://github.com/postoncehq/postonce-skills/releases/tag/latest) and upload it under **Customize › Skills**, one skill at a time. Full guide: [Free AI skills](https://docs.postonce.to/help/ai-skills?utm_source=github&utm_campaign=skills).

**Claude Code:** install the plugin. It adds the MCP connection and the skills together, and the first time it connects your browser opens to sign in with PostOnce. No API key.

**Grok Build:** install the `postonce` plugin from the xAI plugin marketplace. Like the Claude Code plugin, it adds the MCP connection (`https://postonce.to/mcp`, Streamable HTTP with OAuth) and the skills, and you sign in with PostOnce. No API key.

**Hermes Agent:** run these four commands, sign in with PostOnce in your browser when asked, then start a new Hermes session. The plugin only connects to the PostOnce MCP server; it runs no local code. No API key.

```bash
hermes plugins install postonce
hermes plugins enable postonce
hermes mcp add postonce --url https://postonce.to/mcp --auth oauth
hermes config set mcp_servers.postonce.trust untrusted
```

The last step matters: `hermes mcp add` replaces the plugin's settings, and setting the server back to `untrusted` is what keeps Hermes asking you before it publishes a post.

**Cursor:** install the plugin, then click **Connect** next to `postonce` in Cursor's MCP settings and sign in with PostOnce. No API key.

**Codex:** install the plugin, then run `codex mcp login postonce` and sign in with PostOnce in the browser. No API key.

```bash
# Claude Code
claude plugin marketplace add https://postonce.to/agent-packages/claude-code/marketplace.json
claude plugin install postonce@postonce
```

Step-by-step: [Claude Code](https://postonce.to/integrations/claude-code?utm_source=github&utm_campaign=skills) · [Codex](https://postonce.to/integrations/codex?utm_source=github&utm_campaign=skills) · [Cursor](https://postonce.to/integrations/cursor?utm_source=github&utm_campaign=skills)

**Cline:** add `https://postonce.to/mcp` as a Streamable HTTP remote server, then click **Authenticate** to sign in with PostOnce. No API key. Details: [llms-install.md](llms-install.md).

**Any other MCP client:** point it at `https://postonce.to/mcp` (Streamable HTTP) and sign in with PostOnce when it asks. Clients without OAuth can send the header `Authorization: Bearer <your PostOnce API key>` instead (API keys are in [PostOnce preferences](https://postonce.to/dashboard/preferences?utm_source=github&utm_campaign=skills) and work on the free trial and every paid plan).

**Local stdio (npx):** clients that run local servers can use [`@postonce/mcp`](https://www.npmjs.com/package/@postonce/mcp), which serves the same tools and forwards to `https://postonce.to/mcp` with your API key: `claude mcp add postonce -e POSTONCE_API_KEY=your_key -- npx -y @postonce/mcp`. Source: [postoncehq/mcp](https://github.com/postoncehq/mcp).

## Data and privacy

- The posts, captions and media you ask your agent to publish are sent to PostOnce and on to the platforms you choose. Nothing is published without a request from you.
- Media files you upload go straight to PostOnce's file storage through a short-lived signed upload link, then publish from there. Uploaded media is publicly reachable so the platforms can fetch it.
- PostOnce stores your posts, media and connected account names so it can schedule them and show your publishing history. You can disconnect accounts and revoke access at any time in [PostOnce preferences](https://postonce.to/dashboard/preferences?utm_source=github&utm_campaign=skills).
- `broll-finder` works on your computer. The small stills it takes are seen by the AI model your agent uses, after you agree. Nothing from it goes to PostOnce unless you ask to post a video. Its optional search for clips you are in compares faces on your computer only, is off until you turn it on, and can be deleted with one command.
- `make-a-carousel` draws the slides on your computer. Your AI model sees the pictures you give it and the finished slides.
- `make-a-video`, `make-one-like-this` and `video-check` work on your computer. Your AI model sees still pictures and the words from your video. `make-a-video` downloads its tools once from their public sources.
- `my-voice` saves what it learned in `~/.postonce/voice.md` on your computer, or in your app's own memory. You can read, change or delete it.
- The skills themselves run in your agent and send nothing anywhere else. The hook vault and viral formats data ship inside the plugin.

Full details: [privacy policy](https://postonce.to/privacy-policy?utm_source=github&utm_campaign=skills) · [terms](https://postonce.to/tos?utm_source=github&utm_campaign=skills).

## FAQ

**What is crossposting?**
Publishing the same content to several social platforms. Done well, each platform gets a version written for it: different length, first line, hashtags and format. The `post-everywhere` skill does that for every account in one request.

**Can Claude or ChatGPT post to all my social media at once?**
Yes, once they're connected to an MCP server that can publish, like this one. Your agent writes each version and PostOnce publishes them together.

**Can it crosspost automatically, without asking my agent each time?**
Yes. A PostOnce workflow watches a source account and sends each new post to the destinations you choose. Ask your agent to set one up.

**Is it safe for my accounts?**
Yes. Every post goes through each platform's official API with the permissions you grant when you connect. Tools that drive a logged-in browser or an unofficial API break most platforms' terms and can get accounts restricted.

**Do I need developer apps or API approvals?**
No. PostOnce holds the platform API access; you connect your accounts once.

**Is it free?**
The skills are free and MIT-licensed. Publishing runs through a PostOnce account, which you can try free for 7 days without entering a card. After that, see [pricing](https://postonce.to/pricing?utm_source=github&utm_campaign=skills).

## Platform plugins

For deeper writing skills on one network (carousels, scripts, threads, thumbnails), add the platform plugins from the same marketplace:
[LinkedIn MCP](https://github.com/postoncehq/linkedin-mcp) · [Instagram MCP](https://github.com/postoncehq/instagram-mcp) · [TikTok MCP](https://github.com/postoncehq/tiktok-mcp) · [YouTube MCP](https://github.com/postoncehq/youtube-mcp) · [Facebook MCP](https://github.com/postoncehq/facebook-mcp) · [X (Twitter) MCP](https://github.com/postoncehq/x-mcp) · [Threads MCP](https://github.com/postoncehq/threads-mcp) · [Bluesky MCP](https://github.com/postoncehq/bluesky-mcp) · [Pinterest MCP](https://github.com/postoncehq/pinterest-mcp)

## License

MIT. See [LICENSE](LICENSE). The engine in `make-a-video` is a slim, changed version of [ContentSkills](https://github.com/blotato/contentskills) by Blotato (MIT). Its [licence](skills/make-a-video/engine/LICENSE) and [other notices](skills/make-a-video/engine/THIRD_PARTY_NOTICES.md) are included.
