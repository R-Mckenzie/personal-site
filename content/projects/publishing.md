+++
title = "Publishing rossmckenzie.dev"
date = 2026-12-16
status = "Live"
featured = false
description = "I automated deployment from GitHub so I can publish updates to this Hugo site with a push."
technologies = ["Hugo", "GitHub Actions", "rsync"]
repository = "https://github.com/R-Mckenzie/personal-site"
+++

The [deployment workflow](https://github.com/R-Mckenzie/personal-site/blob/main/.github/workflows/deploy.yml) builds the site in a temporary directory. Pull requests run the build. Only runs on the main branch outside pull requests can copy the result to Vultr.
