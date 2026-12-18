# rossmckenzie.dev

Use Hugo **Extended 0.129.0** as pinned in .github/workflows/deploy.yml. Run `hugo server` for local preview.

Build with `hugo --minify --environment production --destination "$(mktemp -d)"`. Generated output and caches are ignored by Git.

Edit the introduction in content/_index.md and contact URLs in data/menu.toml. The homepage takes up to three featured case studies.

To add a standalone app, put its files in `static/apps/<slug>/` with an `index.html` entry point. Add a matching `[[params.apps]]` entry in `content/apps/_index.md`. Reserve that slug for the app so a Hugo case study cannot overwrite it.

Create a case study with `hugo new content apps/name.md`. Use Building, Live, Experiment or Archived. The description doubles as the overview. Set lastmod on updates, featured for selection and cover (a static image path) with cover_alt if needed. Add further screenshots as Markdown images. Set draft to false to publish.

## Search and sharing

Give each page a distinct title and description. The title also supplies the text for the 1200 × 630 sharing card. Hugo generates cards from assets/images/fieldnotes.png during the build. Keep the Fieldnotes artwork on the right and leave the left side clear for the title.

The homepage and About share one Person identity. Run `python3 scripts/check.py` to check the production metadata, internal links and sitemap. The web server must serve 404.html with HTTP status 404 for unknown paths.

## Typography

Use the system monospace stack (`--mono`) for headings, navigation, body text, controls and numbers across the site and apps. Keep the stack in `assets/css/main.scss` and `static/apps/shared.css` in sync so standalone apps work without a font download.

Use weight and size to distinguish headings. Keep tighter letter spacing for large titles and leave body text at normal spacing. Keep flashcard prompts and answers in serif type for reading Greek and English.

## App design language

The apps use the site's Edinburgh colours. Keep the workspace quiet so the task or study prompt draws the eye. Load `../theme.js` and `../shared.css` in the head before app styles. The script reads the site's saved day or night setting. Keep these shared files alongside the app directories when hosting separately.

- Use a centred `.wrap` with a 900px maximum. Set `--width` to 680px for a single reading column. Put the Apps link on the left of the header and the frequent action or setting on the right.
- Pair the app name in `h1.masthead` with a simple outline SVG on a 32-unit grid.
- Use navy and cream for the canvas and text. Reserve the apricot or rust accent for navigation, progress and the main action (`button.primary`). Pair urgent colours with explicit labels such as “Overdue by”.
- Space related controls 8px apart, pad panels by 16–24px and separate sections by 24–40px. Use 8px corners on controls and 12px on panels. Keep focus outlines visible and check both themes at 320px wide.
