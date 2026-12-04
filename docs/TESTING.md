# Testing

## Static checks and production build

```sh
npm ci
npm run lint
npm run typecheck
npm run build
npm audit --omit=dev
```

The npm scripts select Webpack for local development and builds. This avoids a Windows sandbox restriction on Turbopack's junction creation. The test run uses the same production build that `npm start` serves.

## Unit and PostgreSQL policy checks

```sh
npm test
```

Vitest checks file signatures, request origins, range parsing, input validation and message parity. The integration suite applies the actual migrations in embedded PostgreSQL and exercises anonymous and user roles using minimal Supabase Auth and Storage schemas. It checks grants, expiration, revocation, suspension, teacher scoping, reading progress, bookmark bounds, publication requirements and attachment audit records.

With a local Supabase stack running, run `npm run test:db` for the pgTAP smoke tests in the complete Supabase database.

## Browser checks

```sh
npx playwright install chromium
npm run build
npm run test:e2e
```

The default Playwright suite starts a loopback production server with disposable demo data. It checks English and Khmer fonts, responsive widths, catalog search and filters, PDF drawing and search, independent-login resume, secure routes, offline shell, and the librarian upload, publication and grant workflow.

## Connected acceptance checks

A separate browser test exercises real email/password sign-in, Supabase Storage range streaming, access grants, reading synchronization, and revocation. Start an app connected to a disposable loopback Supabase stack, then run the following from the project directory.

```powershell
$env:NLBS_CONNECTED_FIXTURE = node --env-file=.env.local scripts/seed-connected.mjs | Out-String
$env:NLBS_BASE_URL = 'http://localhost:3000'
npm run test:e2e -- connected.spec.ts
Remove-Item Env:NLBS_CONNECTED_FIXTURE
```

Use a staff-controlled test mailbox to verify invite and recovery delivery. Check a representative searchable Khmer PDF, an image-only scan, and a textbook near the project's upload size limit. Confirm bulk storage backups can be restored to a clean staging instance. Browser viewport tests supplement confirmation on a physical iPhone and a low-cost Android device.
