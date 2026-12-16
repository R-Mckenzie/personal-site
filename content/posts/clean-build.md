+++
title = "Which files will Hugo actually publish?"
date = 2026-12-16T09:30:00Z
description = "Why this site builds into a fresh directory before deploying to Vultr."
categories = ["Building in public"]
tags = ["Hugo", "Publishing"]
+++

Open the [public directory](https://github.com/R-Mckenzie/personal-site/tree/4c9b0e7/public/posts) in this site’s repository and you’ll find generated pages for Markdown tests and sample posts. At that revision, the site’s own content directory contained just the homepage.

## Start with an empty directory

To see what a particular revision produces, give Hugo a new destination.

```bash
output=$(mktemp -d)
hugo --minify --environment production --destination "$output"
find "$output/posts" -name '*.html'
```

At revision `4c9b0e7`, the only HTML file under posts was the archive. The theme supplies draft examples, and a production build leaves them out.

## Check the other end

The [publishing workflow]({{< relref "/projects/publishing" >}}) copies the fresh output to Vultr with rsync. It leaves unrelated files on the server in place. Removing a page from the build therefore answers only the first of two questions. Does Hugo still generate it? Does the old URL still respond?

For a retired page, check the URL directly after deployment and decide whether readers need a redirect.
