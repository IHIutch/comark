---
title: Integrating Comark with Astro
description: How this blog pairs Astro content collections with Comark and Astro components.
pubDate: 2026-01-10
tags: [comark, astro, integration]
---

This example pairs Astro content collections with `parseMarkdown()` and `@comark/astro`.

## How it works

Instead of Astro's default remark and rehype pipeline, each post route parses raw Markdown directly with Comark:

1. **Define collections**: load `.md` files with Astro's `glob()` loader and validate frontmatter with Zod.
2. **Read the raw body**: access the unparsed Markdown string on `post.body`.
3. **Parse with Comark**: call `parseMarkdown()` with `shiki()` to produce a `MarkdownDocument`.
4. **Render on the server**: pass the document to `MarkdownDocument` from `@comark/astro` along with custom components.

```astro
---
import { getCollection } from 'astro:content'
import { parseMarkdown } from '@comark/astro/parse'
import { MarkdownDocument } from '@comark/astro'
import shiki from '@comark/plugin-shiki'
import Alert from '../../components/Alert.astro'

const document = await parseMarkdown(post.body!, {
  plugins: [shiki()],
})
---

<MarkdownDocument value={document} components={{ Alert }} />
```

::alert{type="info"}
Astro runs `parseMarkdown()` and renders `MarkdownDocument` at build time, so no JavaScript is sent to the browser for post content.
::

## Custom components

Map `Alert.astro` through the `components` prop. Astro passes attributes as props and renders the Markdown body through the default slot.

```astro
---
const { type = 'info' } = Astro.props
---
<div class={`alert alert-${type}`} role="alert">
  <slot />
</div>
```
