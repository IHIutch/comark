import { defineMiddleware } from 'astro:middleware'

export const onRequest = defineMiddleware((context, next) => {
  context.locals.requestLabel = `local:${context.request.headers.get('x-render-token') ?? 'browser'}`
  return next()
})
