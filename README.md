This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Prayog demo

The demo keeps its data in the `prayog` schema of the database. The older tables in `public` are not used.

### Deploying

On the `demo` branch the demo is the live site, so no setting is needed to turn it on. Only two settings are needed:

| Name | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | The Supabase project |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Sign-in, data and file uploads |

The app calls database functions (`db/prayog/api.sql`) as the signed-in user. They check who may see and change what, and file uploads are allowed by the storage rules (`db/prayog/storage.sql`). No database address or secret key is needed to run it.

Registration uses Supabase sign-up. While "Confirm email" is on in the Supabase project, a new user must open the emailed link before signing in.

### Development: setting up a database

These two settings in `.env.local` are used only by the setup script, never by the app:

| Name | Purpose |
| --- | --- |
| `DATABASE_URL` | Direct or session-pooler address of the database |
| `DEMO_PASSWORD` | Password given to the demo accounts |

```bash
npm run db:prayog -- --check   # trial run, everything is undone
npm run db:prayog              # create the schema, load the demo data, install the functions
npm run db:prayog -- --api     # reinstall the functions and storage rules after editing them
```

Setup stops if the schema already exists, so it never overwrites data. Demo accounts are `applicant`, `farah`, `authority`, `approver`, `admin` and `super`, each `@prayog.demo`.
