# The Reader's Register

A personal reading tracker where reading builds a university. Log the pages and
chapters of every book, watch your shelf fill, and see the University of Oxford climb
from a struggling institution to first in the world.

Everything runs in the browser, with no build step, no adverts and no analytics. Your
register is saved on your own device. If you want it on more than one, you can create an
account; without one, nothing leaves your browser.

> An unofficial fan project by Billy Christopher. Not affiliated with or endorsed by
> the University of Oxford. The University's name and logo belong to the University.

---

## How it works

| You do this | This happens |
|---|---|
| Finish a chapter | A notable Oxford alumnus is admitted to Convocation, drawn at random |
| Finish chapter 151 and beyond | One Oxford Union lecture opens for every 3 further chapters |
| Read past 390 chapters | Every extra chapter adds **+3%** to all seven indicators |
| Read a page | The seven indicators advance by **0.25%** of their remaining gap |
| Finish a book | **3 colleges** open on the plan of Oxford |
| Finish 13 books | Oxford is declared the best university in the world |

The numbers interlock exactly: **150 alumni** (one per chapter) → **80 lectures ×
3 chapters = 240** more → **390** chapters total, after which surplus chapters pay a
bonus. **39 colleges ÷ 3 per book = 13 books.**

### The seven indicators

Each page closes 0.25% of the gap between a struggling institution and a world-leading
one, so early progress is quick and the last stretch grinds. At the default rate, full
standing takes **5,207 pages** — roughly thirteen 400-page books.

| Indicator | Starts at | World-class target | Behaviour |
|---|---|---|---|
| Endowment | £45m | £8.4bn | Moves first; benefactions compound |
| Annual income | £68m | £3.05bn | Follows the endowment |
| Acceptance rate | 92% | 15.6% | Falls as reputation rises |
| QS world ranking | #1,401 | #1 | The stubbornest number; moves last |
| Graduate employability | 18.4 | 100.0 | Employers notice early |
| Academic reputation | 12.7 | 100.0 | Built slowly |
| Sustainability | 9.5 | 100.0 | Lags hardest — medieval stone is slow to retrofit |

Money and rankings interpolate in log space, which is how they actually move. Each
indicator bends the same underlying progress curve by its own exponent, so they diverge
realistically rather than marching in lockstep.

### Randomisation

At first run each reader gets a random seed, which shuffles three private queues
(alumni, lectures, colleges). Unlocks are drawn from the front of those queues, so:

- every draw is random,
- **nothing ever repeats** — not within a book, not across all thirteen,
- each reader gets a different order,
- and the same reader's order is stable across sessions.

Unlocks are recomputed from your totals rather than accumulated, so un-ticking a chapter
cleanly releases exactly what it granted. Nothing drifts or double-counts.

---

## Tabs

- **Home**: your shelf (each spine colours in as you read it), the book to carry on
  with, today's goal and streak, what unlocks next, and the seven indicators.
- **Reading**: add books, including ones you are partway through, say what page you are
  on, mark chapters, keep notes, rate, and finish.
- **Progress**: two views.
  - *Tracker*: today, this week, your streak and your yearly goal; a six-month reading
    calendar; the pace and likely finish date of each open book; the road to first place.
  - *Reports*: any week, month, year or all time, with a chart, a comparison with the
    period before, a breakdown by book, and what it unlocked. Print it, save it as a
    PDF, or download the data as CSV.
- **Library**: every finished book with your notes and rating.
- **Alumni**: all 150, with search and filters, each with a full written entry.
- **Colleges**: an interactive plan of Oxford. Drag to pan, scroll or pinch to zoom.
- **Lectures**: 80 talks, embedded through `youtube-nocookie.com` and loaded only when
  you press play.
- **Settings**: goals, daylight or lamplight, text size, movement, every rule above, and
  export, import and erase.

Every change to a book can be undone from the note that appears at the bottom of the screen.

### The ox and the growing city

Home opens on a river ford that becomes a city as you finish books: with the default 13,
the scene changes at 1, 5, 9 and 13. Progress shows all five, with the ones still to come
blurred. A small ox keeps you company: hopeful when there is nothing to read, in his
armchair on the Reading page, holding a lantern when a pass can save a streak, and carrying
your books when you finish one. The pictures were made for this site with ChatGPT.

### Reader's Cards

Reading on consecutive days earns cards: The Spark (3), The Lamplighter (7), The Regular
(14) and The Night Owl (30). Coming back after a week away earns Welcome Back. Each card
arrives sealed and does something:

| Card | Gift |
|---|---|
| The Spark | coloured ribbons for books |
| The Lamplighter | a Rest Day pass, which covers a missed day; another every 7 days of a streak, two at most |
| The Regular | choose which alumnus to meet next, from three doors |
| The Night Owl | the Moonlight theme |
| Welcome Back | a Rest Day pass for the new streak |

