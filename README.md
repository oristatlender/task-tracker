# Tasks

A simple Kanban board for projects and tasks. Drag cards between **Backlog**, **Not Started**, **In Progress** and **Completed**, and group related tasks under a **project** (like stories under an epic).

Each task has a title, a formatted description (bold, italic, bullet and numbered lists), status, project, priority, due date, stakeholders, tags, a checklist, links, images (drop, pick, or paste a screenshot) and a timestamped comment log.

- Each column is sorted by priority (Urgent at the top). Dragging reorders cards within the same priority.
- Projects have an emoji; colours belong to statuses.
- Stakeholder names on tasks roll up into a list at the top of the project view (click a name to filter). They're for your records only; nobody is notified.

Handy extras:
- Press **N** anywhere to add a task.
- Click **+** on a column, or **Add task** at its bottom, to type titles quickly. Enter adds another, Escape stops.
- Search filters by title, description and tags.
- **⋯** menu (top left) has dark mode, download backup, and restore from backup.

---

## How it's built (plain English)

| Piece | What it is | Why |
| --- | --- | --- |
| **React** | The library that draws the screen and updates it when data changes. | The most common way to build web apps; huge ecosystem. |
| **Vite** | The tool that runs the app on your computer while developing, and packages it for the web. | Fast, simple, and Vercel knows how to deploy it with zero config. |
| **Tailwind CSS** | Styling written as short class names right on each element (e.g. `rounded-lg`). | Same approach shadcn uses, so it's easy to borrow their look. |
| **shadcn-style components** | Buttons, inputs, dialogs in `src/components/ui/`. | Clean, neutral look. All colours live in `src/index.css`, so restyling is easy. |
| **dnd-kit** | The drag-and-drop library. | Smooth, accessible (works with the keyboard too). |
| **Motion** | Small animations (cards fading in, sidebar sliding on mobile). | Easy to tune later, and plays well with React Bits / 21st.dev components. |

### Where your data is saved

The app has two "storage backends" and picks one automatically:

1. **Browser storage (default, no setup).** Data is saved in your browser's built-in database (IndexedDB). It survives refreshes and restarts, but lives only in that one browser on that one computer. Clearing browser data erases it.
2. **Supabase (recommended once deployed).** A free hosted database. Your board is stored online, so it's the same on your work laptop, phone and home computer. You sign in with an email and password so nobody else can see it.

If Supabase settings are present, the app uses Supabase. Otherwise it uses browser storage. You can move data between them with **Download backup** and **Restore from backup**.

---

## Setting up Supabase (about 10 minutes, one time)

1. **Create a free account** at [supabase.com](https://supabase.com) and click **New project**. Pick any name and a strong database password (save it in your password manager; you won't need it day-to-day). Choose the region closest to you. Wait a minute while it sets up.
2. **Create the tables.** In the left sidebar open **SQL Editor** → **New query**. Copy everything from [`supabase/schema.sql`](supabase/schema.sql) in this repo, paste it in, and click **Run**. You should see "Success. No rows returned".
3. **Create your login.** Go to **Authentication** → **Users** → **Add user** → **Create new user**. Enter your email and a password, and tick **Auto Confirm User**.
4. **Turn off public sign-ups** so strangers can't make accounts: **Authentication** → **Sign In / Providers** → turn off **Allow new users to sign up**.
5. **Copy your two keys.** Go to **Project Settings** → **API** (or the **Connect** button at the top). Copy the **Project URL** and the **publishable** key (older projects call it the **anon public** key; either works). The anon key is safe to put in a website; the security rules from step 2 are what protect your data.
6. **Give them to the app:**
   - **On Vercel:** Project → **Settings** → **Environment Variables**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then redeploy.
   - **On your computer (optional):** copy `.env.example` to `.env.local` and paste the values in.

---

### Updating an existing database

When a new version adds database fields, there's a small script in `supabase/migrations/`. Paste it into the SQL Editor and click Run, the same way as the setup script. They're safe to run more than once.

---

## Running it on your computer (optional)

You need [Node.js](https://nodejs.org) installed (the LTS version). Then in a terminal, inside this folder:

```bash
npm install     # downloads the libraries the app uses (one time)
npm run dev     # starts the app; open the link it prints (usually http://localhost:5173)
```

`npm run build` creates the production version in a `dist/` folder. Vercel runs this for you.

## Deploying to Vercel

1. Sign in at [vercel.com](https://vercel.com) with GitHub.
2. **Add New → Project**, pick this repo, and click **Deploy**. Vercel detects Vite automatically.
3. Add the two Supabase environment variables (step 6 above) and redeploy.

## Where things live

```
src/
  App.tsx                 chooses browser vs Supabase storage, shows sign-in if needed
  components/
    Workspace.tsx         main screen: sidebar + header + board
    Board.tsx             the Kanban columns and drag-and-drop
    TaskCard.tsx          a card on the board
    TaskDialog.tsx        the full task view (description, checklist, links, images…)
    Sidebar.tsx           project list and settings menu
    ProjectDialog.tsx     create / edit a project
    ui/                   shadcn-style building blocks
  state/store.tsx         all the actions (create, move, update, delete)
  lib/storage/            the two storage backends
  lib/types.ts            what a Task and a Project contain
supabase/schema.sql       database setup script
```

## AI estimates (optional, off by default)

When switched on (sidebar ⋯ menu → **AI estimates**), saving a task with a blank effort or priority asks
Claude Haiku for a guess. Guesses show faded with a `~` (like `~M`); one click confirms one, and anything
you set yourself always wins. With the switch off, the app makes no AI calls.

The Anthropic API key lives only on Supabase, in the `estimate-task` Edge Function
(`supabase/functions/estimate-task/index.ts`). The browser never sees it. That function requires sign-in,
only reads tasks you own, skips tasks whose text hasn't changed, and enforces per-person and overall
daily limits (see the comment at the top of the file). Setup: run `supabase/migrations/004_ai_estimates.sql`,
deploy the function, and add an `ANTHROPIC_API_KEY` secret. Removing that secret switches the feature off
for everyone.
