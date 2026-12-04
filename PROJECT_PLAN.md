# Implementation plan

1. Establish the Next.js project, design tokens, English and Khmer messages, and original demonstration content.
2. Create Supabase migrations for identity, catalog, enrollment, access, reading data, storage and audit trails.
3. Build the homepage, catalog, book details and protected PDF reader. Tie access to the database and stream byte ranges.
4. Implement invitation-based access, student and staff workspaces, book publishing, assignments and reading state.
5. Add installability and a public offline shell. Document setup, operations, deployment and acceptance testing.
6. Run tests in the local demo and on a disposable Supabase stack when available. Record the exact verification results in TESTING.md.

Phase 3 remains a future design. Any document retrieval for AI must use the same live permissions as the reader.
