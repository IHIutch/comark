---
title: Integrating Comark with Astro
description: How this blog pairs Astro content collections with Comark and Astro components.
pubDate: 2026-01-10
tags: [comark, astro, integration]
---

This blog uses Astro content collections for routing and `@comark/astro` to render Markdown.

## How it works

The `posts` collection loads Markdown files with Astro's `glob()` loader. In `src/pages/posts/[...id].astro`, `getStaticPaths()` passes each post to the page. Use `post.data` for frontmatter and `post.body` for the raw Markdown.

```astro
---
import { getCollection } from 'astro:content'
import { Markdown } from '@comark/astro'
import shiki from '@comark/plugin-shiki'
import Alert from '../../components/Alert.astro'

export async function getStaticPaths() {
  const posts = await getCollection('posts')
  return posts.map((post) => ({
    params: { id: post.id },
    props: { post },
  }))
}

const { post } = Astro.props
---

<h1>{post.data.title}</h1>
<Markdown value={post.body!} plugins={[shiki()]} components={{ Alert }} />
```

::alert{type="info"}
Astro renders the post and highlights code at build time, so the browser loads no JavaScript for either step.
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
