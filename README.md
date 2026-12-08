# NS Learner Test Practice

NS Learner Test Practice is a free Nova Scotia Class 7 learner-test study app: short practice rounds that pick the questions each learner needs most, timed practice tests that copy the real two-part test, flashcards with spaced repetition, a progress page that turns answers into a per-part estimate and a list of what to fix, and a study guide to the official handbook. Everything runs in the browser from static data; progress stays in localStorage.

## Tech Stack

- Next.js App Router
- React and TypeScript
- Zod for question-bank validation
- Vitest and React Testing Library
- Playwright for end-to-end checks
- next-pwa for offline caching
- Vercel for production hosting

## Local Development

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Useful checks:

```bash
pnpm validate-questions
pnpm lint
pnpm type-check
pnpm test
pnpm build
pnpm test:e2e
pnpm test:e2e:slow   # the same suite on a slow phone connection (Chromium and WebKit)
```

Run `pnpm analyze` to build with webpack and generate bundle reports in `.next/analyze/`.
The command works on Windows and Unix without opening browser windows automatically.

## Question Data

Questions live in `src/data/questions.json` and are validated by `src/lib/questions.schema.ts`. Each question uses a stable `q-###` ID, `rules` or `signs` category, one of the allowed handbook topics, four options with IDs `a` through `d`, a `correctId`, a plain-language explanation, and an optional `handbookSection`.

Image questions use a `/signs/` path under `public/signs/` and nonblank `imageAlt`. The schema rejects duplicate IDs, repeated question/image content, and repeated answer text. The build validates image existence, handbook references and enough questions for both sections.

To add questions:

1. Add entries to `src/data/questions.json`.
2. Keep IDs stable and never reuse an old ID for a different question.
3. Run `pnpm validate-questions`.
4. Run `pnpm test` and `pnpm build` before deploying.

## Modes

Mode definitions live in `src/lib/modes.ts`; smart round selection lives in `src/lib/selection.ts` and per-question stats in `src/lib/progress.ts`.

- `/` home: resume rows, readiness, practice rounds, practice tests, study links, recent attempts
- `/exam?mode=rules-drill`, `signs-drill`, `assisted` (Mixed): practice rounds of 10 or 20 with the answer, why and a memory tip after each question. Each round picks questions missed before, then never-seen ones, then ones due for a refresh (at least a fifth of the round when any are due), then the least recently seen.
- `/exam?mode=full-test`: 20 road rules then 20 road signs, 30 minutes each, 16 right needed on each part, answers at the end.
- `/exam?mode=rules-test`, `signs-test`: one timed part, for retaking the part you failed.
- `/exam?mode=retake`: a focused set (your mistakes, a subject, saved questions). `all-questions` is kept only so old saved attempts still open.
- `/results`: score per part, what to work on by subject with a tip and a practice button, each mistake with the right answer, why and a tip.
- `/progress`: estimate per part (after 20 answers in that part), subjects weakest first, questions to fix, saved questions, recent attempts. `/review` redirects here.
- `/flashcards`: the question bank asked without choices. Decks for road signs, road rules and your mistakes; Leitner boxes at 0, 1, 3, 7 and 21 days; a card missed in a session comes back in the same session. `?sheet=signs|rules` opens the see-them-all sheet.
- `/handbooks`: the real test's facts, each handbook chapter with notes, how many practice questions come from it, your accuracy, key points and a link to the official PDF.

Full Test contains twenty road-rule questions followed by twenty road-sign questions. Each section has thirty minutes and requires at least sixteen correct answers. Entering the second section locks the first; its timer begins immediately, including on the section-break screen. If the first section expires, the second starts; if the second expires, results are submitted.

## Persistence and recovery

The exam Exit dialog offers Keep practicing, Exit without saving, and Save progress & exit. Saving retains the active attempt for Resume on the home page; discarding removes that attempt. Neither exit action adds a completed score. Timed test deadlines keep running while away and are not reset on resume. Failed saves keep the dialog open with an error so the learner can retry.

Version 2 sessions preserve shuffled question and option order, answers, flags, section timing and section-break acknowledgment across reloads. Compatible unversioned records are normalized conservatively; malformed IDs, option orders, indices and unsupported versions are rejected. New full tests use ordered sections; a legacy mixed attempt is scored by category and cannot pass without twenty questions in each category and sixteen correct in each.

