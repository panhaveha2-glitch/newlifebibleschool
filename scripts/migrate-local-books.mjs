import {createClient} from '@supabase/supabase-js';
import {randomUUID} from 'node:crypto';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import {z} from 'zod';

const DOCUMENT_BUCKET = 'book-documents';
const COVER_BUCKET = 'book-covers';
const MAX_PDF = 100 * 1024 * 1024;
const FREE_PLAN_WARN_BYTES = 50 * 1024 * 1024;
const MAX_COVER = 5 * 1024 * 1024;

const uuid = z.uuid();
const slugSchema = z.string().min(1).max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const entrySchema = z.object({
  id: uuid,
  slug: slugSchema,
  title_en: z.string().trim().min(1).max(200),
  title_km: z.string().trim().min(1).max(200),
  author: z.string().trim().min(1).max(160),
  description_en: z.string().max(10000),
  description_km: z.string().max(10000),
  language: z.enum(['en', 'km', 'both']),
  total_pages: z.number().int().min(1).max(10000),
  publication_year: z.number().int().min(1400).max(2200).nullable(),
  publisher: z.string().max(160).nullable(),
  access_type: z.enum(['school', 'restricted']),
  allow_download: z.boolean(),
  public_metadata: z.boolean(),
  featured: z.boolean(),
  category_ids: z.array(uuid).max(14),
  added_at: z.iso.datetime(),
});
const manifestSchema = z.array(entrySchema);

