# תמונה מלאה

אתר שמציג איך כלי תקשורת מימין, ממרכז, משמאל, מהמגזר החרדי ומהחברה הערבית מסקרים את אותו אירוע.

## Status

Collecting headlines and grouping them into events works. Claude writes the summaries in a scheduled task, and a check compares them with the articles. The site runs on a Cloudflare Worker behind an entry code. Until the public launch, only invited readers have the code.

## Run it

Needs Node 22.18 or later.

```sh
npm ci
npm run collect        # reads the outlets into data/articles.json (last 48 hours)
npm run cluster        # groups the articles into data/events.json and prints the main events
npm run check-sources  # shows which outlets can be read, including those that are waiting
npm run check-closeness  # measures how close the texts on the live site are to the outlets' texts
npm run brief          # writes data/brief.md, what the editor reads before writing
npm run save-edits     # adds data/draft.json, what the editor wrote, to data/edits.json and checks it
npm run picture        # finds a free picture on Wikimedia Commons and adds it with its credit
npm run build-view     # joins the events and the summaries into data/site.json
npm run preview        # writes data/preview.html, the whole site as one page
npm run publish-site   # builds the pages and stores them in Cloudflare (`-- --local` for the local copy)
npm run dev            # runs the site on this computer, after `publish-site -- --local`
npm run deploy         # sends the Worker to Cloudflare, needed only when `src/worker/` changes
npm run inbox          # prints the reports of mistakes that were not checked yet
npm test && npm run typecheck
```

`preview` and `publish-site` need `CONTACT_EMAIL`, the address shown on the About page. Put it in `.env`, which is not committed. The commands that use Cloudflare also read `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` from there.

The entry code is the Worker's secret `ENTRY_CODE` (`npx wrangler secret put ENTRY_CODE`). For `npm run dev`, put it in `.dev.vars`, which is not committed. Changing the code asks every reader to enter again. `STATS_CODE` works the same way. `GUEST_CODE` is optional: a second entry code for outlets that want to see the site, which can be removed (`npx wrangler secret delete GUEST_CODE`) without asking the readers to enter again.

The first `cluster` run downloads a language model of about 280 MB into `.cache/`.

## How it works

- `src/sources.ts` lists the outlets and the group of each one. The groups are an editorial choice, not a measurement.
- Only the headline, the short text from the feed, the link and the time are kept. The site shows only the headline, the outlet's name and the link, never the short text. Full articles are not read, except by hand on sites whose terms allow it.
- Requests name this project in the User-Agent. A bot check is never worked around: those outlets are in `LINK_ONLY`. Their headlines and links come from a search engine, and only the headline can be used in a summary. A side that has nothing else gets a short summary from its headlines.
- The coverage split has two more columns, center-right and center-left. A source's `slot` puts it there. Everywhere else they count as right and left.
- The percentages of an event are the part of each side's outlets that reported on it, times the side's weight (`SHARE_WEIGHT` in `src/site/render.ts`): 20 for the Arab side, 15 for the Haredi side, and a third of the other 65 for each of the right, the center and the left. They are then brought to 100. A side does not get more because it has more outlets on the site. Each outlet counts once, however many articles it published. Outlets with `uncounted` in `src/sources.ts` are left out of the percentages: those that do not follow the news around the clock, and the three business papers. Their articles are shown like the others. The outlets with links only count like the others.
- `BY_POPULARITY` in the same file is a fixed order, from the most to the least visited site. Each side's articles follow it, and an outlet repeats only after the others had a turn. The full list takes the sides in turn, starting with the side whose summary is open.
- `src/topic.ts` leaves out sport, celebrity news and lifestyle.
- `src/cluster.ts` joins articles on one event by the similarity of their text, across Hebrew and Arabic.
- Events are ranked by their place on the home pages of the popular outlets in `src/front-pages.ts`: the main story of one home page counts as 1, the second as 1/2, the third as 1/3, and so on. The average within each side gives the event up to 2, so that a side does not weigh more because it has more outlets. The part of the outlets of a side that reported on it gives up to 1 more from each side. On the right these averages give more weight to the outlets that are read more (`OUTLET_WEIGHT` in `src/cluster.ts`), and the side as a whole still weighs the same. The Haredi side gives half as much as the others, because its public is smaller. All of these halve with every four hours that pass since that outlet's last report. The sum halves with every eight hours since a third outlet reported on the event, so a story from the morning does not lead all day because of its follow-ups. On top of this the home pages of the leading outlets (`LEADERS` in `src/cluster.ts`: Walla, ynet with N12, Haaretz, Kol Rega and Panet) count once more, by the same places and up to 2 from each side. That part does not halve, so a story that leads there now stands high here even when it began yesterday. Channel 14 refuses to be read, so Walla stands in for it. A side that did not cover an event does not lower it. An event needs four outlets. The first event of the home page also needs articles from the right, the center and the left (`withLead` in `src/edit.ts`).
- When a side has only one article, `toView` shows the outlet's own feed text instead, word for word, with the outlet's name and a link (`src/excerpt.ts`, only for the outlets in `APPROVED` there, which approved it in writing). The HTML marks it with `data-quote`.
- `/timeline` shows the same events by time. An event stands at the time its third outlet reported on it, on the last day that had three.
- `docs/update.md` is what the scheduled task does on each run.
- `src/edit.ts` holds what the editor writes about an event and the checks on it. Every point of a summary names the articles it comes from. A point with a number that they do not have, a quotation, copied wording or an outlet's name removes that side's summary.
- The same file checks the comparison of the sides, which has a tab of its own. Its overview names the articles that it rests on, from every side. The rest is written from the summaries, so each number must be in the summary of every side it is given to. `src/site/render.ts` adds how much each side published. When a summary changes or fails its check, the comparison is not shown until it is written again.
- `src/check-closeness.ts` reads the live pages four times a day, in a scheduled task, and compares every title, summary and comparison with the headlines and feed texts of the event's articles. It also finds sentences whose words were only changed a little, and a whole summary that has much of one text. The limits are in `src/closeness.ts`. They are our own choice, not a rule of law. `save-edits` uses the same limits, so such a sentence is written again before it is published.
- A side's summary that rests on one article is one sentence (`tooLong` in `src/edit.ts`).
- `src/summary-check.ts` finds quotations and copied wording in a summary. Summaries are always in our own words.
- `src/site/render.ts` makes the pages. Every side gets the same space, and every event opens with the center's summary.

