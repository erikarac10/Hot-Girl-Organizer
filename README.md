# Hot Girl Organizer

A browser-only organizer for daily routines, aura farming activities, reminders, mood and energy check-ins, and finding the receipts. Built with React, strict TypeScript, and Vite. The pastel dashboard, terminology, celebrations, and archive cat are part of the product.

## Development

Use Node.js **24.12 or newer** (tests use native TypeScript support) and npm.

```sh
npm ci
npm run dev
```

On Windows PowerShell with script execution disabled, use `npm.cmd` in place of `npm`.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm test` | Unit and storage integration regression tests |
| `npm run lint` | ESLint, including React hook rules; warnings fail |
| `npm run build` | Strict TypeScript checks and production build |
| `npm run check` | Tests, lint, and build |
| `npm run preview` | Preview `dist/` locally |
| `npm run test:browser` | Production browser smoke tests; run build first |
| `npm audit` | Check current dependency advisories |

The browser suite uses the existing Windows Edge installation, an isolated profile, and ports 4175/9331. Set `EDGE_BIN` to a compatible Chromium executable elsewhere. It starts and stops its own preview/browser processes and saves screenshots and test profiles in ignored `.test-artifacts/`. No real organizer data is accessed. For example, in PowerShell: `$env:EDGE_BIN = 'C:/path/to/chrome.exe'`.

Vite's existing base path is `/Hot-Girl-Organizer/`. Preserve it when deploying to the corresponding repository subdirectory, or change `base` in `vite.config.ts` and the browser suite URL together for another host. The app has no backend; fonts load from Google Fonts, with local fallbacks.

## Structure and feature development

```text
src/
  App.tsx                  Dashboard composition and selected day
  features/
    activities/            Library, logging, lazy picker and editor
    routines/              Dated routine lifecycle and editing
    reminders/             Reminders and completion receipts
    mood/                  Mood selection and accessible energy slider
    calendar/              Month navigation and mood history
    stats/                 Selected-day totals
    history/               Activity search, dated receipts, archive cat
    celebrations/          Notifications, throwbacks, message rotation
  components/ui/           Shared accessible dialog and storage status
  data/                    Models, schema validation, storage and transactions
  domain/                  Pure dates, moods, history and milestone calculations
  backup/                  Versioned JSON export and validated restore
  index.css                Design tokens, shell and responsive dashboard layout
 tests/                    Behavioral regression tests
 scripts/browser-smoke.mjs Browser integration checks
```

Keep feature UI and styles together. Put browser-independent rules in `domain/` or a feature-local module and test important behavior there. Use the shared dialog for forms requiring focus containment, Escape dismissal, scroll locking, and focus restoration. Keep common colors, fonts, radii, spacing, shadows, and transition values in the tokens in `index.css`; panel details belong in feature CSS. `.editorconfig` defines source formatting.

For new persisted data, add its model and validated schema to `data/`, register its key, and include it in backup and migration tests. Use `useStoredValue` for reads and `readStored` immediately before a user-triggered update. Check the boolean result of `writeStored`/`writeStoredBatch` before closing a form or celebrating. Never save defaults or migrations from a mount effect. Use `dateKey`/`fromDateKey` for local calendar days; UTC ISO timestamps can shift a log to another day.

## Storage and compatibility

Data stays in this browser and origin. Storage keys and existing record shapes remain compatible:

| Key | Contents |
| --- | --- |
| `hot-girl-moments` | Activity receipts: ID, local date, text, optional activity ID, emoji, category snapshot, minutes, note, reminder source |
| `hot-girl-activities` | Activity templates, customizations, defaults, and hidden built-ins |
| `hot-girl-habits` | Routine history; legacy key deliberately retained. Completion dates and optional added/removed dates |
| `hot-girl-reminders` | Pending/handled reminders and optional date, note, completion date |
| `hot-girl-moodboard` | Local date to optional mood, legacy energy level, energy percentage, note |
| `hgo-celebrations-seen` | Milestone IDs, including legacy ritual IDs |
| `hgo-recent-celebration-lines` | Per-category message rotation; legacy string arrays remain supported |

Types are defined in `src/data/models.ts`; runtime compatibility and validation live in `src/data/schema.ts`. Legacy records are normalized in memory, including reminder `title`/`handled` fields, missing display defaults, duplicate IDs, and old rotation formats. Routine/activity library upgrades are also read projections. They are only persisted after an explicit successful edit; unknown fields and historical receipts are retained. No destructive storage migration or reset is performed, so no new storage schema version is necessary.

`useSyncExternalStore` shares stable snapshots across panels. Same-tab events, native storage events from other tabs, and imports refresh subscribers. Related changes (such as handling a reminder and archiving its receipt) validate together and retain original values for rollback. Failed saves leave editors open and show a visible error. This offers rollback for recoverable write failures, **not** database-level transactions: simultaneous edits in different tabs can still race, and a browser shutdown or loss of storage access during a multi-key write cannot be made atomic by localStorage.

Malformed categories remain untouched. Valid rows can be displayed, while writes to that category are blocked to avoid losing the damaged remainder. Use **keep the receipts** in the sidebar to export before repairing data. Exports retain unknown fields and damaged parsed rows; malformed JSON is copied verbatim into optional `unreadableRawData`. Such rescue exports need repair before import. Import validates the whole backup before writing, replaces only included categories after confirmation, and rolls back on a recoverable failure. Backups use `format: "hot-girl-organizer"`, `version: 1`, `exportedAt`, and `data`. An empty backup is a safe no-op.

Export regularly: clearing browser data or changing origin removes access to that browser's records. This application adds no account service, analytics, or telemetry.

See [the refactor record](docs/REFACTOR.md) for changes, validation, and remaining constraints. The untracked nested `Hot Girl Organizer/` directory is a separate checkout; it is preserved and excluded from this app's lint/build scope.
