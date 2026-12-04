# Database schema

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : owns
  ROLES ||--o{ PROFILES : defines
  BOOKS ||--o{ BOOK_CATEGORIES : tagged
  CATEGORIES ||--o{ BOOK_CATEGORIES : groups
  ACADEMIC_YEARS ||--o{ SEMESTERS : contains
  SEMESTERS o|--o{ CLASSES : schedules
  COURSES ||--o{ CLASSES : groups
  CLASSES ||--o{ ENROLLMENTS : enrolls
  CLASSES ||--o{ TEACHER_ASSIGNMENTS : staffs
  PROFILES ||--o{ ENROLLMENTS : student
  PROFILES ||--o{ TEACHER_ASSIGNMENTS : teacher
  COURSES ||--o{ COURSE_BOOKS : assigns
  CLASSES o|--o{ COURSE_BOOKS : limits
  BOOKS ||--o{ COURSE_BOOKS : includes
  PROFILES ||--o{ BOOK_PERMISSIONS : receives
  BOOKS ||--o{ BOOK_PERMISSIONS : grants
  PROFILES ||--o{ FAVORITES : saves
  BOOKS ||--o{ FAVORITES : saved
  PROFILES ||--o{ BOOKMARKS : marks
  BOOKS ||--o{ BOOKMARKS : marked
  PROFILES ||--o{ READING_PROGRESS : tracks
  BOOKS ||--o{ READING_PROGRESS : read
  PROFILES ||--o{ READING_SESSIONS : opens
  BOOKS ||--o{ READING_SESSIONS : opened
  ANNOUNCEMENTS ||--o{ NOTIFICATIONS : delivers
  PROFILES ||--o{ NOTIFICATIONS : receives
  PROFILES o|--o{ AUDIT_LOGS : actor
  BOOKS ||--o{ PENDING_UPLOADS : prepares
```

- `books` contains bilingual title and description, publication information, type of access, status, cover and PDF object paths, page count and outline, introduction to the catalog, visibility and publication timestamps. Public roles receive only approved metadata columns.
- `profiles` is keyed by the Auth UUID. The Auth trigger always creates a student. The active-role helper checks verification and suspension.
- `book_permissions` grants individual access with optional expiry. `course_books` grants access to enrolled students and assigned teachers, with an optional class scope.
- `reading_progress` records current and furthest page per user and book. `reading_sessions` records deduplicated starts for aggregate counts. Favorites, bookmarks and notifications are scoped to their owners.
- `pending_uploads` records one file and one uploader per staging request. `audit_logs` captures administrative changes. `platform_settings` holds contact and download policy. `rate_limits` stores server-only request counters.

The migrations add foreign keys, unique and check constraints, timestamp triggers, and indexes for published catalog, enrollment, permissions and reading queries. The complete RLS and GRANT configuration is in the migrations. The private storage policies apply even when another permissive Storage policy exists.
