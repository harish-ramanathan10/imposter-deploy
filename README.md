# Imposter

A pass-the-phone party game. Everyone sees the secret word except the imposter, who only sees which set it came from.

Plain HTML, CSS and JavaScript on Cloudflare Pages, with no build step.

| Path | What it is |
| --- | --- |
| `public/app.js` | The game: setup, dealing, talking, result, saving |
| `public/styles.css` | Layout, and the Minimal style |
| `public/themes/` | The Playful, Balanced and Modern styles |
| `public/glass.js` | Bends the background through the Modern style's glass |
| `public/words.js` | Built-in word sets |
| `public/sw.js` | Offline support |
| `functions/api/generate-set.js` | Makes AI word sets with Gemini |

## Styles

Players choose Playful, Balanced, Minimal or Modern in Settings, each in dark or light. All four share the same page and wording; a style only changes CSS. To add one, create a file in `public/themes/`, link it in `index.html`, add a button to the picker there, and add its name to `STYLES` in `app.js`, the check in the `index.html` head script, and `SHELL` in `sw.js`.

## Cloudflare settings

- Build output directory: `public`
- `GEMINI_API_KEY` (secret): needed for AI sets
- `GEMINI_MODEL` (optional): a Gemini model to try before the defaults

## Run it locally

    npx wrangler pages dev public

Put `GEMINI_API_KEY=...` in `.dev.vars` to try AI sets.

## Saving

Players, sets, settings and the round in progress are kept in `localStorage` under `imposter-save`, on that phone only.
