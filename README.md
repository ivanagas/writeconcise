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
npm run build:extension  # the Chrome extension, in dist-extension/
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

## Chrome extension

`extension/` is a side panel with the same checks, settings and sign-in as the site. It uses the site's own components and `src/lib/analysis.ts`, so a rule changed there changes in both.

To try it, run `npm run build:extension`, open `chrome://extensions`, turn on Developer mode, choose **Load unpacked** and pick `dist-extension`. Then open a Google Doc, or click into a text box on any page, and click the Write Concise icon.

- **Google Docs** draws documents on a canvas, so its text can't be highlighted in place. The panel downloads the document as plain text, as File > Download does, and shows it with highlights. Google keeps the way to find text on the canvas for extensions it has approved.
- **Rich text boxes** on other pages are highlighted in place. **Plain ones** (`<textarea>`) are shown in the panel. `<input>` fields are never read.
- **Access**: Google Docs and writeconcise.com. Any other page can only be read after a click on the icon there.
- **Privacy**: text is checked in the browser and never sent anywhere. The extension has no PostHog.
- **Sign-in** uses the site's cookie, so signing in or out counts for both. The server trusts the extension's id in `server/auth.ts`. The Chrome Web Store may assign a different id; if so, change it there and the key in `extension/manifest.ts`.

Set `EXTENSION_SITE=http://localhost:8080` when building to use a local server.

## How it fits together

- `src/lib/analysis.ts` finds things in the plain text (keywords, long sentences, passive voice and so on) and returns character ranges.
- `src/lib/editor.ts` is the editor. It holds plain text only and draws those ranges as highlights on the text itself.
- `src/lib/keywords.svelte.ts` and `src/lib/checks.svelte.ts` hold what's remembered between visits, in `localStorage`.
- `src/lib/account.svelte.ts` and `src/lib/articles.svelte.ts` hold what's saved to an account. Articles save as you write; if one changed somewhere else, both versions are kept.
- `src/components/` is the page: the editor and the sidebar sections.
- `server/` is the API. Every query on saved work is in `server/store.ts` and filters by the signed-in user. Its imports need the `.js` ending, because Vercel doesn't bundle them.

Events go to PostHog through `track()` in `src/lib/analytics.ts`, except on `localhost:8080`. Never send what people write; long keywords are only tracked as a length, and anything on the page that shows people's words, titles or email address has the `ph-no-capture` class. Session replays show the editor's text as asterisks.
