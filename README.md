# SIRAVIS EDU 2.0

Premium Sri Lankan student and teacher learning community. This upgrade preserves the existing Notes, Questions & Answers, and Video feed while adding account-based access, safer publishing, image attachments for questions and answers, and an admin image-review queue.

## What's included

- Premium responsive dark/light interface.
- Student and teacher registration/login using signed, HttpOnly session cookies.
- Admin role assigned only to the configured `ADMIN_EMAIL` address.
- Existing notes, questions, answers, videos, search, sorting, and helpful votes retained.
- Question and answer image attachments (JPG/PNG/WebP, 5 MB UI limit) with preview.
- Signed Cloudinary uploads; images are not stored in the Neon database.
- OpenAI image safety screening when configured; all uploaded images remain pending until an admin approves them.
- Admin review queue to approve/reject image-bearing questions and answers.
- Server-side input validation, same-origin checks, rate limits, parameterized SQL, unique user votes, and safer response headers.
- Corrected Vercel rewrite to serve the root `index.html` file.

## Before deploying

1. Back up the existing Neon database.
2. Run `migrations/001_siravis_edu_v2.sql` against the existing database.
3. Add the environment variables below in Vercel Project Settings → Environment Variables.
4. Configure Cloudinary to allow only JPG, PNG, and WebP images. Set a maximum upload size of 5 MB in the Cloudinary upload preset/account controls as an additional server-side safeguard.
5. Deploy to Vercel.
6. Register an account using the email configured as `ADMIN_EMAIL`. If that email already has an account, promote it once using the SQL below.

## Environment variables

- `DATABASE_URL` — existing Neon connection string.
- `SESSION_SECRET` — random secret, minimum 32 characters. Generate a long random value; never commit it.
- `ADMIN_EMAIL` — email address that receives the admin role when registering.
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` — required for image uploads.
- `OPENAI_API_KEY` — recommended for automatic image safety screening. Without it, images are held for manual admin review; they are not auto-approved.

Promote an existing account to admin (replace the email):

```sql
UPDATE users SET role = 'admin' WHERE email = 'admin@example.com';
```

## Important launch notes

- This is an upgraded codebase, not a live deployment. Database migration and provider environment variables must be configured before the new APIs can work.
- Image upload requires Cloudinary credentials. Image moderation uses OpenAI's moderation endpoint when `OPENAI_API_KEY` is configured. The admin must still check educational relevance and approve each image.
- The current authentication release does not include email verification, password reset, or account recovery. Add those before broad public growth or paid accounts.
- Existing public read access to notes/videos remains. Creating content, answering, voting, and moderation now require an account as appropriate.
- Cloudinary should enforce allowed formats and maximum file size in its upload settings too; browser-side checks are not a security boundary.
- Test the migration on a database copy before production. Existing database schema details may differ from the assumptions in this migration.

## Local development

```bash
npm install
npm run dev
```

Set the environment variables in your local Vercel-compatible environment. This project uses Vercel-style serverless API handlers; `vercel dev` is recommended for local API testing.
