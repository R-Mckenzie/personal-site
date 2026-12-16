+++
title = "Uses"
description = "The tools behind my web applications, graphics experiments and publishing workflow."
+++

I work with **AWS**. Here are the tools behind a few of my independent projects.

## Web applications

I use **Go** for the request handlers in the [Meal Planner experiment]({{< relref "/projects/meal-planner" >}}). **PostgreSQL** stores recipes and scheduled meals. **templ** renders HTML, including the small piece of the calendar that changes after a meal moves.

The [Makefile](https://github.com/R-Mckenzie/meal-planner/blob/ce1d981/Makefile) ties the build together. Running `make build` generates the templates, compiles the **Tailwind CSS** stylesheet and builds the Go binary.

## Graphics

In my [game engine]({{< relref "/projects/go-engine" >}}), **Go** collects the lights for each scene. **OpenGL** passes their positions and colours to **GLSL** shaders, which calculate how the light falls across a sprite.

## Publishing

This site uses **Hugo** and **Markdown**. Running `hugo server -D` includes drafts in the local preview so I can check a note before publishing it.

**GitHub Actions** builds the site for each pull request. After a merge to the main branch, **rsync** copies the generated files to **Vultr**.
