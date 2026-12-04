# NLBS Library implementation report

## Delivered

The bilingual Next.js application includes a public catalog, book details, an integrated PDF reader, and workspaces for students, teachers and administrators. The source includes the Supabase Auth, PostgreSQL and private Storage integration, database migrations, original demo materials, PWA assets and school operation guides.

Student features include navigation, search and filters, favorites, bookmarks, last-page resume, reading history and course assignments. Teachers can assign books to their classes and review scoped progress. Administrators can edit metadata, verify uploads, preview and publish books, manage people and courses, grant or revoke access, publish notices and review database-derived activity.

The loopback demo uses fictional accounts, original artwork and a four-page original PDF. It resets when its server process restarts. Webpack is selected for local commands because the Windows sandbox blocked the junction creation required by Turbopack.

## Build and static checks

- `npm run lint` and `npm run typecheck` completed successfully.
- `npm run build` completed successfully with Next.js 16.5.0 and Node 22.23.4.
- `npm audit --omit=dev` returned zero known production dependency advisories after updating the image-validation dependency.

## Unit and database checks

`npm test` passed 11 checks. The PostgreSQL integration harness applied all four migrations and exercised role changes, metadata boundaries, private Storage policies, explicit and course-scoped grants, expiry, suspension, progress, bookmark bounds, upload attachment and auditing.

## Browser checks

Five Chromium tests passed against the production build. These covered English and Khmer display, search and filters, desktop/tablet/mobile widths, independent sign-in and resume, PDF drawing and text search, teacher scoping, private offline behavior, invalid and valid uploads, publication, access grants and revocation, and suspension. Desktop, tablet, mobile and Khmer homepage screenshots and all four rendered pages of the original PDF were inspected.

## Connected verification

The browser suite skipped one test that requires a connected Supabase instance. The local PostgreSQL harness emulates the Auth and Storage schemas. It leaves real Supabase email/password login, invitation and reset delivery, authenticated Storage delivery and Vercel deployment for staging verification. Docker/Supabase CLI and school connection credentials were unavailable during this work.

Follow [setup](SETUP_GUIDE.md), [deployment](DEPLOYMENT.md), and [connected testing](TESTING.md) to complete staging. Physical iPhone and low-cost Android testing, large textbook trials and OCR remain open. The [task list](TASKS.md) records these and future improvements.
