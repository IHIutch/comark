---
title: 'Astro Markdown Blog with Comark'
description: Render a Markdown blog with Astro content collections, Zod frontmatter validation, and Astro components.
navigation:
  title: 'Astro'
  icon: i-simple-icons:astro
---

::code-explorer
---
org: comarkdown
repo: comark@main
path: examples/1.frameworks/astro
defaultValue: src/content/posts/comark-syntax.md
---
::

This example renders Markdown blog posts with Astro content collections and Astro components. Posts live as `.md` files with Zod-validated frontmatter, load through Astro's `glob()` loader, and render with `Markdown` from `@comark/astro` and custom components such as `Alert`.

## How it works

- **Content collections**: `src/content.config.ts` defines the `posts` collection with `glob()` and a Zod schema for `title`, `description`, `pubDate`, and `tags`.
- **Rendering**: `src/pages/posts/[...id].astro` passes each post from `getStaticPaths()` to the page. `<Markdown>` renders `post.body` at build time with the `Alert` component and Shiki syntax highlighting.
