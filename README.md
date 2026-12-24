# Write Concise

A tool to help you write better by writing less: [writeconcise.com](https://www.writeconcise.com/)

Built with Svelte 5, TypeScript, Vite and [ProseMirror](https://prosemirror.net/). Needs Node 22.13 or later.

## Commands

```
npm install
npm run dev      # http://localhost:8080
npm run build    # production build in dist/
npm test         # browser and unit tests (first run: npx playwright install chromium webkit)
npm run lint
npm run check    # types
```

## How it fits together

- `src/lib/analysis.ts` finds things in the plain text (keywords, long sentences, passive voice and so on) and returns character ranges.
- `src/lib/editor.ts` is the editor. It holds plain text only and draws those ranges as highlights on the text itself.
- `src/lib/keywords.svelte.ts` and `src/lib/checks.svelte.ts` hold what's remembered between visits, in `localStorage`.
- `src/components/` is the page: the editor and the four sidebar sections.

Events go to PostHog through `track()` in `src/lib/analytics.ts`, except on `localhost:8080`. Never send what people write; long keywords are only tracked as a length.
