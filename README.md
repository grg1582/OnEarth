# תמונה מלאה

אתר שמציג איך כלי תקשורת מימין, ממרכז, משמאל, מהמגזר החרדי ומהחברה הערבית מסקרים את אותו אירוע.

## Status

Step 1 of 4: collecting headlines and grouping them into events. There is no website yet.

## Run it

Needs Node 22.18 or later.

```sh
npm ci
npm run collect        # reads the outlets into data/articles.json (last 48 hours)
npm run cluster        # groups the articles into data/events.json and prints the main events
npm run check-sources  # shows which outlets can be read, including those that are waiting
npm test && npm run typecheck
```

The first `cluster` run downloads a language model of about 280 MB into `.cache/`.

## How it works

- `src/sources.ts` lists the outlets and the group of each one. The groups are an editorial choice, not a measurement.
- Only the headline, the short text from the feed, the link and the time are kept. Full articles are never read.
- Requests name this project in the User-Agent. Outlets behind a bot check are left out, not worked around.
- `src/topic.ts` leaves out sport, celebrity news and lifestyle.
- `src/cluster.ts` joins articles on one event by the similarity of their text, across Hebrew and Arabic.

`data/` is not committed, because the headlines belong to the outlets.
