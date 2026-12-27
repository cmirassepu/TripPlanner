# TripPlanner

An offline trip guide for the phone. An AI writes the trip as a JSON file, the app
validates it and shows each day as a timeline that follows the clock. It is an
installable web app (PWA) published with GitHub Pages at
https://cmirassepu.github.io/TripPlanner/.

It is being built for one real trip first. Once that trip has tested it, the format
gets written up as a set of rules an AI can follow for any trip.

**This repo is public.** Nothing personal goes in it: no bookings, names, dates of
travel or documents.

## Priorities

1. **The trip plan comes before the app.** A finished plan with a half-built app is
   fine; the reverse is not. The plan must stay printable at every stage.
2. App features are built when the plan needs them, not ahead of time.

## Decisions already made

Do not reopen these unless the user does.

- **Web app, not a native iOS app.** A native build signed with a free Apple ID stops
  working after 7 days. A native shell was discussed and parked.
- **A guide, not a diary.** There is no marking of stops, no "unplanned stop" and no
  free mode. The "now" line on the day screen is driven by the clock alone. The
  journal modules under `src/journal/` are still there and tested, but no screen
  uses them.
- **Journal notes, yes; voice memos, no.** A pencil next to each day's title opens a
  note (typed, or dictated with the keyboard's microphone), stamped with the date,
  the time and the stop the clock was at. The notes do not touch the plan. They live
  in IndexedDB (`meta`, key `notes:<tripId>`; the text being written is also kept in
  `localStorage` as `note-draft` until it is saved) and appear in a *Journal* fold at
  the end of that day's *Plan* tab. A web app cannot write to iCloud, so "Save
  journal to Files" shares the whole journal as one text file (always the same name)
  for the user to save in iCloud Drive; the fold says how many changes have not been
  saved yet. Voice memos were discussed and left to the iPhone's Voice Memos app: it
  keeps recording with the screen locked and syncs to iCloud by itself.
- **Simple screens, detail one tap away.** Each day has three tabs. *Plan* shows one
  line per stop: time, name, and the deadline that matters; everything else lives on
  the stop's own page. *Nearby* lists every place recorded for the area, planned or
  not. *Bookings* shows that day's flight, hotel and booked activities. The test for
  the Plan tab is "do I need this to act in the next hour?".
- **The trip page is three buttons and the itinerary.** *Lists*, *Money* and
  *Bookings* sit side by side at the top; below, *Itinerary* groups the days by
  stage: stays in a row in the same area are one stage (one night somewhere else
  in the same area, in the middle, does not split it), and the hotel is a line
  inside the stage, not its name. A day with no stay (a flight day) goes with the stage before it. Every stage is open, with all
  its days hanging from one vertical line through the whole trip: past days in the
  area's colour, today with a big dot and a "Today" tag, the rest grey. Each hotel
  name links to its page.
- **Money and "now" are reachable from anywhere.** At the top of any trip screen,
  pulling further down opens *Money* (a bubble fills as you pull; full, releasing goes); the same pull on *Money* (or its Back button)
  returns to the screen before. No haptic tick: the iOS switch trick was tried and did not vibrate in the
  installed app (iOS 27), so it was removed. A
  floating clock bubble (*Now*) on every trip screen, shown
  only on days of the trip, opens today's plan at the "now" line; it hides when that
  line is already in view. The day's *Bookings* tab ends with a link to all bookings.
- **Past bookings hide themselves.** *All bookings* shows only what has not ended
  yet (a hotel counts until its check-out day); "Show past · N" brings the rest back,
  dimmed. The choice is kept on the phone (`localStorage`), like "Hide done" in lists.
- **Places belong to an area, not a day.** `Place.area` matches `Stay.area`. Keep each
  area's list curated (roughly 10 to 15 places), not everything in the guidebook.
- **Meals are not fixed places.** A meal is a slot in the timeline pointing at a
  generic place ("Lunch near the hotel") with `choices` to pick from by mood.
- **Bookings are data, not sentences.** Flights, activities and transfers go in
  `bookings` with their reference in a field; hotels stay in `stays`. Do not repeat
  booking details as notes on a stop.
- **Directions are data on the leg, shown at both ends.** `Waypoint.getThere`
  (summary, steps, alternatives) says how to reach a stop from the previous one. The
  stop page shows it as "Getting here", the previous stop shows the same text as
  "Getting to your next stop", and the hotel page lists every leg in and out of that
  stay. Public or shared transport first when it is sensible; taxi as an alternative.
- **Tips belong to the place.** `Place.tips` is a short list of practical advice
  (tickets, scams, what to carry). Day-specific reminders stay as notes on the stop.
- **Detail pages share one layout.** Stop, place and hotel pages show at the top,
  open, only what is needed to act: photo and name, one "when" line (the time at a
  stop, the nights at a hotel), warnings, the description cut to three lines with
  "Read more" (so every page starts the same height; the day's intro on *Plan* does
  the same), buttons (Google Maps, Pin, Call; the taxi card at a hotel), key facts
  (open today, price; the confirmation at a hotel) and, at a meal, "Pick by mood".
  Below, folded, always in this order: *Audio guide*, *Getting around* (getting here and getting to
  the next stop together; at a hotel every way in and out; closed it shows the route
  summary), *The story*, *Tips and tricks*, *Good to know* (notes, facts, address,
  phone, Wikipedia and website) and *Nearby*. On the day's *Places* tab, *Food &
  snacks* and *Also around here* fold the same way. Every page opens folded: what
  was opened is kept only for going back and for repaints, never on a fresh visit.
- **Checklists are in the trip file; ticks are on the phone.** `payload.checklists`
  holds the lists (`inApp: false` = kept as a record, not shown; `reset: "stay"` =
  ticks start fresh at each hotel check-out). Ticks and items added in the app are
  kept in IndexedDB (`meta`, key `checklists:<tripId>`), so loading a new trip file
  keeps them; so are the order set by dragging (within a section) and the "Hide
  done" switch. They are not shared between phones, by choice.
- **Audio is loaded apart from the trip.** `payload.audio` lists the audio-guide
  chapters (file name, title, day, place); the audio files themselves are picked in
  Settings › Audio guide and kept in IndexedDB. They never go in the repo or the
  trip file. The player lives outside `#app` so a repaint does not cut the sound.
- **The exchange rate lives on the phone, not in the trip file.** The *Money* screen
  (a chip on the trip page, shown when `payload.currency` is not EUR) converts both
  ways. It fetches the official ECB rate from api.frankfurter.dev when it is online
  and the saved one is over a day old, and keeps it in `localStorage`
  (`rate:<currency>:EUR`) for offline use. A rate typed by hand (the exchange booth's)
  is never overwritten automatically; "Use official" brings the ECB rate back.
- **Expenses are kept on the phone, like checklist ticks.** "Add as expense" under the
  converter asks only for a concept; each expense stores the amount in both currencies
  at that moment's rate, the date and the time; the day can be changed in the same
  dialog (today by default). Tapping a recorded expense opens it to change the
  amount, concept or day (the euros are recalculated at that expense's own rate,
  not today's) or to delete it. The list is grouped by day, newest first, and
  "Hide expenses" folds it away leaving the total (kept in `localStorage`). The
  dialog lives outside `#app`, like the note's, so a repaint does not close it. They
  live in IndexedDB (`meta`, key `expenses:<tripId>`), survive loading a new trip file
  and are not shared between phones.
- **Passport copies are in the trip file, not on paper from the app.** `payload.passports`
  holds each traveller's data page as a `data:image/jpeg` URI, with the number and
  expiry. They sit at the end of "All bookings", next to the insurance, and never go
  in the printed copy, the guide or the ebook. The A4 of the three is made apart,
  in the private folder.
- **On flight days the departure time leads.** The flight is a `departure` anchor at
  its departure time; the check-in cutoff is a note.
- **The iOS status bar is opaque** (`apple-mobile-web-app-status-bar-style`
  `default`, not `black-translucent`). With the translucent bar, iOS 26+ draws a blur
  over the top of an installed web app that no CSS removes. iOS reads that tag when
  the app is added to the home screen: changing it needs a remove and re-add.
- **English only**, for the app's labels and for trip content. Validator messages,
  code comments and commit messages are in Spanish; keep writing those in Spanish.
- **Photos are embedded in the trip file** as `data:image/...` URIs so they work
  offline. Use freely licensed sources and always fill in `photo.credit`.

## Where things live

| What | Where |
|---|---|
| App code, tests, spec | This repo |
| Real trip file, guidebook, anything personal | The iCloud Drive folder `TripPlanner-Private`, added to the session as an extra directory |
| The copy the app uses | Inside the installed app on the phone, loaded with "Load trip file" |

- Real trip files never go in the repo. `.gitignore` blocks `private/`,
  `*.private.json`, `*thailand*` and `*tailandia*`.
- To try a real trip file in the browser, copy it into `web/data/` (ignored by git)
  and delete it again when done.
- Do not read the sibling folder `../Thailand-2026`. It is an earlier attempt and the
  user wants this project planned fresh, without carrying its choices over.
- The repo itself must not live in iCloud Drive. It syncs between machines through
  GitHub: pull at the start of a session, push at the end.

## Commands

```bash
npm install        # once per machine
npm test           # all tests (Node runs the TypeScript directly)
npm run typecheck
npm run build      # writes web/app.js, app.css, sw.js and icons
npm run sevilla    # full pass over the Sevilla sample trip
npm run check -- <file>             # validate a trip file and print the full report
npm run print -- <trip> <out.html>  # the printable copy: bookings, hotels and every day
npm run guide -- <trip> <out.html>  # the illustrated guide for a tablet (then Chrome prints it to PDF)
npm run ebook -- <trip> <out.epub>  # the reading book for an e-reader (Mac only: uses sips)
npm run audiobook -- <folder> <out.epub> "<title>"  # audio guide scripts (one .txt per chapter) as an EPUB
node scripts/tour-voice.ts <tour> [voice] [stops]  # speaks the tour scripts (needs TOUR_VOICE_MODEL: the Supertonic 3 model; ffmpeg)
npm run audio -- <scripts> <audios> <trip> <out>  # names the spoken chapters for the app and writes payload.audio
```

Preview with the `guia-viaje` configuration in `.claude/launch.json` (port 5173),
not by running the server from a shell. The service worker caches the app, so after
a rebuild unregister it and clear caches before trusting what the browser shows.

Pushing to `main` runs the tests and typecheck and, if they pass, publishes to
GitHub Pages. The phone picks the new version up the next time the app is closed
and reopened.

## Code map

The core is plain TypeScript with no runtime dependencies and no framework.

```
src/model/     the trip file format (types)
src/core/      time arithmetic, the day's schedule, opening hours, alerts
src/validate/  checks a trip file and reports every problem in one pass
src/patch/     surgical changes to a trip, and the diff between versions
src/render/    a day as a standalone HTML page (the printable fallback) and the styles
src/ui/        the app: routes and state, screens, event handling
src/store/     IndexedDB storage and install detection
src/sw/        the service worker
src/tour/      a separate page (`web/tour/?h=<hotel>`): a mockup audio tour opened from a QR code (`run.ts` its clock, `art.ts` the map drawings, `place.ts` GPS, `report.ts` the street-test notebook for hotels with `test`)
```

The data flows trip file → validator → schedule → screen. `Prep Docs/` holds the
original spec (in Spanish, partly out of date against the code) and the Sevilla
sample files the tests run against.

## Working with the user

- Plain language, no jargon without explaining it.
- Setup steps one at a time, not as a list.
- Explanatory output style for app work, so changes come with a short explanation of
  how they work. Trip planning goes at full speed without it.
- Verify changes in the browser at phone size before saying they work, and say
  plainly what was not checked on the real phone.
