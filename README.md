# Imposter

A pass-the-phone party game. Everyone sees the secret word except the imposter, who only sees which set it came from.

Plain HTML, CSS and JavaScript on Cloudflare Pages, with no build step.

| Path | What it is |
| --- | --- |
| `public/app.js` | The game: setup, dealing, talking, result, saving |
| `public/words.js` | Built-in word sets |
| `public/sw.js` | Offline support |
| `functions/api/generate-set.js` | Makes AI word sets with Gemini |

## Cloudflare settings

- Build output directory: `public`
- `GEMINI_API_KEY` (secret): needed for AI sets
- `GEMINI_MODEL` (optional): a Gemini model to try before the defaults

## Run it locally

    npx wrangler pages dev public

Put `GEMINI_API_KEY=...` in `.dev.vars` to try AI sets.

## Saving

Players, sets, settings and the round in progress are kept in `localStorage` under `imposter-save`, on that phone only.
