# Zapier Reference

A locally hosted Zapier-inspired workflow automation dashboard. Build and
manage Zaps, test individual steps, run deterministic simulations, and inspect
persisted run logs.

## Stack and local services

- Next.js 16.4.6, React 19.3, TypeScript, Tailwind CSS 4.3
- Mongoose 9.13 and Zod 4.6
- MongoDB database: `zapier_ref`
- Local app: <http://127.0.0.1:4031>

## Run locally

1. Copy `.env.example` to `.env.local`. The default URI is
   `mongodb://127.0.0.1:27017/zapier_ref`.
2. Install dependencies: `npm install`.
3. Load the sample catalog: `npm run seed`.
4. Start the development server: `npm run dev`.

The seed is repeatable and upsert-only. It inserts connector definitions,
fictional workflow fixtures, and sample run records without dropping or
clearing collections. Existing records with those fixture IDs are left intact.

For production mode, run `npm run build` followed by `npm run start`. The start
script binds to `127.0.0.1:4031`.

## Features

- Overview with active Zap counts, simulated task usage, success rate, recent
  runs, and connection status.
- Searchable and filterable Zaps with edit, pause/resume, duplicate, and run
  actions.
- Builder with an allow-listed trigger/action selector, editable fixture
  fields, filters, Paths, step reordering, and individual step tests.
- Full workflow simulation with per-step input/output logs and task history
  filters.
- Local mock connection toggles for Typeform, Schedule by Zapier, HubSpot,
  Google Sheets, Slack, Gmail, and Notion.
- Loading, empty, validation, and error states; responsive desktop/mobile
  layout.

All connector events use local fixture data and the seeded records are
fictional. No third-party requests, real email or messages, or outbound
webhooks are sent; credentials are not used. Connection toggles only update
local MongoDB status.

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run seed
npm run seed
```

`npm run browser-smoke` exercises create → step test → edit → full run → log
inspection → reload persistence against a running server. It uses
`/usr/bin/google-chrome` by default (override with `CHROME_BIN`) and removes
only the temporary workflow and runs created by that smoke test.

## Local API

- `GET/POST /api/workflows`, `GET/PATCH /api/workflows/:id`
- `POST /api/workflows/:id/toggle` and `/duplicate`
- `GET/PATCH /api/connectors` (mock connection state)
- `GET/POST /api/runs`, `GET /api/runs/:id`
- `POST /api/steps/test`
- `GET /api/health`

Server-side request validation uses Zod; connector keys are checked against
the local catalog before workflows are saved or simulated.
