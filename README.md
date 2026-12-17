# rossmckenzie.dev

Use Hugo **Extended 0.129.0** as pinned in .github/workflows/deploy.yml. Run `hugo server` for local preview.

Build with `hugo --minify --environment production --destination "$(mktemp -d)"`. Generated output and caches are ignored by Git.

Edit the introduction in content/_index.md and contact URLs in data/menu.toml. The homepage takes up to three featured case studies.

To add a standalone app, put its files in `static/apps/<slug>/` with an `index.html` entry point. Add a matching `[[params.apps]]` entry in `content/apps/_index.md`. Reserve that slug for the app so a Hugo case study cannot overwrite it.

Create a case study with `hugo new content apps/name.md`. Use Building, Live, Experiment or Archived. The description doubles as the overview. Set lastmod on updates, featured for selection and cover (a static image path) with cover_alt if needed. Add further screenshots as Markdown images. Set draft to false to publish.

## Search and sharing

Give each page a distinct title and description. The title also supplies the text for the 1200 × 630 sharing card. Hugo generates cards from assets/images/fieldnotes.png during the build. Keep the Fieldnotes artwork on the right and leave the left side clear for the title.

The homepage and About share one Person identity. Run `python3 scripts/check.py` to check the production metadata, internal links and sitemap. The web server must serve 404.html with HTTP status 404 for unknown paths.
