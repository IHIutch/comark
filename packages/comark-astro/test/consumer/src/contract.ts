import type { ComponentMap, MarkdownDocumentProps, MarkdownProps, RenderOptions } from '@comark/astro'
import CounterWrapper from './components/CounterWrapper.astro'

const components: ComponentMap = { counter: CounterWrapper }
const renderOptions: RenderOptions = {
  components,
  data: { title: 'Consumer' },
  transformNode: ({ tag, props }) => (tag === 'a' ? { props: { ...props, rel: 'external' } } : undefined),
}
// @ts-expect-error Renderer plugins belong on MarkdownProps, outside options.
export const nestedPlugins: MarkdownProps = { value: '', options: { plugins: [] } }
export const markdownProps: MarkdownProps = {
  ...renderOptions,
  value: '# Typed consumer',
  options: { autoUnwrap: false },
}
export const documentProps: MarkdownDocumentProps = {
  ...renderOptions,
  value: { frontmatter: {}, meta: {}, nodes: ['Typed document'] },
}
