# Rounds

**Spaced repetition for students who are tired of stitching five different study apps together.**

Rounds started as a gift for my girlfriend, Dana. A vet med student juggling flashcards, a study timer, and cram sessions across five different apps. Building it made one thing obvious: that's not a Dana problem, it's a hardworking-student problem. So it grew into a real, hosted study app anyone can use built from scratch instead of paying for a subscription bundle. Upload your lecture notes as a PDF and get a review queue of flashcards in under a minute, parsed entirely in your browser: no AI subscription, no server round-trip, and genuinely no cost to run, ever.

![Rounds dashboard — streak, due cards, exam tracking, and race mode at a glance](docs/screenshots/dashboardscreenshot.png)

<table>
<tr>
<td width="50%">

**Typed spaced repetition** — the term is blanked out of the definition automatically, even for PDF-generated cards, so the answer never just sits in the question.
![A study session question with the term masked out](docs/screenshots/flashcard-screenshot.png)

</td>
<td width="50%">

**Deck management** — rename, archive, or delete a deck; rotation/practice/race one click away.
![A deck's detail page with mastery, topics, and recent sessions](docs/screenshots/viewSubj-screenshot.png)

</td>
</tr>
</table>

##  What it actually does

- **Typed & multiple-choice spaced repetition**, Leitner-box scheduling, no artificial daily card limits
- **PDF → flashcards**, entirely in your browser, drop in your lecture notes, get back a lesson-by-lesson review queue you approve card-by-card before anything gets saved
- **Race Mode** — a timed sprint through a deck to see how fast and accurate you really are, with a personal-best tracker
- **Pomodoro sessions** that aren't just a timer. The study phase runs an actual live session pulling your due cards, and falls back to a full review pass if nothing's due yet
- **Practice mode** — drill an entire deck (not just what's due) without touching your real spaced-repetition stats, so you can warm up for a race without wrecking your numbers
- **Schedule & exam tracking** — flag which subjects you have class for tomorrow, or an exam coming up this week, right from the dashboard
- **Archive, rename, and clean up decks** without losing your history
- **Guest mode by default** — the whole app works with zero sign-up. Sign in with Google if you want your progress to follow you across devices; guests just stay local to that browser.

## The interesting part: no AI, on purpose

Every other flashcard app in this space leans on an LLM to read your notes and write cards for you. Rounds doesn't call one not because it couldn't, but because it doesn't need to, and because "free" should actually mean free, not "free until the API bill shows up."

Instead, the PDF parser (`frontend/src/lib/pdfParser.ts`, built on [pdf.js](https://mozilla.github.io/pdf.js/)) does something closer to what a sharp human skimming a syllabus would do:

1. Find lesson boundaries from repeated header/footer patterns (e.g. `"Module 2 | The Animal Cell"`) or, failing that, jumps in heading-sized text.
2. Find the page's dominant body font by sheer frequency, and treat anything else as emphasis — since browsers don't actually expose real bold/italic flags to web pages, only Google's PDF-rendering internals do.
3. Filter that emphasis by run length and capitalization to throw out mid-sentence noise, keeping the short, capitalized, term-shaped stuff.
4. Pair each surviving term with the sentence or bullet that defines it, generate both a term→definition and a cloze (fill-in-the-blank) version, and hand the whole thing to you in a review queue — nothing is ever auto-added to a deck.

Run against a real 114-page veterinary physiology lecture, it correctly pulled out terms like *Nucleus*, *Golgi Complex*, and *Rough Endoplasmic Reticulum* — no API key, no per-request cost, no server round-trip. It's not perfect (that's what the review queue is for), but it's honest about the tradeoff instead of hiding a token bill behind a "free" badge.

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | React + TypeScript + Vite + Tailwind v4 | Fast, typed, no framework ceremony |
| PDF parsing | pdf.js, client-side | Zero backend, zero server cost |
| Auth | Firebase Auth (Google sign-in) | One-click, free on Spark |
| Database | Firestore | Free tier, real-time sync via `onSnapshot` |
| Hosting | Firebase Hosting | Free static hosting, custom domain support |
| Guest storage | `localStorage` | No account needed to use the app at all |

There's no custom backend to write or host Firebase (a fully-managed backend-as-a-service) handles auth and the database, and PDF parsing runs entirely client-side. The whole thing runs on Firebase's free **Spark** plan. No billing account. No card on file, ever.

## Getting started

```bash
cd frontend
npm install
npm run dev
```

Open the printed `localhost` URL. Without any Firebase setup, the app runs entirely in guest mode — fully functional, nothing persisted beyond that browser.

**Optional — enable real sign-in/sync:**
1. Create a project at [console.firebase.google.com](https://console.firebase.google.com), enable the Google sign-in provider (Authentication) and Firestore. Both are free on Spark.
2. Copy `frontend/.env.local.example` to `frontend/.env.local` and fill in the config from Project settings → General → Your apps.
3. Restart `npm run dev`. The header's "Guest mode" button becomes "Sign in with Google".

Sign-in is allowlisted (`frontend/src/lib/allowlist.ts` + `firestore.rules`) — only approved accounts can sync data. This isn't a limit on who can *use* Rounds: guest mode already gets the full feature set, no account needed. It's a deliberate cost/abuse control. Firestore's free tier has real quotas, and an open sign-up is exactly how a free project accidentally gets rate-limited or forced onto a paid plan. Growing the allowlist (or opening it up entirely) later is a two-line edit and a redeploy, not a rebuild, this is a staged rollout, not a permanent wall. Anyone not on the list gets signed back out automatically and lands safely in guest mode.

## Deploying

```bash
npm install -g firebase-tools
firebase login
```

Edit `.firebaserc` and replace the placeholder with your actual Firebase project ID, then:

```bash
cd frontend && npm run build && cd ..
firebase deploy
```

This deploys the built frontend to Hosting and the security rules (`firestore.rules` — every document lives under `users/{uid}/...`, and only that signed-in, allowlisted user can ever read or write it) to Firestore. Add a custom domain under Hosting in the Firebase console if you want it on your own URL.