function parseArgs(argv) {
  const options = {
    dir: process.env.NLBS_LOCAL_LIBRARY_DIR || '.local-library',
    execute: false,
    localOnly: false,
    updateExisting: false,
    uploadedBy: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--execute') options.execute = true;
    else if (arg === '--dry-run') options.execute = false;
    else if (arg === '--local-only') options.localOnly = true;
    else if (arg === '--update-existing') options.updateExisting = true;
    else if (arg === '--dir' && argv[i + 1]) options.dir = argv[++i];
    else if (arg === '--uploaded-by' && argv[i + 1]) options.uploadedBy = argv[++i];
    else if (arg === '--help' || arg === '-h') {
      console.log(`Usage: node [--env-file=.env.local] scripts/migrate-local-books.mjs [options]

Options:
  --dir <path>         Path to local library directory (default: .local-library)
  --dry-run            Validate local books and check Supabase state without writing (default)
  --local-only         Validate local books, PDFs, and covers without connecting to Supabase
  --execute            Upload validated PDFs/covers to private Storage and insert records
  --update-existing    Update books whose slug already exists (replaces files & metadata)
  --uploaded-by <uuid> Optional administrator profile UUID recorded in books.uploaded_by
`);
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (options.execute && options.localOnly) {
    throw new Error('Cannot combine --execute and --local-only.');
  }
  if (options.uploadedBy && !uuid.safeParse(options.uploadedBy).success) {
    throw new Error('--uploaded-by must be a valid UUID.');
  }
  return options;
}

function hasSignature(bytes, type) {
  const begins = (seq, at = 0) => seq.every((n, i) => bytes[at + i] === n);
  if (type === 'application/pdf') return begins([37, 80, 68, 70, 45]);
  if (type === 'image/jpeg') return begins([255, 216, 255]);
  if (type === 'image/png') return begins([137, 80, 78, 71, 13, 10, 26, 10]);
  if (type === 'image/webp') return begins([82, 73, 70, 70]) && begins([87, 69, 66, 80], 8);
  return false;
}

async function inspectPdf(bytes) {
  if (bytes.length < 1 || bytes.length > MAX_PDF || !hasSignature(bytes, 'application/pdf')) {
    throw new Error('Invalid PDF file signature or size.');
  }
  const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdf.getDocument({data: bytes.slice(), isEvalSupported: false, stopAtErrors: true, useSystemFonts: false});
  try {
    const doc = await task.promise;
    if (doc.numPages < 1 || doc.numPages > 10000) {
      throw new Error(`Unsupported page count: ${doc.numPages}`);
    }
    await Promise.all([doc.getPage(1), doc.getPage(doc.numPages)]);
    const contents = [];
    const outline = await doc.getOutline().catch(() => null);
    for (const item of outline?.slice(0, 100) ?? []) {
      if (!item.dest) continue;
      try {
        const dest = typeof item.dest === 'string' ? await doc.getDestination(item.dest) : item.dest;
        if (dest?.length) {
          const page = (typeof dest[0] === 'number' ? dest[0] : await doc.getPageIndex(dest[0])) + 1;
          if (page >= 1 && page <= doc.numPages) {
            contents.push({title: item.title.trim().slice(0, 200), page});
          }
        }
      } catch {
        // Ignore malformed outline destinations in otherwise valid PDFs.
      }
    }
    return {pages: doc.numPages, contents};
  } finally {
    await task.destroy();
  }
}

async function inspectCover(directory) {
  const candidates = [
    ['cover.jpg', 'jpg', 'image/jpeg'],
    ['cover.jpeg', 'jpg', 'image/jpeg'],
    ['cover.png', 'png', 'image/png'],
    ['cover.webp', 'webp', 'image/webp'],
  ];
  for (const [filename, ext, contentType] of candidates) {
    const full = path.join(directory, filename);
    if (!existsSync(full)) continue;
    const bytes = new Uint8Array(await readFile(full));
    if (bytes.length < 1 || bytes.length > MAX_COVER || !hasSignature(bytes, contentType)) {
      throw new Error(`Invalid cover image signature or size: ${full}`);
    }
    const info = await sharp(Buffer.from(bytes), {limitInputPixels: 36_000_000}).metadata();
    if (!info.width || !info.height || info.width * info.height > 36_000_000 || (info.pages ?? 1) > 1) {
      throw new Error(`Cover image failed dimension validation: ${full}`);
    }
    await sharp(Buffer.from(bytes), {limitInputPixels: 36_000_000}).stats();
    return {bytes, ext, contentType, width: info.width, height: info.height};
  }
  return null;
}

function formatMiB(bytes) {
  return (bytes / (1024 * 1024)).toFixed(2) + ' MiB';
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const root = path.resolve(options.dir);
  const manifestPath = path.join(root, 'books.json');
  const rawManifest = await readFile(manifestPath, 'utf8');
  const entries = manifestSchema.parse(JSON.parse(rawManifest));

  console.log(`Loaded ${entries.length} book(s) from ${manifestPath}`);
  const prepared = [];

  for (const entry of entries) {
    const dir = path.join(root, entry.slug);
    const pdfPath = path.join(dir, 'book.pdf');
    const pdfBytes = new Uint8Array(await readFile(pdfPath));
    const parsedPdf = await inspectPdf(pdfBytes);
    const cover = await inspectCover(dir);
    if (pdfBytes.length > FREE_PLAN_WARN_BYTES) {
      console.warn(`  [WARN] ${entry.slug}: PDF is ${formatMiB(pdfBytes.length)}, exceeding Supabase Free tier 50 MiB limit.`);
    }
    if (parsedPdf.pages !== entry.total_pages) {
      console.warn(`  [NOTE] ${entry.slug}: manifest total_pages=${entry.total_pages}, detected PDF pages=${parsedPdf.pages} (using detected count).`);
    }
    prepared.push({entry, pdfBytes, parsedPdf, cover});
    console.log(
      `  [OK] ${entry.slug} | ${parsedPdf.pages} pages | ${parsedPdf.contents.length} TOC entries | PDF ${formatMiB(pdfBytes.length)} | Cover ${cover ? `${cover.width}x${cover.height} ${cover.ext}` : 'none'}`
    );
  }

  if (options.localOnly) {
    console.log('\nLocal validation passed for all books. No cloud changes were made.');
    return;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serverKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_SECRET_KEY?.trim();
  if (!supabaseUrl || !serverKey) {
    throw new Error(
      'Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Set them in your environment (or pass --env-file=.env.production.local), or run with --local-only to validate files offline.'
    );
  }

  const db = createClient(supabaseUrl, serverKey, {auth: {persistSession: false, autoRefreshToken: false}});

  // Verify private storage buckets exist and are NOT public.
  const {data: buckets, error: bucketError} = await db.storage.listBuckets();
  if (bucketError) throw new Error(`Failed to list storage buckets: ${bucketError.message}`);
  for (const required of [DOCUMENT_BUCKET, COVER_BUCKET]) {
    const found = buckets.find(b => b.id === required);
    if (!found) throw new Error(`Missing required storage bucket '${required}'. Apply SQL migrations first.`);
    if (found.public) throw new Error(`Security halt: bucket '${required}' is PUBLIC. Set public=false before migrating.`);
  }
  console.log(`\nVerified private buckets: ${DOCUMENT_BUCKET}, ${COVER_BUCKET}`);

  // Verify categories exist.
  const {data: categories, error: catError} = await db.from('categories').select('id');
  if (catError) throw new Error(`Failed to query categories: ${catError.message}`);
  const validCategories = new Set((categories ?? []).map(c => c.id));
  for (const {entry} of prepared) {
    for (const cid of entry.category_ids) {
      if (!validCategories.has(cid)) {
        throw new Error(`Book '${entry.slug}' references unknown category ID '${cid}'. Apply migration 20261204000001_categories.sql first.`);
      }
    }
  }

  // Fetch existing books by slug.
  const {data: existingRows, error: existingError} = await db
    .from('books')
    .select('id,slug,pdf_path,cover_path')
    .in('slug', prepared.map(p => p.entry.slug));
  if (existingError) throw new Error(`Failed to inspect existing books: ${existingError.message}`);
  const existingBySlug = new Map((existingRows ?? []).map(row => [row.slug, row]));

  let created = 0;
  let updated = 0;
  let skipped = 0;

  for (const {entry, pdfBytes, parsedPdf, cover} of prepared) {
    const existing = existingBySlug.get(entry.slug);
    if (existing && !options.updateExisting) {
      console.log(`  [SKIP] ${entry.slug} already exists (id=${existing.id}). Pass --update-existing to replace.`);
      skipped++;
      continue;
    }

    const bookId = existing ? existing.id : entry.id;
    const pdfObject = `${bookId}/${randomUUID()}.pdf`;
    const coverObject = cover ? `${bookId}/${randomUUID()}.${cover.ext}` : null;

    if (!options.execute) {
      console.log(
        `  [DRY-RUN] Would ${existing ? 'UPDATE' : 'INSERT'} ${entry.slug} (id=${bookId}) -> ${DOCUMENT_BUCKET}/${pdfObject}${coverObject ? ` & ${COVER_BUCKET}/${coverObject}` : ''}`
      );
      if (existing) updated++;
      else created++;
      continue;
    }

    const uploadedObjects = [];
    try {
      const pdfUpload = await db.storage.from(DOCUMENT_BUCKET).upload(pdfObject, pdfBytes, {
        contentType: 'application/pdf',
        upsert: false,
      });
      if (pdfUpload.error) throw new Error(`PDF upload failed for ${entry.slug}: ${pdfUpload.error.message}`);
      uploadedObjects.push({bucket: DOCUMENT_BUCKET, path: pdfObject});

      if (cover && coverObject) {
        const coverUpload = await db.storage.from(COVER_BUCKET).upload(coverObject, cover.bytes, {
          contentType: cover.contentType,
          upsert: false,
        });
        if (coverUpload.error) throw new Error(`Cover upload failed for ${entry.slug}: ${coverUpload.error.message}`);
        uploadedObjects.push({bucket: COVER_BUCKET, path: coverObject});
      }

      const now = new Date().toISOString();
      const record = {
        slug: entry.slug,
        title_en: entry.title_en,
        title_km: entry.title_km,
        author: entry.author,
        description_en: entry.description_en,
        description_km: entry.description_km,
        language: entry.language,
        total_pages: parsedPdf.pages,
        publication_year: entry.publication_year,
        publisher: entry.publisher,
        access_type: entry.access_type,
        allow_download: entry.allow_download,
        public_metadata: entry.public_metadata,
        featured: entry.featured,
        status: 'published',
        pdf_path: pdfObject,
        cover_path: coverObject ?? existing?.cover_path ?? null,
        contents: parsedPdf.contents,
        pdf_uploaded_at: now,
        published_at: entry.added_at || now,
        ...(options.uploadedBy ? {uploaded_by: options.uploadedBy} : {}),
      };

      if (existing) {
        const res = await db.from('books').update(record).eq('id', bookId);
        if (res.error) throw new Error(`DB update failed for ${entry.slug}: ${res.error.message}`);
      } else {
        const res = await db.from('books').insert({id: bookId, created_at: entry.added_at || now, ...record});
        if (res.error) throw new Error(`DB insert failed for ${entry.slug}: ${res.error.message}`);
      }

      // Sync book_categories.
      const uniqueCategories = [...new Set(entry.category_ids)];
      const delCat = await db.from('book_categories').delete().eq('book_id', bookId);
      if (delCat.error) throw new Error(`Failed clearing categories for ${entry.slug}: ${delCat.error.message}`);
      if (uniqueCategories.length) {
        const insCat = await db
          .from('book_categories')
          .insert(uniqueCategories.map(category_id => ({book_id: bookId, category_id})));
        if (insCat.error) throw new Error(`Failed linking categories for ${entry.slug}: ${insCat.error.message}`);
      }

      // Remove superseded files on update.
      if (existing?.pdf_path && existing.pdf_path !== pdfObject) {
        await db.storage.from(DOCUMENT_BUCKET).remove([existing.pdf_path]);
      }
      if (coverObject && existing?.cover_path && existing.cover_path !== coverObject) {
        await db.storage.from(COVER_BUCKET).remove([existing.cover_path]);
      }

      console.log(`  [MIGRATED] ${entry.slug} (id=${bookId})`);
      if (existing) updated++;
      else created++;
    } catch (error) {
      // Roll back newly uploaded objects if database write failed.
      for (const item of uploadedObjects) {
        await db.storage.from(item.bucket).remove([item.path]).catch(() => {});
      }
      throw error;
    }
  }

  console.log(
    `\nSummary (${options.execute ? 'EXECUTED' : 'DRY-RUN'}): created=${created}, updated=${updated}, skipped=${skipped}`
  );
  if (!options.execute) {
    console.log('Re-run with --execute after approving the target Supabase project to apply these changes.');
  }
}

main().catch(error => {
  console.error('\nMigration error:', error instanceof Error ? error.message : error);
  process.exit(1);
});
