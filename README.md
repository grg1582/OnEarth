# תמונה מלאה

אתר שמציג איך כלי תקשורת מימין, ממרכז, משמאל, מהמגזר החרדי ומהחברה הערבית מסקרים את אותו אירוע.

## Status

Collecting headlines and grouping them into events works. Claude writes the summaries in a scheduled task, and a check compares them with the articles. The pages are designed (`src/site/`) and can be seen in a local preview. The entry code and hosting are not built yet.

## Run it

Needs Node 22.18 or later.

```sh
npm ci
npm run collect        # reads the outlets into data/articles.json (last 48 hours)
npm run cluster        # groups the articles into data/events.json and prints the main events
npm run check-sources  # shows which outlets can be read, including those that are waiting
npm run brief          # writes data/brief.md, what the editor reads before writing
npm run save-edits     # adds data/draft.json, what the editor wrote, to data/edits.json and checks it
npm run picture        # finds a free picture on Wikimedia Commons and adds it with its credit
npm run build-view     # joins the events and the summaries into data/site.json
npm run preview        # writes data/preview.html from data/site.json
npm test && npm run typecheck
```

`preview` needs `CONTACT_EMAIL`, the address shown on the About page. Put it in `.env`, which is not committed.

The first `cluster` run downloads a language model of about 280 MB into `.cache/`.

## How it works

- `src/sources.ts` lists the outlets and the group of each one. The groups are an editorial choice, not a measurement.
- Only the headline, the short text from the feed, the link and the time are kept. The site shows only the headline, the outlet's name and the link, never the short text. Full articles are not read, except by hand on sites whose terms allow it.
- Requests name this project in the User-Agent. A bot check is never worked around: those outlets are in `LINK_ONLY`. Their headlines and links come from a search engine, and they are left out of the summaries.
- The coverage split has two more columns, center-right and center-left. A source's `slot` puts it there. Everywhere else they count as right and left.
- `BY_POPULARITY` in the same file is a fixed order, from the most to the least visited site. Each side's articles follow it, and an outlet repeats only after the others had a turn. The full list takes the sides in turn, starting with the side whose summary is open.
- `src/topic.ts` leaves out sport, celebrity news and lifestyle.
- `src/cluster.ts` joins articles on one event by the similarity of their text, across Hebrew and Arabic.
- Events are ranked by the coverage of the last 24 hours: first the number of outlets, then of sides, then of articles.
- `docs/update.md` is what the scheduled task does on each run.
- `src/edit.ts` holds what the editor writes about an event and the checks on it. Every point of a summary names the articles it comes from. A point with a number that they do not have, a quotation, copied wording or an outlet's name removes that side's summary.
- `src/summary-check.ts` finds quotations and copied wording in a summary. Summaries are always in our own words.
- `src/site/render.ts` makes the pages. Every side gets the same space, and the summary that opens first changes between events.

`data/` is not committed, because the headlines belong to the outlets.
