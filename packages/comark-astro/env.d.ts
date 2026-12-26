// The workspace runs plain tsc. Astro checks component props separately.
declare module '*.astro' {
  const component: import('astro/runtime/server/index.js').AstroComponentFactory
  export default component
}
