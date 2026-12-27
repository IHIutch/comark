# Astro blog with Comark

This example renders Markdown blog posts with Astro content collections, Zod frontmatter schemas, and Astro components via `@comark/astro`.

## How it works

- **Content collections**: `src/content.config.ts` loads `.md` files from `src/content/posts/` with Astro's `glob()` loader and validates frontmatter (`title`, `description`, `pubDate`, and `tags`) with Zod.
- **Rendering**: `src/pages/posts/[...id].astro` passes each post from `getStaticPaths()` to the page. `<Markdown>` renders `post.body` at build time with the `Alert` component and Shiki syntax highlighting.

## Run locally

From the monorepo root:

```bash
pnpm dev:astro
```

## Documentation

- [Comark documentation](https://comark.dev)
- [Astro rendering](https://comark.dev/rendering/astro)
