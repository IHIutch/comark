import assert from 'node:assert/strict'
import { execFile, spawn } from 'node:child_process'
import { once } from 'node:events'
import { cp, lstat, mkdtemp, readFile, realpath, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, expect } from 'playwright/test'

const execute = promisify(execFile)
const root = fileURLToPath(new URL('../', import.meta.url))
// Outside the repository so resolution cannot fall back to its node_modules.
const temporary = await realpath(await mkdtemp(join(tmpdir(), 'comark-astro-consumer-')))
const consumer = join(temporary, 'consumer')
let server
let browser
let serverOutput = ''
let passed = false
const browserErrors = []
const failedAssets = []

async function run(command, args, cwd) {
  try {
    const result = await execute(command, args, { cwd, timeout: 120_000, maxBuffer: 10 * 1024 * 1024 })
    return result.stdout
  } catch (error) {
    throw new Error(`${command} ${args.join(' ')} failed:\n${error.stdout ?? ''}\n${error.stderr ?? ''}`, {
      cause: error,
    })
  }
}

async function availablePort() {
  const socket = createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const { port } = socket.address()
  await new Promise((resolve, reject) => socket.close((error) => (error ? reject(error) : resolve())))
  return port
}

async function waitForServer(origin) {
  const deadline = Date.now() + 15_000
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`SSR server exited:\n${serverOutput}`)
    try {
      const response = await fetch(`${origin}/direct/document`, { signal: AbortSignal.timeout(1000) })
      if (response.status === 200) return
    } catch {
      /* The server may not have opened its socket yet. */
    }
    await delay(100)
  }
  throw new Error(`SSR server did not become ready:\n${serverOutput}`)
}

