import { describe, expect, it } from 'vitest'
import { experimental_AstroContainer as AstroContainer } from 'astro/container'
import { parseMarkdown } from '@comark/astro/parse'
import type { MarkdownDocument as Document } from '@comark/astro/parse'
import type { MarkdownProps, NodeTransform } from '@comark/astro'
import security from '@comark/astro/plugins/security'
import toc from '@comark/astro/plugins/toc'
import { Markdown, MarkdownDocument } from '@comark/astro'
import Probe from './fixtures/Probe.astro'
import Callout from './fixtures/Callout.astro'

async function render(value: MarkdownProps['value'], props: Omit<MarkdownProps, 'value'> = {}) {
  const container = await AstroContainer.create()
  return container.renderToString(Markdown, { props: { value, ...props } })
}

describe('native Astro renderer', () => {
  it('accepts parser options, top-level plugins and unwrap', async () => {
    expect(await render('# No ID', { options: { headingIds: false } })).toContain('<h1>No ID</h1>')
    expect(await render('**inline**', { unwrap: true })).toBe('<strong>inline</strong>')
    const html = await render('# Title\n\n:probe{:label="meta.toc.title"}', {
      plugins: [toc({ title: 'Top level' })],
      components: { probe: Probe },
    })
    expect(html).toContain('data-label="Top level"')
  })

  it('chains transforms after binding resolution and before mapping on both input paths', async () => {
    const source = '::card{:count="data.count"}\n:probe[Child]{:label="props.label"}\n::'
    const value = await parseMarkdown(source)
    const original = structuredClone(value)
    const transformNode: readonly NodeTransform[] = [
      ({ tag, props }) => (tag === 'card' ? { tag: 'panel', props: { label: 'Count ' + props.count } } : undefined),
      ({ tag, parent, props }) => {
        if (tag === 'panel') return { tag: 'probe' }
        if (parent?.[0] === 'card') return { props: { label: 'Child of ' + props.label } }
      },
    ]
    const options = { components: { probe: Probe }, data: { count: 7 }, transformNode }
    const container = await AstroContainer.create()
    for (const html of [
      await render(source, options),
      await container.renderToString(MarkdownDocument, { props: { value, ...options } }),
    ]) {
      expect(html).toContain('data-label="Count 7"')
      expect(html).toContain('data-label="Child of Count 7"')
    }
    expect(value).toEqual(original)
  })

  it('drops children when a transform returns a void tag', async () => {
    expect(await render('Discard', { transformNode: () => ({ tag: 'hr' }) })).toBe('<hr/>')
  })

  it('uses the last named section and ignores comments inside slots', async () => {
    const html = await render('::probe\n#title\nFirst\n#title\nLast\n<!-- note -->\n::', {
      components: { probe: Probe },
    })
    expect(html).toContain('Last')
    expect(html).not.toMatch(/First|note/)
  })

  it('preserves the last explicit default and reserved sections in source order', async () => {
    const html = await render('::probe\n#default\nOld\n#has\nBefore\n#default\nBody\n#render\nAfter\n::', {
      components: { probe: Probe },
    })
    expect(html).toMatch(/Before.*Body.*After/s)
    expect(html).not.toContain('Old')
  })

  it('prefers Prose, then PascalCase, then literal keys and honors mapped as', async () => {
    const components = { ProseH2: Probe, H2: Callout, h2: Callout, Card: Probe, card: Callout }
    expect(await render('## Title', { components })).toContain('data-metadata=')
    expect(await render('::card\nBody\n::', { components })).toContain('data-metadata=')
    expect(await render('::div{as="card"}\nBody\n::', { components })).toContain('data-metadata=')
  })

  it('maps inline code without replacing code directly inside pre', async () => {
    const html = await render('`inline`\n\n```\nblock\n```', { components: { code: Probe } })
    expect(html.match(/<aside /g)).toHaveLength(1)
    expect(html).toContain('<code>block</code>')
  })

  it('inherits props through plain paragraphs and handles #slot templates', async () => {
    const value: Document = {
      frontmatter: {},
      meta: {},
      nodes: [
        [
          'probe',
          { label: 'outer' },
          ['template', { '#title': true }, 'Heading'],
          ['p', {}, ['probe', { ':label': 'props.label' }]],
        ],
      ],
    }
    const html = await render(value, { components: { probe: Probe } })
    expect(html).toContain('<header>Heading</header>')
    expect(html.match(/data-label="outer"/g)).toHaveLength(2)
  })

  it('filters raw HTML and component syntax with the documented Comark allowlist', async () => {
    const source = `<script>42</script>

::script
42
::

::probe
Hidden
::

<a href="javascript:42" onclick="42">Bad</a>

**Keep** [docs](/guide)`
    const plugins = [security({ allowedTags: ['p', 'strong', 'em', 'a', 'code'] })]
    const container = await AstroContainer.create()
    const value = await parseMarkdown(source, { plugins })
    for (const html of [
      await render(source, { plugins }),
      await container.renderToString(MarkdownDocument, { props: { value } }),
    ]) {
      expect(html).not.toMatch(/<script|42|<probe|Hidden|onclick|javascript:/)
      expect(html).toContain('<strong>Keep</strong>')
      expect(html).toContain('href="/guide"')
    }
  })

  it.each(['constructor', 'has', 'render', '__proto__'])('keeps #%s content in the default slot', async (name) => {
    const html = await render(`::probe\n#${name}\nRetained\n::`, { components: { probe: Probe } })
    expect(html).toContain('Retained')
    expect(html).toContain('data-default="true"')
  })

  it('serializes structured HTML attributes while preserving native styles', async () => {
    const html = await render(`::my-widget{:options='{"x":1}'}
::

::div{:data-items='[1,2]' :style='{"color":"red"}'}
::`)
    expect(html).toContain('options="{&quot;x&quot;:1}"')
    expect(html).toContain('data-items="[1,2]"')
    expect(html).toMatch(/style="color:\s*red;?"/)
  })

  it('renders Markdown, escaped text, entities, and void elements', async () => {
    const html = await render('# Hello **Astro**\n\nA &amp; B < C\n\n---\n\n![Alt text](/image.png)')
    expect(html).toContain('<h1 id="hello-astro">Hello <strong>Astro</strong></h1>')
    expect(html).toContain('A &amp; B &lt; C')
    expect(html).not.toContain('&amp;amp;')
    expect(html).toContain('<hr/>')
    expect(html).toContain('alt="Alt text"')
    expect(html).not.toContain('</img>')
  })

  it('renders mapped components with typed bindings, metadata removed, and nested slots', async () => {
    const html = await render(
      `::probe{:count="3" :enabled="true"}
Body **content**.
#title
Title *content*
#footer
:probe[Inner]{:label="props.count"}
::`,
      { components: { probe: Probe } }
    )
    expect(html).toContain('data-count-type="number" data-count="3"')
    expect(html).toContain('data-enabled-type="boolean" data-enabled="true"')
    expect(html).toContain('<header>Title <em>content</em></header>')
    expect(html).toContain('Body <strong>content</strong>.')
    expect(html).toContain('data-label="3"')
    expect(html).toContain('data-metadata="false"')
    expect(html).not.toContain('<template')
  })

  it('supports PascalCase component keys and native element overrides', async () => {
    const html = await render('::my-probe\n::\n\n## Override', { components: { MyProbe: Probe, h2: Probe } })
    expect(html.match(/<aside /g)).toHaveLength(2)
    expect(html).toContain('data-default="false"')
    expect(html).toContain('Fallback title')
    expect(html).toContain('Override')
    expect(html).not.toContain('<h2')
  })

  it('resolves frontmatter, data, and structured props', async () => {
    const html = await render(
      `---
label: A frontmatter label
---
::probe{:label="frontmatter.label" :count="data.count" :items='["a","b"]'}
::`,
      { components: { probe: Probe }, data: { count: 7 } }
    )
    expect(html).toContain('data-label="A frontmatter label"')
    expect(html).toContain('data-count="7"')
    expect(html).toContain('data-items="[&quot;a&quot;,&quot;b&quot;]"')
  })

  it('maps code fence metadata to native data attributes', async () => {
    const html = await render('```ts [example.ts]\nconst x = 1\n```')
    expect(html).toContain('<pre data-language="ts" data-filename="example.ts">')
    expect(html).toContain('<code class="language-ts">const x = 1</code>')
  })

  it('renders documents without mutating them, including comments and custom elements', async () => {
    const value: Document = {
      frontmatter: {},
      meta: {},
      nodes: [
        [null, {}, ' A comment '],
        ['my-widget', { $: { line: 1 }, 'data-name': 'example' }, '<text>'],
        [null, {}, '--><script>alert(1)</script>'],
      ],
    }
    const original = structuredClone(value)
    const container = await AstroContainer.create()
    const html = await container.renderToString(MarkdownDocument, { props: { value } })
    expect(html).not.toContain('<!--')
    expect(html).toContain('<my-widget data-name="example">&lt;text&gt;</my-widget>')
    expect(html).not.toContain('<script>')
    expect(value).toEqual(original)
  })

  it('accepts a parsed document through either public component', async () => {
    const value = await parseMarkdown('A **document**')
    const container = await AstroContainer.create()
    const html = await container.renderToString(MarkdownDocument, { props: { value } })
    expect(await container.renderToString(Markdown, { props: { value } })).toBe(html)
    expect(html).toContain('<strong>document</strong>')
  })
})
