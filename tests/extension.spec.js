// The Chrome extension, loaded into a real Chrome. Tests can't click Chrome's
// own toolbar, so the panel runs in a tab here, and this build may read
// localhost without a click on the icon.
import { randomUUID } from 'node:crypto'
import { test as base, expect, chromium } from '@playwright/test'
import { cleanDocText } from '../extension/src/docText'
import { EXTENSION, SITE } from './build-extension'
import { addKeyword, openSection } from './helpers'

const ID = 'fapcihkkaddflocealkejnaechodjjcf'
const DOC = 'https://docs.google.com/document/d/1vUnn0ePU-ynArE1OdxyEHXR2G0sl74ja_st_4OOzlgE'

const test = base.extend({
  context: async ({ headless }, use) => {
    const context = await chromium.launchPersistentContext('', {
      headless,
      channel: 'chromium',
      args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
    })
    await use(context)
    await context.close()
  },
  panel: async ({ context }, use) => {
    const panel = await context.newPage()
    await panel.goto(`chrome-extension://${ID}/panel.html`)
    await use(panel)
  },
})

const text = panel => panel.getByRole('region', { name: 'Your text' })

async function openPage(context, body, url = `${SITE}/writing`) {
  await context.route(url, route => route.fulfill({ contentType: 'text/html', body: `<!DOCTYPE html>${body}` }))
  const page = await context.newPage()
  await page.goto(url)
  await page.bringToFront()
  return page
}

// The words drawn as highlights on the page itself, by kind.
const drawn = (page, kind) => page.evaluate(
  name => [...(CSS.highlights.get(name) ?? [])].map(String),
  `write-concise-${kind}`,
)

test.describe('text boxes', () => {
  test('rich text is shown in the panel and highlighted in place', async ({ context, panel }) => {
    await addKeyword(panel, 'very')
    const page = await openPage(context, '<div contenteditable="true"><p>A <b>ve</b>ry good start.</p><p>It was written\n quickly.</p></div>')
    await expect(panel.getByText("Click into the text box you're writing in.")).toBeVisible()
    const before = await page.locator('div').innerHTML()
    await page.locator('div').click()

    await expect(text(panel)).toHaveText('A very good start.\nIt was written  quickly.', { useInnerText: true })
    await expect(text(panel).locator('.text-danger')).toHaveText('very')
    await expect.poll(() => drawn(page, 'keyword')).toEqual(['very'])

    await openSection(panel, 'More Checks')
    await panel.getByLabel('Passive voice').check()
    await expect.poll(() => drawn(page, 'passive')).toEqual(['was written'])
    expect(await page.locator('div').innerHTML()).toBe(before)
  })

  test('highlights follow the writing, and go when the panel closes', async ({ context, panel }) => {
    await addKeyword(panel, 'very')
    const page = await openPage(context, '<div contenteditable="true"></div>')
    await page.locator('div').click()
    await page.keyboard.type('very nice, very')
    await expect.poll(() => drawn(page, 'keyword')).toEqual(['very', 'very'])
    await panel.close()
    await expect.poll(() => drawn(page, 'keyword')).toEqual([])
  })

  test('a plain text box is shown in the panel, and forgotten once it is gone', async ({ context, panel }) => {
    const page = await openPage(context, '<textarea>one two three</textarea>')
    await page.locator('textarea').click()
    await expect(text(panel)).toHaveText('one two three')
    await openSection(panel, 'Word Count')
    await expect(panel.locator('#word-count')).toContainText('Total: 3')
    await page.locator('textarea').evaluate(box => box.remove())
    await expect(text(panel)).toBeHidden()
  })

  test('single-line and password fields are never read', async ({ context, panel }) => {
    const page = await openPage(context, '<input value="4111 1111"><input type="password" value="secret">')
    for (const input of await page.locator('input').all()) await input.click()
    await expect(panel.getByText("Click into the text box you're writing in.")).toBeVisible()
    await expect(text(panel)).toBeHidden()
  })

  test('pages it has no access to are left alone', async ({ context, panel }) => {
    await openPage(context, '<textarea>private</textarea>', 'https://example.com/')
    await expect(panel.getByText("Click the Write Concise icon in Chrome's toolbar")).toBeVisible()
    await expect(text(panel)).toBeHidden()
  })
})

