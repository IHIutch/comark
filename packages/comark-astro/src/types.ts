import type { AstroComponentFactory } from 'astro/runtime/server/index.js'
import type { ElementNode, MarkdownDocument, NodeRenderData, NodeTransform, ParserOptions } from 'comark'

/** Explicit imports let Astro discover mapped components' styles and scripts. */
export type ComponentMap = Record<string, AstroComponentFactory>

export interface RenderOptions {
  components?: ComponentMap
  transformNode?: NodeTransform | readonly NodeTransform[]
  data?: Record<string, unknown>
}

export interface MarkdownDocumentProps extends RenderOptions {
  value: MarkdownDocument
}

export interface MarkdownProps extends RenderOptions {
  value: string | MarkdownDocument
  options?: Omit<ParserOptions, 'plugins'>
  plugins?: ParserOptions['plugins']
  unwrap?: ParserOptions['unwrap']
}

export interface RenderContext {
  components: ComponentMap
  transformNode?: RenderOptions['transformNode']
  parent?: ElementNode
  renderData: NodeRenderData
}
