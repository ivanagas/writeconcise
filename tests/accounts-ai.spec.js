// Suggested cuts from the AI, with tests/ai.js in its place.
import { randomUUID } from 'node:crypto'
import { test, expect } from '@playwright/test'
import { findSentences, usable } from '../server/ai'
import { openApp, editor, openTracked, REAL_BROWSER } from './helpers'

const card = page => page.locator('.suggestion-card')
const marked = page => page.locator('.wc-cut')
const suggest = page => page.getByRole('button', { name: 'Suggest cuts' })
const accept = page => page.getByRole('button', { name: 'Accept' })
const reject = page => page.getByRole('button', { name: 'Reject' })
const section = page => page.locator('#shorten')
const text = page => editor(page).evaluate(el => [...el.children].map(line => line.textContent).join('\n'))

async function signIn(page) {
  const email = `test-${randomUUID()}@example.com`
  const { origin } = new URL(page.url())
  const headers = { Origin: origin }
  await page.request.post(origin + '/api/auth/email-otp/send-verification-otp', { data: { email, type: 'sign-in' }, headers })
  const emails = await (await fetch('http://127.0.0.1:8099')).json()
  const otp = emails.findLast(({ to }) => to[0] === email).text.match(/\d{6}/)[0]
  expect((await page.request.post(origin + '/api/auth/sign-in/email-otp', { data: { email, otp }, headers })).ok()).toBe(true)
  await page.evaluate(() => localStorage.setItem('signedIn', 'true'))
  await page.reload()
  await expect(page.locator('.account-email')).toHaveText(email)
}

async function write(page, value) {
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.type(value)
}

// Puts the cursor at one end. The editor needs a moment to notice a click.
async function goTo(page, key) {
  await editor(page).click({ position: { x: 5, y: 5 } })
  await page.waitForTimeout(300)
  await page.keyboard.press(`ControlOrMeta+${key}`)
  await page.waitForTimeout(100)
}

const DRAFT = 'It is basically fine. Drop this one. Keep this.\n\nThis is basically the end.'