Saving results and history must succeed before the active attempt is removed. If saving fails, keep the tab open, free browser storage and retry submission. Progress-save failures are shown in the exam. History is shared across tabs; `/results?historyId=...` selects that exact saved attempt.

Questions to fix collects incorrect answers from completed attempts; unanswered questions and discarded attempts do not count. A question leaves the list once it is answered right twice in a row, or when the learner marks it known (with Undo). Saved questions are kept separately and can be removed with Undo.

Review, progress and flashcard data stay in this browser. A Review write failure does not block an otherwise-saved result: the results page offers Try again. Unreadable data is preserved rather than overwritten. Settings can reset practice progress (keeps saved questions and scores), clear past scores, or clear all data.

The timer combines the stored deadline with monotonic elapsed time and visibility updates. In-page backward clock changes cannot add time. A client-only offline app cannot authenticate elapsed time across device clock changes and reloads.

q-044 specifies paired solid/broken yellow centre lines. Its stable ID and answer key are unchanged; the distinction from a single solid yellow centre line follows [official Handbook Chapter 3, printed pages 84–85](https://novascotia.ca/sns/rmv/handbook/DH-Chapter3.pdf).

## Offline and verification

Run `pnpm build` before `pnpm test:e2e`: Playwright serves the actual static export on localhost:4174, including the production service worker. To preview the export manually, run `pnpm start`. CI builds, installs Chromium and runs this same browser suite, retaining failure artifacts.

After one successful online installation, the worker precaches the application routes and bundled assets. External handbook PDFs require an initial online fetch. When a new version has downloaded, pages other than the exam show "A new version of this site is ready" with a Reload button; nothing reloads by itself. `scripts/flatten-segments.mjs` runs after `next build` and copies each page's prefetch file to the flat name the browser asks for (Next 16 writes it one folder deeper), so links between pages stay client-side. Offline availability still depends on browser storage permission and eviction. Development mode does not install the worker.

## Architecture

The app uses App Router server pages for static shells and client components for exam interaction. Question data is imported statically and validated at module load plus prebuild. Sessions, completed results, the ten most recent scores, and preferences use `localStorage` through `src/lib/storage.ts`. Each mode has a separate session key; retakes remain separate practice sessions. A browser Web Lock permits one open exam per mode across tabs. Different modes can run independently. Use a current browser over HTTPS (localhost works for development).

Pure scoring, question loading, session creation, and storage normalization live under `src/lib/`. Exam state transitions live in `src/hooks/useExam.tsx`. UI primitives and feature components are split under `src/components/`, with design tokens centralized in `src/styles/tokens.css`.

## Keyboard Shortcuts

The list lives in `src/components/ui/ShortcutList.tsx` and is shown in Settings and in the practice screen (`?`).

| Key               | Action                               |
| ----------------- | ------------------------------------ |
| `1`-`4`           | Choose an answer                     |
| `Enter` or `→`    | Next question, or finish on the last |
| `←`               | Previous question                    |
| `F`               | Flag or unflag the question          |
| `?`               | Show the shortcuts                   |
| `Esc`             | Close a panel                        |
| `Space` / `Enter` | Flashcards: turn the card            |
| `←` or `1`        | Flashcards: not yet                  |
| `→` or `2`        | Flashcards: got it                   |

Shortcuts pause while a dialog is open or a text input has focus. New questions receive keyboard focus. Auto-advance is off by default; its delay is set in Settings.

## Deployment

Production is deployed on Vercel at `https://nova-scotia-learners-test.vercel.app/`. The linked Vercel project can be deployed manually with:

```bash
vercel --prod
```

Pushes to `main` are expected to deploy automatically through Vercel Git integration when the repository is connected.

## Known Limitations

The app is a study aid, not an official government test. Question wording is designed to match the handbook and common knowledge-test style, but users should still study the official Nova Scotia Driver's Handbook linked on the Handbooks page.

Historical detailed results are recomputed against the bundled bank. Before changing a correctId, deleting an ID, or reusing its meaning, implement a bank-revision/snapshot migration; this series does not introduce one. Repository branch protection is managed outside this codebase.
