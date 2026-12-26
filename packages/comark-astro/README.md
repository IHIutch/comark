# @comark/astro

Render Markdown with native Astro components during static builds or server rendering.

Install the renderer in an Astro project.

```sh
pnpm add @comark/astro
```

## Render Markdown

For untrusted Markdown, [configure the security plugin](https://comark.dev/rendering/astro#content-trust) when parsing.

```astro
---
import { Markdown } from '@comark/astro'
import Callout from './Callout.astro'

const source = `
::callout{type="warning"}
Remember to **save your changes**.
#title
Before you continue
::
`
---

<Markdown value={source} components={{ callout: Callout }} />
```

`Callout.astro` receives `type` as a prop. Its `<slot />` receives the body and `<slot name="title" />` receives the named section. Nested components render recursively. Imported components retain Astro's scoped styles and bundled scripts.

Like `@comark/react`, the renderer looks up `my-callout` in this order: `ProseMyCallout`, `MyCallout`, then `my-callout`. A literal `as` attribute tries that mapping first. Unmapped names render as their original HTML tags. You can override native elements with mappings such as `{ h2: CustomHeading }`. Direct children of `pre` skip mappings, so a `code` override applies to inline code without changing fenced blocks.

[Renderer documentation](https://comark.dev/rendering/astro) · [Astro example](https://github.com/comarkdown/comark/tree/main/examples/1.frameworks/astro)

## Development

Run `pnpm --filter @comark/astro test` and `pnpm --filter @comark/astro check` from the workspace root. To verify the packed renderer with Node SSR and React islands, run `pnpm build:comark`, `pnpm exec playwright install chromium`, then `pnpm --filter @comark/astro test:integration`.
