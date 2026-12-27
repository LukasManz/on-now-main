# On Now

A live guide to sports on TV and streaming in the US.

**Live site:** https://on-now-sports.vercel.app/

## Features

- Live, upcoming (next 6 hours) and final scores across 27 leagues
- TV channels and streaming services for each game
- Filters for men's and women's sports, where to watch, sport, and search
- Close game highlighting, favorite teams, adjustable card sizes
- Game stats in a tabbed popup
- Light and dark themes
- Installable as an app on phones and computers (Progressive Web App)

## How it works

```
Browser  ->  /api/scoreboard (serverless, cached 30s)  ->  ESPN public feed
         ->  /api/game      (serverless, cached 20s)  ->  ESPN public feed
```

- The browser makes one request for scores instead of dozens.
- Shared caching means many visitors don't multiply requests to ESPN.
- One failed league doesn't break the page.
- The game endpoint accepts only known leagues and numeric ids.

Built with plain HTML, CSS and JavaScript, Vercel Functions, and no dependencies.

## Run it

Needs Node 20 or newer.

```
npm run dev     # http://localhost:3000
npm test
```

## Notes

Data comes from ESPN's unofficial public feed, which can change without notice.
This project is not affiliated with ESPN. Built with help from Claude.