test.describe('suggested cuts', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page)
    await signIn(page)
  })

  test('are accepted or rejected one at a time', async ({ page }) => {
    await write(page, DRAFT)
    await suggest(page).click()
    await expect(marked(page)).toHaveText(['It is basically fine.', 'Drop this one.', 'This is basically the end.'])
    await expect(card(page)).toContainText('It is fine.')
    await expect(card(page)).toContainText('1 word shorter · 3 left')
    await expect(accept(page)).toBeFocused()
    // Nothing changes until they say so.
    expect(await text(page)).toBe(DRAFT)

    await page.keyboard.press('Enter')
    expect(await text(page)).toBe('It is fine. Drop this one. Keep this.\n\nThis is basically the end.')
    await expect(card(page)).toContainText('Cut this sentence')
    await page.keyboard.press('Enter')
    expect(await text(page)).toBe('It is fine. Keep this.\n\nThis is basically the end.')
    await reject(page).click()
    expect(await text(page)).toBe('It is fine. Keep this.\n\nThis is basically the end.')
    await expect(card(page)).toContainText('You cut 4 words')
    await expect(marked(page)).toHaveCount(0)
    await expect(section(page)).toContainText('4 free tries left')
    await expect(page.locator('.save-status')).toHaveText('Saved')

    await page.getByRole('button', { name: 'Close' }).click()
    await expect(card(page)).toHaveCount(0)
    await page.reload()
    await expect(section(page)).toContainText('4 free tries left')
    await expect.poll(() => text(page)).toBe('It is fine. Keep this.\n\nThis is basically the end.')
  })

  test('can be undone, from the card and in the text', async ({ page }) => {
    await write(page, DRAFT)
    await suggest(page).click()
    await accept(page).click()
    await accept(page).click()
    await page.getByRole('button', { name: 'Undo last' }).click()
    expect(await text(page)).toBe(DRAFT.replace('basically ', ''))
    await expect(card(page)).toContainText('Cut this sentence')
    await expect(marked(page)).toHaveCount(2)
    await accept(page).click()
    await page.keyboard.press('ControlOrMeta+Z')
    expect(await text(page)).toBe(DRAFT.replace('basically ', ''))

    await accept(page).click()
    await goTo(page, 'End')
    await page.keyboard.press('ControlOrMeta+Z')
    expect(await text(page)).toBe(DRAFT.replace('basically ', ''))
    await page.keyboard.press('ControlOrMeta+Z')
    expect(await text(page)).toBe(DRAFT)
  })

  test('undoing the last one brings the review back', async ({ page }) => {
    await write(page, 'Only one basically here.')
    await suggest(page).click()
    await accept(page).click()
    await expect(card(page)).toContainText('You cut 1 word.')
    await page.getByRole('button', { name: 'Undo last' }).click()
    expect(await text(page)).toBe('Only one basically here.')
    await expect(card(page)).toContainText('Only one here.')
  })

  test('move with their sentence, and go when it is edited', async ({ page }) => {
    // Far enough apart that the card doesn't cover the last one.
    const gap = '\n'.repeat(12)
    await write(page, DRAFT.replace('\n\n', gap))
    await suggest(page).click()
    await expect(marked(page)).toHaveCount(3)
    await goTo(page, 'Home')
    await page.keyboard.type('New start. ')
    await expect(marked(page)).toHaveCount(3)
    await goTo(page, 'End')
    await page.keyboard.type(' More after.')
    await expect(marked(page)).toHaveCount(3)
    // Inside the first sentence, so it isn't the same one now.
    await goTo(page, 'Home')
    for (let i = 0; i < 'New start. It'.length; i++) await page.keyboard.press('ArrowRight')
    await page.keyboard.type('X')
    await expect(marked(page)).toHaveText(['Drop this one.', 'This is basically the end.'])
    await marked(page).last().click()
    await expect(card(page)).toContainText('This is the end.')
    await accept(page).click()
    expect(await text(page)).toBe(`New start. ItX is basically fine. Drop this one. Keep this.${gap}This is the end. More after.`)
  })

  test('fit the text as it is when they arrive', async ({ page }) => {
    await write(page, 'This is basically slowly done. Twice basically. Twice basically. Drop me.')
    await suggest(page).click()
    await goTo(page, 'Home')
    await page.keyboard.type('Before. ')
    await goTo(page, 'End')
    await page.keyboard.type(' After')
    // Two sentences are the same, so there's no telling them apart any more.
    await expect(marked(page)).toHaveText(['This is basically slowly done.', 'Drop me.'])
    // Someone who is typing keeps the cursor.
    await expect(editor(page)).toBeFocused()
    await accept(page).click()
    await accept(page).click()
    expect(await text(page)).toBe('Before. This is slowly done. Twice basically. Twice basically. After')
  })

  test('are not put in another article', async ({ page }) => {
    await write(page, 'This is basically slowly done.')
    await suggest(page).click()
    await page.getByText('New article', { exact: true }).click()
    await expect(section(page)).toContainText('no longer fit')
    await expect(card(page)).toHaveCount(0)
  })

  test('cutting the only sentence on a line removes the line', async ({ page }) => {
    await write(page, 'One.\nDrop this.\nTwo.')
    await suggest(page).click()
    await accept(page).click()
    expect(await text(page)).toBe('One.\nTwo.')
  })

  test('finding nothing or failing does not use up a try', async ({ page }) => {
    await write(page, 'All good here.')
    await suggest(page).click()
    await expect(section(page)).toContainText('Nothing obvious to cut')
    await write(page, 'This is unanswerable.')
    await suggest(page).click()
    await expect(section(page)).toContainText('No suggestions came back')
    await expect(section(page)).toContainText('5 free tries left')
  })

  test('stop at the free limit, however they are asked for', async ({ page }) => {
    const ask = () => page.request.post('/api/suggestions', { data: { text: 'It is basically fine.' } })
    const statuses = (await Promise.all(Array.from({ length: 8 }, ask))).map(response => response.status())
    expect(statuses.filter(status => status === 200)).toHaveLength(5)
    expect(statuses.filter(status => status === 403)).toHaveLength(3)
    await page.reload()
    await expect(section(page)).toContainText("You've used your free tries")
    await expect(suggest(page)).toHaveCount(0)
    await page.getByRole('button', { name: "I'd pay for more" }).click()
    await expect(section(page)).toContainText('Thanks')
  })

  test('tries that give nothing run out too', async ({ page }) => {
    const ask = () => page.request.post('/api/suggestions', { data: { text: 'All good here.' } })
    for (let i = 0; i < 10; i++) expect((await ask()).status()).toBe(200)
    expect((await ask()).status()).toBe(403)
  })

  test('the text is sent only when asked for', async ({ page }) => {
    const marker = `Private${randomUUID()}`
    const sent = async () => JSON.stringify(await (await fetch('http://127.0.0.1:8098')).json()).includes(marker)
    await write(page, `${marker} is basically fine.`)
    await expect(page.locator('.save-status')).toHaveText('Saved')
    expect(await sent()).toBe(false)
    await suggest(page).click()
    await expect(card(page)).toBeVisible()
    expect(await sent()).toBe(true)
  })

  test('text that is too long is not sent', async ({ page }) => {
    const data = { text: 'x'.repeat(30_001) }
    expect((await page.request.post('/api/suggestions', { data })).status()).toBe(400)
    expect((await page.request.post('/api/suggestions', { data: { text: ' ' } })).status()).toBe(400)
  })
})

