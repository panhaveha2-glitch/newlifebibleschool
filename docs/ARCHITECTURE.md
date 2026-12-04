# Architecture

```mermaid
flowchart LR
  A[Browser and PDF.js] --> B[Next.js application]
  B --> C[Supabase Auth]
  B --> D[Postgres and RLS]
  B --> E[Private Supabase Storage]
  A -->|Signed write to a staging path| E
  E -->|Authorized range response| B
  B -->|Private no-store byte stream| A
```

The App Router serves localized pages. `next-intl` reads a locale cookie and passes messages to client components. The component library uses Tailwind, reusable Radix/shadcn-style buttons, Lucide icons and a reduced-motion-aware Framer Motion entrance.

The Khmer interface prefers the installed Krasar font and uses bundled Noto Khmer when Krasar is unavailable. Inter and Playfair Display are bundled for English. Serving Krasar to devices without a local copy requires licensed webfont files. [Krasar webfont licensing](https://anagatatype.com/typefaces/krasar)

- `src/app` contains page routes, Auth callbacks, protected document and cover routes, and the PWA manifest.
- `src/components` contains reusable catalog, reader, login and workspace interfaces.
- `src/lib` contains server-side permissions, catalog queries, validation, reading operations, administration, and local fixtures.
- `supabase/migrations` holds the canonical schema and authorization changes.
- `public` contains original placeholder covers, app icons, and the public offline shell. The PDF worker assets are copied from the installed PDF.js version.
- `fixtures` contains the original PDF served by the authorized demo endpoint.

Authentication uses Supabase Auth cookies. Proxy refreshes them. Server pages and mutations validate the session, then check profile status and roles. RLS scopes the data available to that user.

Administrators save book metadata and categories atomically. A file upload uses a short-lived signed write URL scoped to one private object. After the browser uploads it, the server checks the pending upload, validates the bytes, and atomically attaches the file to the book. PDF metadata is derived from the uploaded document. Students receive PDF bytes through a same-origin, authorization-checked endpoint. Browser requests include byte ranges and PDF.js renders a small window around the active page.

The service worker stores the offline page and one icon. Private API responses use `Cache-Control: private, no-store`. For future AI features, keep approved extraction and embeddings in private storage, evaluate effective access at retrieval time, cite actual document pages, and decline to answer when the source cannot substantiate a claim.
