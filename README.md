# rossmckenzie.dev

Use Hugo **Extended 0.129.0** as pinned in .github/workflows/deploy.yml. Initialise the theme with `git submodule update --init --recursive`. Run `hugo server` for local preview.

Build with `hugo --minify --environment production --destination "$(mktemp -d)"`. The tracked public directory includes historical theme examples. Only a fresh build represents the site. Leave generated files out of commits.

Edit the introduction and current interests in content/_index.md and contact URLs in data/menu.toml. The homepage takes up to three featured projects and the latest three notes by date.

Create a case study with `hugo new content projects/name.md`. Use Building, Live, Experiment or Archived. The description doubles as the overview. Set lastmod on updates, featured for selection and cover (a static image path) with cover_alt if needed. Add further screenshots as Markdown images. Set draft to false to publish.