test('the daily limit across everyone holds', async () => {
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL
  process.env.AI_DAILY_LIMIT = '0'
  const { reserveRun } = await import('../server/runs')
  const { pool } = await import('../server/db')
  expect(await reserveRun('nobody')).toBe('BUSY')
  await pool.end()
})

test('visitors are asked to sign in, and the server refuses them', async ({ page, request }) => {
  await openApp(page)
  await page.getByRole('button', { name: 'Sign in for free tries' }).click()
  await expect(page.getByLabel('Email')).toBeFocused()
  expect((await request.post('/api/suggestions', { data: { text: 'Hello.' } })).status()).toBe(401)
})

test.describe('analytics', () => {
  test.use({ userAgent: REAL_BROWSER })

  test('count what people do, without their text or the suggestions', async ({ page, baseURL }) => {
    const { events, named } = await openTracked(page, baseURL.replace('localhost', '127.0.0.1'))
    await signIn(page)
    await write(page, 'Secretword is basically fine. Drop secretword. Secretword is basically done.')
    await suggest(page).click()
    await accept(page).click()
    await page.getByRole('button', { name: 'Undo last' }).click()
    await accept(page).click()
    await reject(page).click()
    await page.getByRole('button', { name: 'Stop reviewing' }).click()
    await expect.poll(() => named('ai suggestions closed').length, { timeout: 15000 }).toBe(1)
    expect(named('ai suggestions requested')).toEqual([expect.objectContaining({ words: 10 })])
    expect(named('ai suggestions received')).toEqual([expect.objectContaining({ suggestions: 3, shown: 3, left: 4 })])
    expect(named('ai suggestion accepted')).toHaveLength(2)
    expect(named('ai suggestion undone')).toHaveLength(1)
    expect(named('ai suggestion rejected')).toEqual([expect.objectContaining({ words_cut: 2, whole_sentence: true })])
    expect(JSON.stringify(events).toLowerCase()).not.toContain('secretword')
  })
})

test('sentences are found where they are in the text', () => {
  const draft = '  One here. Two there?\n\nThree’s 3.5 long! '
  expect(findSentences(draft).map(({ start, end }) => draft.slice(start, end))).toEqual(['One here.', 'Two there?', 'Three’s 3.5 long!'])
})

test('answers that are not cuts are dropped', () => {
  const draft = 'One two three. Four five six.'
  const answer = { suggestions: [
    { sentence: 2, replacement: ' Four six. ' },
    { sentence: 2, replacement: '' },
    { sentence: 1, replacement: 'One two three four.' },
    { sentence: 9, replacement: '' },
    { sentence: 0, replacement: '' },
    { sentence: 1, replacement: 'One\ntwo.' },
  ] }
  expect(usable(answer, draft, findSentences(draft))).toEqual([{ start: 15, original: 'Four five six.', replacement: 'Four six.' }])
})
