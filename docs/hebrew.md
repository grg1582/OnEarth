# The Hebrew of the site

`npm run proofread` prints every text on the home page's events that was not proofread yet: titles, summaries, comparisons, picture descriptions and translated headlines. Read each one by this list, as an Israeli copy editor of a news desk would, after the facts are settled. Read it alone, without the articles: a text that needs a second reading is rewritten.

Correct with `npm run proofread -- fix <file>`, a JSON file of `{ "<slug>": { "<old text>": "<new text>" } }`. Then run `npm run build-view`, because a smoother sentence can come too close to an article. A correction changes the language and never the facts: every number, name, date, "not" and "according to" stays. Repeat until nothing needs correcting, and run `npm run proofread -- done`. It marks nothing while a pattern still finds a mistake. Never run `done` on texts that were not read.

## Titles

- Two short clauses are joined by a comma alone, by a colon or by a semicolon, and not by `ו`: `גבר נהרג בירי, המשטרה חוקרת` and not `גבר נהרג בירי, והמשטרה חוקרת`.
- The register of a news desk: `טרם`, `צפוי`, `בהם`, `על רקע`, `נורה למוות`. No spoken phrase, and no office phrase either.

## Every text

- **Agreement:** gender and number of the verb, the adjective and the pronoun with their noun, also when they stand far apart: `הספקות גוברים`, `שתי תקיפות`, `שלושה הרוגים`. A country and a party are feminine: `איראן מזהירה`.
- **Tense:** it fits the time of the update. One sentence does not jump between past and present without a reason.
- **What a word refers to:** `הוא`, `שם`, `אותה`, `את אלה שלה` and `בגללן` point at one thing only. Otherwise repeat the noun: `ארה"ב תהרוס את מתקני האנרגיה שלה`.
- **`עלול` and `עשוי`:** harm is `עלול`, something neutral or good is `עשוי` or `יכול`: `כטב"מים עלולים לפגוע`.
- **The usual verb:** `נשמעו פיצוצים` and not `היו פיצוצים`, `ההלוויה התקיימה`, `פתחה בחקירה`, `ההנחיות הוחמרו` and not `נעשו מחמירות יותר`, `נורה ונהרג` and not `ירו בו והוא מת`.
- **Prepositions:** `אחראי ל`, `חולק על`, `מזהיר מפני`, `על רקע`.
- **Possession:** the short form where it is natural: `בני משפחתו`, `תקציב הסמינרים`, `מטוסים ישראליים` and not `מטוסים של ישראל`.
- **No childish Hebrew:** `התושבים התבקשו לוודא` and not `אנשים התבקשו לבדוק`, `המשרתים` and not `מי שמשרתים`, `כבן 45` and not `בן 45 בערך`. Simple words are good, and they are still written as an adult writes.
- **No translated Hebrew:** `אם` and not `במידה ו`, `כיוון ש` and not `היות ו`, `כדי` and not `על מנת`, `ש` and not `אשר`, a verb and not `ביצע תקיפה של`, no `חשוב לציין`, no `באופן משמעותי`.
- **Marks:** a hyphen between a letter and a number or a Latin word (`ב-7 באוקטובר`, `ב-CIA`), none between a letter and a Hebrew word. No space before a comma or a full stop. No dash. `צה"ל`, `ארה"ב`, `יו"ר` with a double mark.
- **Spelling:** the full spelling without vowel marks, and one spelling for a name on the whole site: `חמינאי`, `איזנקוט`, `תוכנית`, `ריאיון`.
- **A side's own words stay:** `חוסלו`, `שהידים`, `תוקפנות` and the like are that side's terms. They are not mistakes, and proofreading does not soften them.
- **A translated headline** is corrected only where its Hebrew is wrong. It still says what the Arabic says.

The parts on translated Hebrew and on marks follow the catalogue of [hebrew-ai-text-humanizer](https://github.com/skills-il/localization/tree/master/hebrew-ai-text-humanizer) by Skills IL (MIT), which rests on decisions of the Academy of the Hebrew Language. The rest is for this site.
