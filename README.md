# rossmckenzie.dev

Use Hugo **Extended 0.129.0** as pinned in .github/workflows/deploy.yml. Initialise the theme with `git submodule update --init --recursive`. Run `hugo server` for local preview.

Build with `hugo --minify --environment production --destination "$(mktemp -d)"`. The tracked public directory includes historical theme examples. Only a fresh build represents the site. Leave generated files out of commits.
