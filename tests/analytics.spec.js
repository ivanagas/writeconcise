// Which events reach PostHog, and that people's writing doesn't. Requests are
// decoded and dropped here, so nothing is sent.
import { gunzipSync } from 'node:zlib'
import { test, expect } from '@playwright/test'
import { editor, clearEditor, addKeyword, openSection, paste } from './helpers'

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

// PostHog ignores automated browsers, so look like a normal one.
test.use({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' })

async function openTracked(page, url) {
  const events = []
  await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false })
    // Playwright's default headless browser names itself HeadlessChrome here.
    Object.defineProperty(Navigator.prototype, 'userAgentData', { get: () => undefined })
  })
  await page.route(/posthog\.com/, route => {
    for (const e of decode(route.request())) if (e.event) events.push(e)
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' })
  })
  await page.goto(url)
  await expect(editor(page)).toBeVisible()
  const named = name => events.filter(e => e.event === name).map(e => e.properties)
  return { events, named }
}

test('actions are tracked with the same events, without the writing itself', async ({ page, baseURL }) => {
  // The app skips its own events on localhost:8080, so use the IP address.
  const longKeyword = 'unusually longwinded secretphrase somewhere here'
  const { events, named } = await openTracked(page, baseURL.replace('localhost', '127.0.0.1'))
  await addKeyword(page, 'Very')
  await addKeyword(page, longKeyword)
  await page.locator('.filler-preset').click()
  await paste(page.getByPlaceholder('Enter a word or phrase'), { text: 'My secretpatient was seen today. They are doing well.' })
  await clearEditor(page)
  await page.keyboard.type('Banana banana banana secretword.')
  await page.locator('.uncommon-word', { hasText: 'banana' }).click()
  await openSection(page, 'Word Count')
  await page.locator('#wordTarget').fill('3')
  await page.locator('#wordTarget').press('Enter')
  await openSection(page, 'More Checks')
  await page.locator('label[for=passiveSwitch]').click()
  await expect.poll(() => named('check toggled').length, { timeout: 15000 }).toBe(1)

  expect(named('$pageview')).toHaveLength(1)
  expect(named('keyword added')).toEqual([
    expect.objectContaining({ word: 'very' }),
    expect.objectContaining({ word_length: longKeyword.length }),
  ])
  expect(named('filler words added')).toHaveLength(1)
  expect(named('text moved to editor')).toEqual([expect.objectContaining({ mode: 'auto', length: 53 })])
  expect(named('uncommon word added')).toEqual([expect.objectContaining({ word: 'banana' })])
  expect(named('word limit set')).toEqual([expect.objectContaining({ limit: 3 })])
  expect(named('check toggled')).toEqual([expect.objectContaining({ check: 'passive', on: true })])
  expect(JSON.stringify(events)).not.toMatch(/secretpatient|secretword|secretphrase/)
})
