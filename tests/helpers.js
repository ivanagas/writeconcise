import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { expect } from '@playwright/test'

// Block analytics so tests don't send events, and start each test fresh.
async function openApp(page, { storage = {} } = {}) {
  await page.route(/posthog\.com/, route => route.abort())
  await page.addInitScript(values => {
    if (!sessionStorage.getItem('__seeded')) {
      localStorage.clear()
      for (const [key, value] of Object.entries(values)) localStorage.setItem(key, value)
      sessionStorage.setItem('__seeded', '1')
    }
  }, storage)
  await page.goto('/')
  await expect(page.locator('#good-input')).toBeVisible()
}

const editor = page => page.locator('#good-input')
// The element that shows the text and its highlights. The Vue version drew them in
// a separate layer behind a transparent editor; without that layer it's the editor.
const VISIBLE_TEXT = '#input-overlay, body:not(:has(#input-overlay)) #good-input'
const overlay = page => page.locator(VISIBLE_TEXT)

// The editor starts empty; clear it if a test (or Try It) filled it.
async function clearEditor(page) {
  const clear = page.locator('.editor-actions .clear-text')
  if (await clear.isVisible()) await clear.click()
  await expect(editor(page)).toHaveText('')
  await editor(page).click()
}

async function paste(locator, { text, html }) {
  await locator.evaluate((el, { text, html }) => {
    const data = new DataTransfer()
    data.setData('text/plain', text)
    if (html) data.setData('text/html', html)
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  }, { text, html })
}

// What the user sees and what they are editing should hold the same text.
async function expectInSync(page) {
  await expect.poll(async () => {
    const [a, b] = await Promise.all([
      editor(page).evaluate(el => el.innerText),
      overlay(page).evaluate(el => el.innerText),
    ])
    const norm = s => s.replace(/\u00a0/g, ' ').replace(/\n+/g, '\n').trim()
    return norm(a) === norm(b) ? 'in sync' : `editor=${JSON.stringify(a)} overlay=${JSON.stringify(b)}`
  }).toBe('in sync')
}

async function addKeyword(page, word) {
  const input = page.getByPlaceholder('Enter a word or phrase')
  await input.fill(word)
  await input.press('Enter')
}

async function openSection(page, title) {
  await page.locator('h4', { hasText: title }).click()
}

// PostHog ignores automated browsers, so look like a normal one.
const REAL_BROWSER = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'

function decode(request) {
  const body = request.postDataBuffer()
  if (!body) return []
  let text
  if (body[0] === 0x1f && body[1] === 0x8b) {
    text = gunzipSync(body).toString()
  } else {
    text = body.toString()
    if (text.startsWith('data=')) text = Buffer.from(decodeURIComponent(text.slice(5)), 'base64').toString()
  }
  try {
    const parsed = JSON.parse(text)
    return Array.isArray(parsed) ? parsed : parsed.batch || [parsed]
  } catch {
    return []
  }
}

// Replays gzip parts of themselves into strings inside the JSON.
function unpack(value) {
  if (typeof value === 'string' && value.startsWith('\x1f\x8b')) return JSON.parse(gunzipSync(Buffer.from(value, 'latin1')))
  if (Array.isArray(value)) return value.map(unpack)
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, unpack(v)]))
  return value
}

async function openTracked(page, url) {
  const events = []
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
    // Playwright's default headless browser names itself HeadlessChrome here.
    Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => undefined })
  })
  // Turn replays on, with the recorder that belongs to the installed posthog-js.
  await page.route(/posthog\.com/, route => {
    const recorder = route.request().url().match(/static\/.*?([\w-]*recorder[\w-]*\.js)/)?.[1]
    if (recorder) return route.fulfill({ contentType: 'text/javascript', body: readFileSync(createRequire(import.meta.url).resolve(`posthog-js/dist/${recorder}`), 'utf8') })
    for (const e of decode(route.request())) if (e.event) events.push(e)
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ sessionRecording: { endpoint: '/s/' } }) })
  })
  await page.goto(url)
  await expect(editor(page)).toBeVisible()
  const named = name => events.filter(e => e.event === name).map(e => e.properties)
  // Everything sent, replays included, as lowercase text.
  const sent = except => JSON.stringify(unpack(events.filter(e => e.event !== except))).toLowerCase()
  // Waits for the replay to have caught up with something only just shown.
  const replayed = text => expect.poll(() => sent(), { timeout: 15000 }).toContain(text.toLowerCase())
  return { events, named, sent, replayed }
}

export { openApp, editor, overlay, clearEditor, expectInSync, addKeyword, openSection, paste, openTracked, REAL_BROWSER }
