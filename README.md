# New Life Bible School Digital Library

**Read. Learn. Grow. Serve.**  
អាន • រៀន • រីកចម្រើន • បម្រើ

A bilingual textbook library for New Life Bible School, built with Next.js, TypeScript, Supabase and PDF.js. The site includes a public catalog, an authenticated reader and workspaces for students, teachers and administrators.

## Start the local demo

Use Node 22.22 or newer and npm.

```powershell
npm ci
$env:NLBS_DEMO='1'
$env:APP_ORIGIN='http://127.0.0.1:3000'
npm run dev -- --hostname 127.0.0.1
```

Open [the local library](http://127.0.0.1:3000) and choose a fictional role from **Student Login**. The demo keeps its edits in memory until the process restarts. All sample books use the same four-page original demonstration PDF until an administrator uploads a replacement. The upload limit is 12 MiB per file in the demo.

The loopback catalog loads imports when `NLBS_LOCAL_LIBRARY_DIR` points to a local catalog directory. This workspace uses the private, gitignored `.local-library` directory. Each imported book has a `book.pdf` and `cover.jpg` in its slug directory and a metadata record in `books.json`.

## Connect school services

Follow the [setup guide](docs/SETUP_GUIDE.md) to configure Supabase, apply migrations, enable invitation and reset links, and provision the first administrator. The connected app stores reading progress and permissions in PostgreSQL and keeps PDF bytes in private Storage. Keep `NLBS_DEMO` unset in school environments.

## Project guides

- [Architecture](docs/ARCHITECTURE.md) and [database schema](docs/DATABASE_SCHEMA.md)
- [Security and data handling](docs/SECURITY.md)
- [Administration](docs/ADMIN_GUIDE.md) and [student reader](docs/STUDENT_GUIDE.md)
- [Deployment and recovery](DEPLOYMENT.md)
- [Implementation report](docs/IMPLEMENTATION_REPORT.md), [verification](docs/TESTING.md), [release history](docs/CHANGELOG.md) and [remaining work](docs/TASKS.md)