try {
  console.log('Packing comark-astro and installing it in an isolated consumer...')
  await cp(new URL('./consumer/', import.meta.url), consumer, { recursive: true })
  for (const name of ['comark', 'comark-astro']) {
    await run('pnpm', ['pack', '--out', join(consumer, name + '.tgz')], join(root, '..', name))
  }
  await run('npm', ['install', '--no-audit', '--no-fund', '--package-lock=false'], consumer)
  const installed = join(consumer, 'node_modules/@comark/astro')
  assert.equal((await lstat(installed)).isSymbolicLink(), false, 'consumer must use the unpacked tarball')
  assert.equal(await realpath(installed), installed)
  const manifest = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'))
  assert.equal(manifest.version, JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).version)
  console.log('Checking installed exports and public types...')
  console.log((await run('npm', ['run', 'check'], consumer)).trim())
  console.log('Building the consumer for production SSR...')
  await run('npm', ['run', 'build'], consumer)

  const port = await availablePort()
  const origin = `http://127.0.0.1:${port}`
  server = spawn(process.execPath, ['dist/server/entry.mjs'], {
    cwd: consumer,
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  server.stdout.on('data', (chunk) => {
    serverOutput += chunk
  })
  server.stderr.on('data', (chunk) => {
    serverOutput += chunk
  })
  server.on('error', (error) => {
    serverOutput += error.stack
  })
  await waitForServer(origin)

  // Concurrent requests detect data or request-context leakage between renders.
  await Promise.all(
    ['alpha', 'beta', 'gamma'].map(async (slug, index) => {
      const token = `token-${slug}`
      const label = `request-${slug}`
      const response = await fetch(`${origin}/${slug}?label=${label}&initial=${index + 3}`, {
        headers: { 'x-render-token': token },
      })
      assert.equal(response.status, 200)
      const html = await response.text()
      assert.ok(html.includes(`data-label="${label}"`), 'bound props must resolve per request')
      assert.ok(html.includes(`data-path="/${slug}"`), 'mapped component must see Astro.url')
      assert.ok(html.includes(`data-slug="${slug}"`), 'mapped component must see Astro.params')
      assert.ok(html.includes(`data-token="${token}"`), 'mapped component must see request headers')
      assert.ok(html.includes(`data-local="local:${token}"`), 'mapped component must see middleware locals')
      assert.match(html, /Request <strong>body<\/strong>/)
      assert.match(html, /Nested <strong>island content<\/strong>/)
      assert.match(html, /<astro-island /, 'island hydration metadata must survive recursive rendering')
      for (const other of ['alpha', 'beta', 'gamma'].filter((value) => value !== slug)) {
        assert.ok(!html.includes(`request-${other}`), 'render data must not leak between requests')
      }
    })
  )
  for (const [route, text] of [
    ['markdown', 'Direct Markdown export'],
    ['document', 'Direct document export'],
  ]) {
    const response = await fetch(`${origin}/direct/${route}`)
    assert.equal(response.status, 200)
    const html = await response.text()
    assert.ok(html.includes(text), `direct ${route} export must work in an installed package`)
  }
  console.log('Production SSR passed: concurrent requests, props, slots, request context, and all entry points.')

  browser = await chromium.launch()
  const noScript = await browser.newContext({ javaScriptEnabled: false })
  const serverPage = await noScript.newPage()
  await serverPage.goto(`${origin}/browser?label=Browser&initial=2`)
  await expect(serverPage.locator('#markdown button')).toHaveText('Browser: 2')
  await expect(serverPage.locator('#document button')).toHaveText('Browser: 5')
  await expect(serverPage.locator('#markdown [data-counter] strong')).toHaveText('island content')
  await expect(serverPage.locator('#document [data-counter] strong')).toHaveText('island content')
  await noScript.close()
  const context = await browser.newContext()
  const page = await context.newPage()
  page.on('pageerror', (error) => browserErrors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error') browserErrors.push(message.text())
  })
  page.on('response', (response) => {
    if (response.status() >= 400) failedAssets.push(`${response.status()} ${response.url()}`)
  })
  page.on('requestfailed', (request) => failedAssets.push(`${request.url()} ${request.failure()?.errorText}`))
  await page.goto(`${origin}/browser?label=Browser&initial=2`)
  await expect(page.locator('[data-counter][data-hydrated="true"]')).toHaveCount(2)
  expect(browserErrors, 'islands must hydrate without errors').toEqual([])
  const markdown = page.locator('#markdown')
  const document = page.locator('#document')
  await expect(markdown.getByRole('button')).toHaveText('Browser: 2')
  await expect(document.getByRole('button')).toHaveText('Browser: 5')
  await markdown.getByRole('button').click()
  await expect(markdown.getByRole('button')).toHaveText('Browser: 3')
  await expect(document.getByRole('button')).toHaveText('Browser: 5')
  await document.getByRole('button').click()
  await expect(document.getByRole('button')).toHaveText('Browser: 6')
  await expect(markdown.locator('[data-counter] strong')).toHaveText('island content')
  await expect(document.locator('[data-counter] strong')).toHaveText('island content')
  await expect(markdown.locator('.counter-wrapper > header')).toHaveText('Counter title')
  await expect(markdown.locator('.request-card')).toHaveAttribute('data-script-ready', 'true')
  await expect(markdown.locator('.request-card')).toHaveCSS('border-left-width', '4px')
  await expect(markdown.locator('.counter-wrapper')).toHaveCSS('background-color', 'rgb(238, 242, 255)')
  expect(browserErrors, 'browser must hydrate without console errors').toEqual([])
  expect(failedAssets, 'all client assets must load').toEqual([])
  await context.close()
  console.log(
    'Browser checks passed: both islands hydrate and update independently; slots, scoped CSS, and scripts survive.'
  )
  passed = true
} catch (error) {
  console.error(`Consumer artifacts retained at ${consumer}`)
  if (serverOutput) console.error(serverOutput)
  if (browserErrors.length) console.error('Browser errors:', browserErrors)
  if (failedAssets.length) console.error('Failed client assets:', failedAssets)
  throw error
} finally {
  await browser?.close()
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = once(server, 'exit')
    server.kill('SIGTERM')
    const force = setTimeout(() => server.kill('SIGKILL'), 5000)
    force.unref()
    await exited
    clearTimeout(force)
  }
  if (passed) await rm(temporary, { recursive: true, force: true })
}
