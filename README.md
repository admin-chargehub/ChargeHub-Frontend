# ChargeHub Frontend

React + TypeScript + Vite. Customer-facing portal for finding and booking
outlets at ChargeHub stations.

## Stack

| | |
|---|---|
| Framework | React 18 + TypeScript 5.6 |
| Build | Vite 5 |
| Routing | react-router-dom 6 |
| Server state | TanStack Query 5 |
| API types | generated from the backend's OpenAPI document |

## Quick start

Start the backend first (see `../Chargehub Backend/README.md`), then:

```bash
npm install
```

```bash
npm run dev
```

Opens on <http://localhost:5173>. Seeded demo login is `demo@chargehub.ng` /
`chargehub123` (pre-filled on the sign-in form).

The dev server proxies `/api` to `http://localhost:8000`, so the browser stays
same-origin and CORS only has to be right in deployed environments.

## API types are generated, not hand-written

```bash
npm run gen:api
```

This reads the running backend's `/openapi.json` and rewrites
`src/api/schema.d.ts`. **Re-run it whenever a backend schema changes** — a
mismatch then fails `tsc`, at build time, instead of silently at runtime.

That is not ceremony. The single worst defect in the 2016 prototype was exactly
this class of bug: the firmware sent `?type=`, the PHP handler read
`$_GET['msgType']`, and every device status event was silently discarded for
nine years because nothing checked the two sides agreed. `src/api/client.ts`
declares no field names of its own — every shape comes from `schema.d.ts`.

## Scripts

| | |
|---|---|
| `npm run dev` | dev server with HMR |
| `npm run build` | typecheck then production build |
| `npm run preview` | serve the built output |
| `npm run lint` | `tsc --noEmit` |
| `npm run gen:api` | regenerate API types from the backend |

## Layout

```
src/
├─ api/
│  ├─ client.ts     typed fetch wrapper, token handling, error normalisation
│  └─ schema.d.ts   GENERATED — do not edit by hand
├─ auth/            AuthProvider + useAuth, revalidates stored token on boot
├─ components/      Layout (top bar, outlet)
├─ pages/           LoginPage, StationsPage, StationDetailPage
└─ index.css        design tokens, light + dark via prefers-color-scheme
```

## Notes

- Token lives in `localStorage` and every read/write is wrapped in try/catch, so
  private-browsing or blocked storage degrades to an in-memory session rather
  than throwing.
- A 401 anywhere clears the token and bounces to `/login`; TanStack Query is
  configured not to retry auth failures.
- Station detail polls every 10 s. That is a placeholder — the design doc targets
  <2 s live status, which needs the WebSocket/IoT Core feed.

## Admin console (`/ops`)

Built from the Figma "ChargeHub Admin — Mobile UI" file, in its navy palette
(scoped under `.admin` in `index.css`, so the customer app keeps its own).
Sign in at <http://localhost:5173/ops/login> with any staff account listed in
the backend README.

| Figma screen | Route |
|---|---|
| 01 Operator Login | `/ops/login` (+ `/ops/forgot-password`, `/ops/reset-password`) |
| 02 Dashboard | `/ops` |
| 03 Stations | `/ops/stations` (+ `/ops/stations/new`) |
| 04 UI Hub & Outlets | `/ops/stations/:id` (+ `/edit`) |
| 05 Active Session / 06 End Session | `/ops/sessions/:id` |
| 07 Daily Reports | `/ops/reports` |
| 08 Wallet | `/ops/wallet` |

Not in the design, added: Sessions list, Counter (walk-ins), Find a PIN,
Customers, Plans & pricing, Audit trail, Settings, an alerts
bell, receipts with refunds, CSV export, and a forced password change for
accounts created with a temporary password.

Layout: phone column with the Figma's bottom tab bar below 1024 px (a wider
column on tablets); sidebar and two-column layouts on laptops; a centred,
wider content area from 1440 px.

## Super Admin portal (`/super`)

Sign in at <http://localhost:5173/super/login>. The first visit sets up an
authenticator app. Code is in `src/super/`, loaded on demand so customers never
download it. Navigation and buttons follow the person's permissions; the server
enforces them.

Built from the Figma's 14 Super Admin screens. Added: Approvals, authenticator
set-up with recovery codes, global search, phone layout and dark mode. Team
management moved here from `/ops/team`.

Screen Manager edits headings and notices (`ScreenContent.tsx` shows them), not
layouts. Releases is a record of versions, not a deployer.

## Not built yet

Payments through a real gateway, the map view, and the
WebSocket feed that would replace polling.