- `src/site/pictures.ts` cuts each picture around the middle of its subject, which the editor marks with `npm run picture -- focus`. The lists get a small cut, and the first event gets a wide and a tall one. `data/edits.json` keeps the whole picture, up to 1,920 pixels wide.
- `src/site/build.ts` turns the events into files. `src/site/publish.ts` stores them in Workers KV, and `src/worker/` serves them. An event's page stays for 30 days after the event leaves the home page, and `/archive` lists it. The list is the KV entry `archive`, which each publish reads and stores again.
- `src/check-update.ts` runs every ten minutes on GitHub (`.github/workflows/watch.yml`) and starts an update when one of the first five events is one that the editor has not seen. Two updates are at least 45 minutes apart, and none has a fixed hour. An event whose update did not change the site can start another one. The check needs the repository secret `FIRE_TOKEN`, from the API trigger of the scheduled task. Without it the check only prints its answer. `/f/known.json` on the site tells it what the editor has seen, as hashes of addresses.
- `/stats` shows the counts, behind its own code (the secret `STATS_CODE`). `src/worker/counter.ts` keeps them in a Durable Object: readers in each day and month, and how often each event was opened. It also keeps, as separate sums for each day, which pages were opened, at which hours, and how many readers came from a phone or a computer, had the readers' or the outlets' entry code, and were new or returning, or came several days in a row. A click on a link to an article adds one to the sum of its outlet for that day (`src/site/out.js`), and neither the article nor the event is sent. The browser keeps the days on which it opened the site, and only their number is used, so nothing identifies a reader. A reader is regular after 8 days in one month. A browser with the code of `/stats` is not counted. Neither are programs such as curl, a headless browser, or any request with the header `X-Check`, which a check of the live site has to send. The page also shows the last 50 reports of mistakes, from Workers KV, and what the check of each one found (`checked:` and the report's key).
- `/copyright` is a form for owners of rights, open without the entry code. The Worker keeps each message in Workers KV under `claim:`, up to 20 a day, and `/stats` shows them with the writer's name and address.
- Workers KV allows 1,000 writes a day on the free plan. An update takes about 42, and reports stop at 100 a day. The counts do not use it.

`data/` is not committed, because the headlines belong to the outlets.
