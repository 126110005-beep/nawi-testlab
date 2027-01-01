# NAWI TestLab

**Turns weighing-scale test readings into a finished compliance report, checked against the international standard OIML R 76.**

[Open the live site](https://nawi-testlab.vercel.app) (the reports need an approved account)

![Sign-in page with a 3D weighing scale](docs/images/sign-in.png)

A laboratory that approves a weighing scale has to run a long list of tests, work out the allowed error
at each load, and write it all up. NAWI TestLab takes the readings, does the arithmetic, marks each
clause pass or fail, and produces a signed A4 report in PDF, Word or Excel. It was built for Smart India
Hackathon problem statement 26035 (Department of Consumer Affairs).

## Highlights

- **Calculation engine:** pure TypeScript functions for error limits, repeatability, eccentric loading,
  creep, temperature and more, covered by 131 unit tests.
- **Rules live in the database:** roles, approval locks, report numbers and the audit log are enforced by
  Postgres row-level security and triggers, so going around the screen does not get around the rules.
- **Reports that stay fixed:** a submitted report keeps a copy of the instrument, laboratory and limits used.
  A QR code on it opens a page that confirms it is genuine.
- **Its own look:** the interface is styled like the bench instrument it reports on.

**Built with** Next.js 15, React 19, TypeScript, Supabase (Postgres, Auth, Storage), Tailwind CSS, Three.js and Vitest.

<details>
<summary>See page 1 of a report (sample data)</summary>

![First page of a sample test report](docs/images/report.png)

</details>

## Installing a copy for a laboratory

Each laboratory gets its own Supabase project and its own deployment, so no data is shared between customers.

1. Create a Supabase project, then in this folder:

   ```powershell
   npm install
   Copy-Item .env.example .env.local   # fill in the project URL and publishable key
   npx supabase link --project-ref <ref>
   npx supabase db push                # tables, security rules, storage and the MPE table
   npm run create-admin -- admin@thelab.gov.in "Administrator Name"
   ```

2. In Supabase Authentication settings, turn **off** public sign-up.
3. Deploy to Vercel with the variables below. Commercial use needs a paid Vercel plan.
4. Sign in as the administrator, fill in the laboratory details, then add users.

The administrator's password is written to `.env.local`. Everyone can change their own on the Settings page;
running `create-admin` again with the same email resets a forgotten administrator password.

A new installation has no reports, manufacturers or instruments.

### Staging data (never on a customer installation)

`scripts/staging-sample-data.ts` fills a throwaway project with sample reports for testing. It needs
`engineer@lab.in` and `head@lab.in` accounts and their passwords in `ENGINEER_PASSWORD` and `HEAD_PASSWORD`;
`npm run test:rls` then checks the access rules against that data.

### Environment variables

| Name | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server only, optional. Enables "Add a user" on the Users page |
| `NEXT_PUBLIC_APP_URL` | Public address printed in the report QR code. Defaults to the current origin |

### Deploy to Vercel

Import the repository (framework: Next.js), add the variables above, deploy. Set `NEXT_PUBLIC_APP_URL` to
the production address and redeploy so that QR codes point to it.

## Architecture

```mermaid
flowchart LR
  UI[Next.js 15 App Router] -->|session cookie| MW[Middleware]
  UI -->|reads in server components| PG[(Supabase Postgres)]
  UI -->|writes with the user's token| PG
  PG --- RLS[Row level security + triggers: roles, approval lock, numbering, audit]
  UI --> ST[(Private storage)]
  ENGINE[src/lib/oiml pure functions] --> UI
  ENGINE --> MODEL[src/lib/report.ts] --> OUT[Screen · PDF · Word · Excel]
```

Writes go straight from the browser to Supabase. Every rule that matters is enforced in the database, so
a request made outside the UI is held to the same rules (`npm run test:rls` checks this).

## Calculation method (OIML R 76-1:2006)

- Error of indication `E = I − L`; with the changeover load recorded, `E = I + ½e − ΔL − L`.
- Corrected error `Ec = E − E0`. Compliance is judged on `|Ec| ≤ MPE`.
- MPE = factor × e, chosen by `n = L / e` from the `mpe_tables` table (editable by the Super Admin).

| Class | ±0.5 e | ±1 e | ±1.5 e |
| --- | --- | --- | --- |
| I | 0 – 50 000 | – 200 000 | above |
| II | 0 – 5 000 | – 20 000 | – 100 000 |
| III | 0 – 500 | – 2 000 | – 10 000 |
| IIII | 0 – 50 | – 200 | – 1 000 |

| Test | Clause | Rule applied |
| --- | --- | --- |
| Weighing performance | 3.5.1, A.4.4 | every point, loading and unloading, within MPE; at least 5 loads |
| Repeatability | 3.6.1, A.4.10 | each error within MPE and max − min ≤ MPE; 10 runs if Max < 1000 kg, else 3 |
| Eccentricity | 3.6.2, A.4.7 | every position within MPE; at least 4 |
| Creep | 3.9.4.1 | ≤ 0.5 e in 30 min and ≤ 0.2 e from 15 to 30 min, otherwise 4 h reading within MPE |
| Zero return | 3.9.4.2 | ≤ 0.5 e |
| Temperature | 3.9.2 | within MPE; zero drift ≤ 1 e per 5 °C (Class I: per 1 °C) |
| Damp heat, voltage | B.2, 3.9.3 | within MPE |

Overall: **FAIL** if any test fails; **PASS** only when every mandatory test passes (N/A needs a written
justification); otherwise incomplete. Mandatory tests are set on the Templates page. A report freezes the
instrument, lab, MPE table and template at the moment it is submitted.

### Where this differs from the original brief

- **In-service MPE is twice the initial MPE** (R 76-1, 3.5.2). The brief said "halved".
- **Class limits:** Class I has no upper limit on n (minimum 50 000) and Class II allows up to 100 000.
  The brief listed 100 000 and 10 000.
- Creep and zero return use the fixed limits of 3.9.4, not the MPE.

Have a metrology officer check these rules against the current edition of R 76 before relying on them.

## Before selling or relying on it

- **Type tests are optional by default:** tare, tilting, warm-up, disturbances, span stability and
  endurance. For model approval, mark the ones that apply as mandatory on the Templates page.
- **Known simplifications:** repeatability records one of the two series needed for type examination;
  temperature rows are not split into loading and unloading; multi-interval and multiple range
  instruments are not handled.
- The calculation rules need review by a metrology officer against the current edition of R 76.
- Use paid Supabase and Vercel plans: backups, no pausing, and commercial use.

## Limits of this build

- Signatures are recorded images, not certificate-based digital signatures.
- No government single sign-on; no dark mode.
- Report pages and lists load up to 1000 reports and filter in the browser.

## Tests

```powershell
npm test          # 131 unit tests: MPE boundaries, worked example, creep, repeatability, temperature
npm run test:rls  # 9 access-rule checks (staging project with sample data only)
```

## Server region

`vercel.json` runs the server code in Mumbai (`bom1`), next to a Supabase project in `ap-south-1`. If a lab's database is elsewhere, set the closest Vercel region, or pages will be slow.
