# rossmckenzie.dev

Use Hugo **Extended 0.129.0** as pinned in .github/workflows/deploy.yml. Initialise the theme with `git submodule update --init --recursive`. Run `hugo server` for local preview.

Build with `hugo --minify --environment production --destination "$(mktemp -d)"`. The tracked public directory includes historical theme examples. Only a fresh build represents the site. Leave generated files out of commits.

Edit the introduction in content/_index.md and contact URLs in data/menu.toml. The homepage takes up to three featured projects and the latest three notes by date.

Create a case study with `hugo new content projects/name.md`. Use Building, Live, Experiment or Archived. The description doubles as the overview. Set lastmod on updates, featured for selection and cover (a static image path) with cover_alt if needed. Add further screenshots as Markdown images. Set draft to false to publish.

## Field Notes

Start a draft with one of these commands.

```sh
hugo new content --kind technical posts/my-article.md
hugo new content --kind build-log posts/my-build.md
hugo new content --kind retrospective posts/my-review.md
```

Preview with `hugo server -D`. Write a short description and choose a category from Engineering, Building in public, Indie hacking, Experiments or Learning. Use tags for common topics. Related notes use shared tags and categories. Use H2 and H3 headings for the contents list, automatic at 600 words. Set toc to true or false to override it. Keep filenames stable to preserve URLs. Set draft to false when ready.

Run `python3 scripts/check.py` from the repository root to verify the Hugo version, production build, internal links, fragments and notes feed. No Python packages are required.

## Layouts

The theme supplies a posts-specific base template. Keep both local base overrides so every route uses the shared page-start and page-end partials. Fieldnotes colours, spacing and type are defined in assets/css/main.scss. Use paper and ink for surfaces and text, muted for metadata, link for actions, mark for accents and focus, and rule for separators. Check both palettes at 320px and desktop widths.

## Personal pages

Edit content/about.md for the profile and content/uses.md for tools and workflows. Keep personal details limited to information intended for publication.

Update content/now.md in one place. Its description also appears under Currently Exploring on the homepage. Change lastmod (YYYY-MM-DD) when updating the page and leave show_updated enabled. These pages live outside the posts section so they stay out of the Field Notes archive and feed.

## Lab

Run `hugo new content lab/name.md` and preview with `hugo server -D`. Each file creates a landing page at /lab/name/ and appears on /lab/ once published. Set draft to false when ready.

- Use title for the product name and description for the benefit. Add problem, hypothesis and a project status (Building, Live, Experiment or Archived).
- Date controls publication order. Set started separately to the actual start date (YYYY-MM-DD) if known.
- Set live to a working demo or product URL and cta to its link text. Set waitlist only to a working hosted signup page.
- For a screenshot in static/images, use preview = "/images/example.webp" and supply descriptive preview_alt.
- Add Markdown for progress notes and fill findings and outcomes when available. Empty optional fields stay hidden.

To retire a page, remove links to it (including any in content/now.md) and its Markdown file, then run the link checker.

## Search and sharing

Give each page a distinct title and description. The title also supplies the text for the 1200 × 630 sharing card. Hugo generates cards from assets/images/fieldnotes.png during the build. Keep the Fieldnotes artwork on the right and leave the left side clear for the title.

The homepage and About share one Person identity. Field Notes use BlogPosting with date and lastmod. Run `python3 scripts/check.py` to check the production metadata, internal links, sitemap, robots directive and RSS feeds. The web server must serve 404.html with HTTP status 404 for unknown paths.
