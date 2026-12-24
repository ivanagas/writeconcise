# Write Concise

A tool to help you write better by writing less: [writeconcise.com](https://www.writeconcise.com/)

Built with Svelte 5, TypeScript, Vite and [ProseMirror](https://prosemirror.net/). Accounts use [Better Auth](https://better-auth.com/) and Postgres on Neon, in one Vercel function. Needs Node 22.13 or later.

## Commands

```
npm install
npm run dev      # http://localhost:8080
npm run build    # production build in dist/
npm test         # browser and unit tests (first run: npx playwright install chromium webkit)
npm run lint
npm run check    # types
npm run migrate  # bring the database in DATABASE_URL up to date
```

## Accounts

The app works without a database; sign-in is just left out. To run it with accounts, put these in `.env.local`, then run `npm run migrate` with the same `DATABASE_URL`:

```
DATABASE_URL=postgres://...
BETTER_AUTH_SECRET=...   # openssl rand -base64 32
RESEND_API_KEY=...       # optional here: without it, sign-in codes are printed in the terminal
```

On Vercel all three are needed, and each deployment runs new migrations from `migrations/` first. Production and Preview have separate databases.

The account tests need a Postgres database they can fill with test data. Without one they are left out:

```
TEST_DATABASE_URL=postgres://localhost/writeconcise_test npm test
```

## AI suggestions

"Shorten with AI" is left out until accounts are on and `ANTHROPIC_API_KEY` is set when the site is built. Each account gets a few free tries, and all accounts together get 50 a day, which `AI_DAILY_LIMIT` changes. Each try is a row in `ai_runs`, with the tokens it used and none of the text.

To work on it for free, run `node tests/ai.js` and put these in `.env.local`. It suggests cutting the word "basically":

```
ANTHROPIC_API_KEY=test
ANTHROPIC_BASE_URL=http://127.0.0.1:8098
```

## How it fits together

- `src/lib/analysis.ts` finds things in the plain text (keywords, long sentences, passive voice and so on) and returns character ranges.
- `src/lib/editor.ts` is the editor. It holds plain text only and draws those ranges as highlights on the text itself.
- `src/lib/keywords.svelte.ts` and `src/lib/checks.svelte.ts` hold what's remembered between visits, in `localStorage`.
- `src/lib/account.svelte.ts` and `src/lib/articles.svelte.ts` hold what's saved to an account. Articles save as you write; if one changed somewhere else, both versions are kept.
- `src/lib/suggestions.ts` ties each suggested cut to its sentence in the editor.
- `src/components/` is the page: the editor and the sidebar sections.
- `server/` is the API. Every query on saved work is in `server/store.ts` and filters by the signed-in user. Its imports need the `.js` ending, because Vercel doesn't bundle them. `server/ai.ts` holds the AI's instructions and model, and `server/runs.ts` the limits.

Events go to PostHog through `track()` in `src/lib/analytics.ts`, except on `localhost:8080`. Never send what people write; long keywords are only tracked as a length, and anything on the page that shows people's words, titles or email address has the `ph-no-capture` class. Session replays show the editor's text as asterisks.