test.describe('Google Docs', () => {
  // Like Docs: a canvas, and a hidden frame that gets the typing.
  const DOCS_PAGE = '<canvas></canvas><iframe class="docs-texteventtarget-iframe" srcdoc="<div contenteditable></div>"></iframe>'

  test('the document is read and checked, and read again after typing', async ({ context, panel }) => {
    let written = 'It is very good.\r\n* very short\r\n'
    await context.route(`${DOC}/export?format=txt`, route => route.fulfill({ contentType: 'text/plain; charset=utf-8', body: `\uFEFF${written}` }))
    await addKeyword(panel, 'very')
    const page = await openPage(context, DOCS_PAGE, `${DOC}/edit`)
    await expect(text(panel)).toHaveText('It is very good.\nvery short', { useInnerText: true })
    await expect(text(panel).locator('.text-danger')).toHaveText(['very', 'very'])

    written = 'It is good.'
    await page.frameLocator('iframe').locator('div').press('Backspace')
    await expect(text(panel)).toHaveText('It is good.')
  })

  test('says so when the document cannot be downloaded', async ({ context, panel }) => {
    await context.route(`${DOC}/export?format=txt`, route => route.fulfill({ status: 403, contentType: 'text/html', body: 'No' }))
    await openPage(context, DOCS_PAGE, `${DOC}/edit`)
    await expect(panel.getByText("Couldn't read this document.")).toBeVisible()
  })

  test('comments, bullets and drawn lines are not part of the text', () => {
    expect(cleanDocText('One[a] two[b]\r\n* three\r\n________________\r\nfour\r\n[a]A comment\r\nwith two lines\r\n[b]Another\r\n'))
      .toBe('One two\nthree\n\nfour')
    expect(cleanDocText('Keep [a] here\n* yes')).toBe('Keep [a] here\nyes')
  })
})

test('settings are remembered, and nothing is sent to PostHog', async ({ context, panel }) => {
  const urls = []
  context.on('request', request => urls.push(request.url()))
  await addKeyword(panel, 'very')
  await panel.getByText('Try It').click()
  await expect(text(panel)).toContainText('It is a nice thing to write very concisely.')
  await panel.reload()
  await expect(panel.locator('.keyword-input__keyword').filter({ hasText: /very$/ })).toBeVisible()
  expect(urls.filter(url => !url.startsWith('chrome-extension:') && !url.startsWith(`${SITE}/api/`))).toEqual([])
})

test.describe('accounts', () => {
  test.skip(!process.env.TEST_DATABASE_URL, 'needs a database')

  test('signing in shares the account with the site, both ways', async ({ context, panel }) => {
    const email = `test-${randomUUID()}@example.com`
    await panel.getByText('Sign in', { exact: true }).click()
    await panel.getByLabel('Email').fill(email)
    await panel.keyboard.press('Enter')
    let code
    await expect.poll(async () => {
      const emails = await (await fetch('http://127.0.0.1:8099')).json()
      code = emails.findLast(({ to }) => to[0] === email)?.text.match(/\d{6}/)?.[0]
      return code
    }).toBeTruthy()
    await panel.getByLabel('Code').fill(code)
    await panel.keyboard.press('Enter')
    await expect(panel.locator('.account-email')).toHaveText(email)

    await addKeyword(panel, 'very')
    await panel.getByText('Save these words as a set').click()
    await panel.getByPlaceholder('Name this set').fill('Mine')
    await panel.keyboard.press('Enter')
    await expect(panel.locator('.highlight-set')).toContainText('Mine (1)')

    const site = await context.newPage()
    await site.route(/posthog\.com/, route => route.abort())
    await site.goto(SITE)
    const library = await site.evaluate(async () => (await fetch('/api/library')).json())
    expect(library.user.email).toBe(email)
    expect(library.sets.map(({ name }) => name)).toEqual(['Mine'])

    // The site leaves cookies of its own, which make the server check where a request comes from.
    await context.addCookies([{ name: 'other', value: '1', url: SITE }])
    await panel.reload()
    await expect(panel.locator('.account-email')).toHaveText(email)
    await panel.getByText('Sign out').click()
    await expect(panel.getByText('Sign in', { exact: true })).toBeVisible()
    expect(await site.evaluate(async () => (await fetch('/api/library')).status)).toBe(401)
  })
})
