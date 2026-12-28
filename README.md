# תמונה מלאה

אתר שמציג איך כלי תקשורת מימין, ממרכז, משמאל, מהמגזר החרדי ומהחברה הערבית מסקרים את אותו אירוע.

## Status

Collecting headlines and grouping them into events works. The pages are designed (`src/site/`) and can be seen in a local preview. Automatic summaries, the entry code and hosting are not built yet.

## Run it

Needs Node 22.18 or later.

```sh
npm ci
npm run collect        # reads the outlets into data/articles.json (last 48 hours)
npm run cluster        # groups the articles into data/events.json and prints the main events
npm run check-sources  # shows which outlets can be read, including those that are waiting
npm run preview        # writes data/preview.html from data/preview.json (EventView[] in src/site/model.ts)
npm test && npm run typecheck
```

The first `cluster` run downloads a language model of about 280 MB into `.cache/`.

## How it works

- `src/sources.ts` lists the outlets and the group of each one. The groups are an editorial choice, not a measurement.
- Only the headline, the short text from the feed, the link and the time are kept. Full articles are never read.
- Requests name this project in the User-Agent. Outlets behind a bot check are left out, not worked around.
- `src/topic.ts` leaves out sport, celebrity news and lifestyle.
- `src/cluster.ts` joins articles on one event by the similarity of their text, across Hebrew and Arabic.
- `src/site/render.ts` makes the pages. Every side gets the same space, the colours are not those of parties, and the summary that opens first changes between events.

`data/` is not committed, because the headlines belong to the outlets.