Cards are never taken away. Passes are used automatically, on the next day of reading, when
they can save a streak of three days or more. Clasp the chained book loses one link for each
day of the week's streak, Wren's jar fills with the day's pages, and Ding gives an evening
nudge and runs a lap when the daily goal is met. Tap them to hear more.

Streaks and passes are worked out by replaying the calendar (`js/history.js`), so they agree
on every device.

### Accounts and sync

Signing in is optional, with Google or an email and password. The register always saves on
the device first and then to the account, so reading offline is fine. When two devices have
both changed, the changes are joined: the further page wins, every finished chapter is
kept, and notes from both are kept. A reader who already has books on a device is asked
whether to combine them, use the account, or use the device. Readers can sign out (with or
without leaving a copy behind) and delete their account.

Theme, text size and movement stay with each device. Setup is in
[FIREBASE-SETUP.md](FIREBASE-SETUP.md).

### How dates work

Each book's history always adds up to its own totals, so correcting a page count corrects
the history too. Registers saved before the Progress tab existed keep everything they
had. Chapters that introduced an alumnus already carried a date and appear on the right
day; pages did not, so they are listed as "without a date", still count towards every
total, and can be placed on a day by hand.

---

## Running it

Open `index.html`. That is all — it works straight from the file system.

To publish on GitHub Pages:

1. Create a repository and push these files to the default branch.
2. **Settings → Pages → Build and deployment → Deploy from a branch**, pick your branch
   and the `/ (root)` folder.
3. Your site appears at `https://<user>.github.io/<repo>/`.

When you change a script or the stylesheet, raise every `?v=` number in `index.html` (and
`VERSION` in `js/account.js`), so readers get the new files at once.

All paths are relative, so it works in a subdirectory. `.nojekyll` is included so GitHub
serves every file untouched.

---

## Layout

```
index.html              the shell
styles.css              the design: daylight and lamplight themes, print styles
js/history.js           what was read on which day; streaks and pace
js/core.js              storage, seeded RNG, unlock engine, indicator maths
js/map.js               georeferenced plan of Oxford, collision-avoiding labels
js/ui.js                views, dialogs, events, undo
js/progress.js          the Progress tab: tracker, calendar, reports, chart
js/cards.js             Reader's Cards, and Clasp, Wren and Ding
js/merge.js             joins the registers of two devices without losing reading
js/account.js           sign-in and sync; loads Firebase only when someone signs in
js/firebase-config.js   which Firebase project to use (public by design)
js/vendor/firebase.js   the parts of the Firebase SDK in use, bundled
tools/firebase-entry.js source of that bundle, with the build command
firestore.rules         database rules; publish these in the Firebase console
data/alumni.js          150 entries parsed from the source markdown
data/colleges.js        39 entries with real coordinates and founding years
data/videos.js          80 Oxford Union lectures
assets/University_of_Oxford.svg.webp   the logo in the navigation
assets/icon.png         the browser tab and home screen icon
assets/fonts/           Alegreya and Alegreya Sans (SIL Open Font License)
assets/story/           the characters, the cards and the growing city
assets/alumni/          portraits
assets/colleges/        college photographs
assets/oxford-plan.jpg  the base plan
```

Data is served as plain `window.X = …` scripts rather than JSON so the page also works
from `file://`, where `fetch` would be blocked by CORS.

---

## Content and credits

- Alumni entries and college write-ups are parsed directly from the supplied markdown.
- Portraits and college photographs come from the supplied archive, resized and
  recompressed from 196 MB to about 17 MB so the repository stays within GitHub's limits.
- Two entries have no image: **Thomas Bradwardine** and **Green Templeton College**.
  They show a plain lettered plate instead.
- The base plan is OpenStreetMap data, © OpenStreetMap contributors, licensed
  [ODbL](https://www.openstreetmap.org/copyright). Colleges are positioned by real
  latitude and longitude, fitted to the plan through two control points.
- Lectures are embedded from the Oxford Union's YouTube channel.
- The logo is the University of Oxford's. It is one flat blue, so on the dark theme it is
  shown reversed in white. This is an unofficial fan project, not affiliated with or
  endorsed by the University. Its use of the logo has not been licensed by the University.

## Typefaces

Alegreya for titles and prose, Alegreya Sans for controls and figures. Both are bundled in
`assets/fonts`, so the page makes no font requests to other sites.

## Browser support

Any current version of Chrome, Firefox, Safari or Edge, on desktop or mobile. If local
storage is unavailable, the register still runs for the session and Settings says so. Export before closing the tab.
