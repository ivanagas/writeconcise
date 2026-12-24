// Signing in, and what is saved to an account. Runs against a real database
// when TEST_DATABASE_URL is set. Every test uses its own new account.
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import pg from 'pg'
import { test, expect } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'
import { openApp, editor, addKeyword, openSection, openTracked, paste, REAL_BROWSER } from './helpers'

const newEmail = () => `test-${randomUUID()}@example.com`
const chips = page => page.locator('.keyword-input__keyword')
const rows = page => page.locator('#articles .article')
const status = page => page.locator('.save-status')
const signedInAs = page => page.locator('.account-email')

async function codeFor(email) {
  let code
  await expect.poll(async () => {
    const emails = await (await fetch('http://127.0.0.1:8099')).json()
    code = emails.findLast(({ to }) => to[0] === email)?.text.match(/\d{6}/)?.[0]
    return code
  }).toBeTruthy()
  return code
}

// Through the dialog, like a person would.
async function signIn(page, email = newEmail()) {
  await page.getByText('Sign in', { exact: true }).click()
  await page.getByLabel('Email').fill(email)
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Code')).toBeFocused()
  await page.keyboard.type(await codeFor(email))
  await page.keyboard.press('Enter')
  await expect(signedInAs(page)).toHaveText(email)
  return email
}

async function write(page, text) {
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.type(text)
  await expect(status(page)).toHaveText('Saved')
}

// Another tab or device of the same person.
async function secondTab(page) {
  const other = await page.context().newPage()
  await other.route(/posthog\.com/, route => route.abort())
  await other.goto('/')
  await expect(signedInAs(other)).toBeVisible()
  return other
}

test.describe('signing in', () => {
  test('keeps and saves the work already on the page', async ({ page }) => {
    await openApp(page)
    await addKeyword(page, 'very')
    await editor(page).click()
    await page.keyboard.type('Written before signing in')
    await signIn(page)
    await expect(editor(page)).toHaveText('Written before signing in')
    await expect(chips(page)).toHaveText([/very/])
    await expect(rows(page)).toHaveText([/Written before signing in/])
  })

  test('a wrong code is refused, then the right one works', async ({ page }) => {
    await openApp(page)
    const email = newEmail()
    await page.getByText('Sign in', { exact: true }).click()
    await page.getByLabel('Email').fill(email)
    await page.getByText('Email me a code').click()
    const code = await codeFor(email)
    await page.getByLabel('Code').fill(code === '111111' ? '222222' : '111111')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('alert')).toContainText("isn't right")
    await expect(signedInAs(page)).toHaveCount(0)
    await page.getByLabel('Code').fill(` ${code} `)
    await page.keyboard.press('Enter')
    await expect(signedInAs(page)).toHaveText(email)
  })

  test('says so when the email cannot be sent', async ({ page }) => {
    await openApp(page)
    await page.getByText('Sign in', { exact: true }).click()
    await page.getByLabel('Email').fill('unsendable@example.com')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('alert')).toContainText("couldn't send the email")
    await expect(page.getByLabel('Email')).toBeFocused()
  })

  test('signing out saves, clears the editor and stops access', async ({ page }) => {
    await openApp(page)
    const email = await signIn(page)
    await editor(page).click()
    await page.keyboard.type('Private draft')
    await page.getByText('Sign out').click()
    await expect(page.getByText('Sign in', { exact: true })).toBeVisible()
    await expect(editor(page)).toHaveText('')
    await expect(rows(page)).toHaveCount(0)
    expect((await page.request.get('/api/library')).status()).toBe(401)
    await signIn(page, email)
    await expect(rows(page)).toHaveText([/Private draft/])
  })

  test('visitors who are not signed in never call the server', async ({ page }) => {
    const calls = []
    page.on('request', request => request.url().includes('/api/') && calls.push(request.url()))
    await openApp(page)
    await editor(page).click()
    await page.keyboard.type('Just visiting')
    await page.waitForTimeout(1200)
    expect(calls).toEqual([])
  })
})

test.describe('articles', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page)
    await signIn(page)
  })

  test('are saved while writing and still open after a reload, without a warning', async ({ page }) => {
    await write(page, 'First line\nSecond line')
    await page.reload()
    await expect(rows(page)).toHaveText([/First line/])
    await expect.poll(() => editor(page).evaluate(el => el.innerText.trimEnd())).toBe('First line\nSecond line')
    await write(page, 'Changed')
    await expect(rows(page)).toHaveText([/Changed/])
  })

  test('start new, switch between and keep apart', async ({ page }) => {
    await write(page, 'Article one')
    await page.getByText('New article', { exact: true }).click()
    await expect(editor(page)).toHaveText('')
    await write(page, 'Article two')
    await expect(rows(page)).toHaveText([/Article two/, /Article one/])
    await rows(page).getByText('Article one').click()
    await expect(editor(page)).toHaveText('Article one')
    // Undo must not bring the other article's text into this one.
    await editor(page).click()
    await page.keyboard.press('ControlOrMeta+Z')
    await expect(editor(page)).toHaveText('Article one')
    await page.keyboard.press('End')
    await page.keyboard.type(' again')
    await expect(rows(page)).toHaveText([/Article one again/, /Article two/])
  })

  test('switching straight after typing loses nothing', async ({ page }) => {
    await write(page, 'Older')
    await page.getByText('New article', { exact: true }).click()
    await editor(page).click()
    await page.keyboard.type('Typed a moment ago')
    await rows(page).getByText('Older').click()
    await expect(editor(page)).toHaveText('Older')
    await rows(page).getByText('Typed a moment ago').click()
    await expect(editor(page)).toHaveText('Typed a moment ago')
  })

  test('can be deleted and brought back', async ({ page }) => {
    await write(page, 'Delete me')
    await page.getByLabel('Delete Delete me').click()
    await expect(rows(page)).toHaveCount(0)
    await expect(editor(page)).toHaveText('')
    await page.locator('#articles').getByText('Undo').click()
    await rows(page).getByText('Delete me').click()
    await expect(editor(page)).toHaveText('Delete me')
  })

  test('emptying the editor does not empty the saved article', async ({ page }) => {
    await write(page, 'Keep this')
    await page.keyboard.press('ControlOrMeta+A')
    await page.keyboard.press('Delete')
    await page.waitForTimeout(1200)
    await page.reload()
    await expect(editor(page)).toHaveText('Keep this')
  })

  test('the example is not saved', async ({ page }) => {
    await page.locator('.try-example').click()
    await page.waitForTimeout(1200)
    await expect(rows(page)).toHaveCount(0)
  })

  test('replacing the text from Highlight starts another article', async ({ page }) => {
    await write(page, 'The original')
    await page.getByPlaceholder('Enter a word or phrase').fill('This is a whole sentence that belongs in the editor.')
    await page.keyboard.press('Enter')
    await page.getByText('Replace editor text').click()
    await expect(rows(page)).toHaveText([/This is a whole sentence/, /The original/])
  })

  test('changed in two places, both versions are kept', async ({ page }) => {
    await write(page, 'Shared')
    const other = await secondTab(page)
    await rows(other).getByText('Shared').click()
    await write(other, 'From the other tab')
    await write(page, 'From this tab')
    await expect(page.getByRole('alert')).toContainText('saved as a new article')
    await other.reload()
    await expect(rows(other)).toHaveText([/From this tab/, /From the other tab/])
  })

  test('a save that fails is tried again, and closing warns until it works', async ({ page }) => {
    await write(page, 'Online')
    let failing = true
    await page.route('**/api/articles/*', async route => {
      // The save goes through, but its answer is lost.
      if (failing) await route.fetch()
      return failing ? route.abort() : route.continue()
    })
    await page.keyboard.type(' then offline')
    await expect(status(page)).toHaveText(/Not saved/)
    const warns = () => page.evaluate(() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true })))
    expect(await warns()).toBe(true)
    await page.keyboard.type(' and more')
    failing = false
    await expect(status(page)).toHaveText('Saved', { timeout: 10_000 })
    expect(await warns()).toBe(false)
    await expect(rows(page)).toHaveText([/Online then offline and more/])
    await expect(page.getByRole('alert')).toHaveCount(0)
  })

  test('an expired sign-in keeps the text, and signing in again saves it', async ({ page }) => {
    const email = await signedInAs(page).textContent()
    await write(page, 'Before')
    await page.context().clearCookies()
    await page.keyboard.type(' and after')
    await expect(page.getByRole('alert')).toContainText('You were signed out')
    await expect(editor(page)).toHaveText('Before and after')
    await signIn(page, email)
    await expect(rows(page)).toHaveText([/Before and after/])
  })
})

test.describe('downloading every article', () => {
  const downloadAll = page => page.locator('.export-all')

  async function unzipped(page) {
    const [download] = await Promise.all([page.waitForEvent('download'), downloadAll(page).click()])
    expect(download.suggestedFilename()).toBe('Write Concise articles.zip')
    const files = unzipSync(new Uint8Array(await readFile(await download.path())))
    return Object.fromEntries(Object.entries(files).map(([name, data]) => [name, strFromU8(data)]))
  }

  test.beforeEach(async ({ page }) => {
    await openApp(page)
    await signIn(page)
  })

  test('gives one file each, with the latest typing and work from other tabs', async ({ page }) => {
    await expect(downloadAll(page)).toHaveCount(0)
    await write(page, '# Café notes\n\n* one\n* **two**')
    const other = await secondTab(page)
    await write(other, 'café notes')
    await page.getByText('New article', { exact: true }).click()
    await editor(page).click()
    await page.keyboard.type('Typed a moment ago')
    expect(await unzipped(page)).toEqual({
      'Typed a moment ago.md': 'Typed a moment ago',
      'café notes.md': 'café notes',
      'Café notes (2).md': '# Café notes\n\n* one\n* **two**',
    })
  })

  test('includes text that is too long to save', async ({ page }) => {
    await write(page, 'Saved')
    await page.getByText('New article', { exact: true }).click()
    const long = 'x'.repeat(500_001)
    await paste(editor(page), { text: long })
    await expect(status(page)).toHaveText('Too long to save', { timeout: 15000 })
    const files = await unzipped(page)
    expect(Object.keys(files)).toHaveLength(2)
    expect(files[`${'x'.repeat(60)}.md`] === long).toBe(true)
  })

  test('says so when an article cannot be loaded, rather than leaving it out', async ({ page }) => {
    await write(page, 'Only one')
    await page.route('**/api/articles/*', route => route.abort())
    await downloadAll(page).click()
    await expect(page.locator('#articles').getByRole('alert')).toContainText("Couldn't download")
    await page.unroute('**/api/articles/*')
    expect(await unzipped(page)).toEqual({ 'Only one.md': 'Only one' })
    await expect(page.locator('#articles').getByRole('alert')).toHaveCount(0)
  })
})

test('deleting an account removes everything in it, and nothing else', async ({ page, browser, baseURL }) => {
  const other = await (await browser.newContext({ baseURL })).newPage()
  await openApp(other)
  await signIn(other)
  await write(other, 'Not mine to delete')

  await openApp(page)
  await addKeyword(page, 'very')
  const email = await signIn(page)
  await write(page, 'Delete this')
  await page.getByText('Save these words as a set').click()
  await page.getByLabel('Set name').fill('Mine')
  await page.keyboard.press('Enter')
  await openSection(page, 'New Article Defaults')
  await page.getByText('Use my current settings').click()
  await expect(page.locator('#defaults li')).toHaveCount(3)
  const { user } = await (await page.request.get('/api/library')).json()
  const cookies = await page.context().cookies()
  // Leaves a code waiting, which is kept under the email address.
  await page.request.post('/api/auth/email-otp/send-verification-otp', { data: { email, type: 'sign-in' }, headers: { origin: baseURL } })

  // Asked first, and Cancel means no.
  await signedInAs(page).click()
  await page.getByText('Delete account').click()
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.getByText('Delete account').click()
  await page.getByText('Delete everything').click()
  await expect(page.getByRole('dialog')).toContainText('have been deleted')
  await page.getByRole('button', { name: 'Close' }).click()
  await expect(page.getByText('Sign in', { exact: true })).toBeVisible()
  await expect(editor(page)).toHaveText('')

  const database = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL })
  await database.connect()
  for (const [table, column, value] of [
    ['"user"', 'id', user.id], ['session', '"userId"', user.id], ['account', '"userId"', user.id],
    ['articles', 'user_id', user.id], ['highlight_sets', 'user_id', user.id], ['defaults', 'user_id', user.id],
    ['verification', 'identifier', `sign-in-otp-${email}`],
  ]) {
    const { rowCount } = await database.query(`select 1 from ${table} where ${column} = $1`, [value])
    expect(rowCount, table).toBe(0)
  }
  await database.end()

  // The old sign-in is worthless, and the same email starts afresh.
  await page.context().addCookies(cookies)
  expect((await page.request.get('/api/library')).status()).toBe(401)
  await page.context().clearCookies()
  await signIn(page, email)
  await expect(rows(page)).toHaveCount(0)
  await other.reload()
  await expect(rows(other)).toHaveText([/Not mine to delete/])
})

test.describe('highlight sets', () => {
  test('save, reuse, replace, delete and undo', async ({ page }) => {
    await openApp(page)
    await signIn(page)
    const sets = page.locator('.highlight-set')
    const save = async (name, button) => {
      await page.getByText('Save these words as a set').click()
      await page.getByLabel('Set name').fill(name)
      await page.locator('.highlight-sets').getByRole('button', { name: button, exact: true }).click()
    }
    await addKeyword(page, 'very')
    await addKeyword(page, 'a, number')
    await save('Blog', 'Save')
    await expect(sets).toHaveText([/\+ Blog \(3\)/])

    await page.locator('.hightlight-btn').getByText('Clear').click()
    await addKeyword(page, 'just')
    await sets.getByText('Blog').click()
    await expect(chips(page)).toHaveText([/just/, /a/, /number/, /very/])
    await save('blog', 'Replace')
    await expect(sets).toHaveText([/\+ blog \(4\)/])

    await page.reload()
    await expect(sets).toHaveText([/\+ blog \(4\)/])
    await page.getByLabel('Delete the set blog').click()
    await expect(sets).toHaveCount(0)
    await page.locator('.highlight-sets').getByText('Undo').click()
    await expect(sets).toHaveText([/\+ blog \(4\)/])
  })
})

test.describe('frequent words', () => {
  test('come from across articles and can be highlighted', async ({ page }) => {
    await openApp(page)
    await signIn(page)
    await write(page, 'Leverage synergy synergy synergy')
    await page.getByText('New article', { exact: true }).click()
    await write(page, 'We leverage what we leverage')
    await openSection(page, 'Your Frequent Words')
    const found = page.locator('.frequent-word')
    await expect(found).toHaveText([/\+ leverage \(3\)/])
    await found.click()
    await expect(chips(page)).toHaveText([/leverage/])
  })
})

test.describe('defaults', () => {
  test('apply to new articles and new visits, but not to a reload', async ({ page }) => {
    await openApp(page)
    await addKeyword(page, 'very')
    await page.evaluate(() => localStorage.setItem('wordTarget', '300'))
    await page.reload()
    await openSection(page, 'More Checks')
    await page.locator('label[for=passiveSwitch]').click()
    await signIn(page)
    await openSection(page, 'New Article Defaults')
    await page.getByText('Use my current settings').click()
    await expect(page.locator('#defaults li')).toHaveText(['1 highlighted word', 'Passive voice', '300 word limit'])

    await addKeyword(page, 'just')
    await page.locator('label[for=passiveSwitch]').click()
    await write(page, 'Something')
    await page.reload()
    await expect(editor(page)).toHaveText('Something')
    await expect(chips(page)).toHaveCount(2)

    await page.getByText('New article', { exact: true }).click()
    await expect(chips(page)).toHaveText([/very/])
    await openSection(page, 'More Checks')
    await expect(page.locator('#passiveSwitch')).toBeChecked()

    await addKeyword(page, 'really')
    const visit = await secondTab(page)
    await expect(chips(visit)).toHaveText([/very/])
    await expect(visit.locator('#wordTarget')).toHaveValue('300')
  })
})

test('one person cannot see, change or delete what another saved', async ({ browser, baseURL }) => {
  const open = async () => {
    const context = await browser.newContext({ baseURL })
    const page = await context.newPage()
    await openApp(page)
    await signIn(page)
    return page
  }
  const [ann, ben] = await Promise.all([open(), open()])
  await addKeyword(ann, 'annword')
  await ann.getByText('Save these words as a set').click()
  await ann.getByLabel('Set name').fill('Ann set')
  await ann.keyboard.press('Enter')
  await expect(ann.locator('.highlight-set')).toHaveCount(1)
  await openSection(ann, 'New Article Defaults')
  await ann.getByText('Use my current settings').click()
  await expect(ann.locator('#defaults li')).toHaveCount(3)
  await write(ann, 'Annsecret annsecret annsecret')
  const before = await (await ann.request.get('/api/library')).json()
  const { id, revision } = before.articles[0]

  const api = ben.request
  expect((await api.get(`/api/articles/${id}`)).status()).toBe(404)
  for (const attempt of [revision, null]) {
    expect((await api.put(`/api/articles/${id}`, { data: { body: 'Taken', revision: attempt } })).status()).toBe(409)
  }
  expect((await api.delete(`/api/articles/${id}`)).status()).toBe(404)
  await api.delete(`/api/sets/${before.sets[0].id}`)
  await api.delete('/api/defaults')
  const bens = await (await api.get('/api/library')).json()
  expect(bens).toMatchObject({ articles: [], sets: [], defaults: null })
  expect(await (await api.get('/api/words')).json()).toEqual([])

  expect(await (await ann.request.get('/api/library')).json()).toEqual(before)
  expect((await (await ann.request.get(`/api/articles/${id}`)).json()).body).toBe('Annsecret annsecret annsecret')
})

test.describe('analytics', () => {
  test.use({ userAgent: REAL_BROWSER })

  test('and replays never include the email, writing, titles, set names or frequent words', async ({ page, baseURL }) => {
    const { sent, named, replayed } = await openTracked(page, baseURL.replace('localhost', '127.0.0.1'))
    const email = await signIn(page)
    for (const text of ['Secrettitle one', 'Secrettitle secrettitle']) {
      if (text !== 'Secrettitle one') await page.getByText('New article', { exact: true }).click()
      await write(page, text)
    }
    await rows(page).getByText('Secrettitle one').click()
    await expect(editor(page)).toHaveText('Secrettitle one')
    for (const link of ['.export-article', '.export-all']) {
      await Promise.all([page.waitForEvent('download'), page.locator(link).click()])
    }
    await addKeyword(page, 'plain')
    await page.getByText('Save these words as a set').click()
    await page.getByLabel('Set name').fill('Secretset')
    await page.keyboard.press('Enter')
    await page.locator('.highlight-set .name').click()
    await openSection(page, 'Your Frequent Words')
    await page.locator('.frequent-word').click()
    await signedInAs(page).click()
    await page.getByRole('button', { name: 'Close' }).click()
    await page.getByText('Sign out').click()
    await expect.poll(() => named('signed out').length, { timeout: 15000 }).toBe(1)
    for (const name of ['signed in', 'article opened', 'article exported', 'all articles exported', 'highlight set saved', 'frequent word added']) {
      expect(named(name), name).toHaveLength(1)
    }
    await replayed("Uncommon words you've used")
    for (const secret of [email, 'secrettitle', 'secretset']) expect(sent()).not.toContain(secret)
  })
})

test('the server refuses requests without a sign-in, and input it does not expect', async ({ page, request }) => {
  const id = randomUUID()
  for (const [method, path] of [['GET', 'library'], ['GET', 'words'], ['GET', `articles/${id}`], ['PUT', `articles/${id}`], ['DELETE', `articles/${id}`], ['PUT', 'sets'], ['PUT', 'defaults']]) {
    expect((await request.fetch(`/api/${path}`, { method })).status(), `${method} ${path}`).toBe(401)
  }
  await openApp(page)
  await signIn(page)
  const put = (path, data) => page.request.put(`/api/${path}`, { data }).then(response => response.status())
  expect(await put(`articles/${id}`, { body: 'x'.repeat(500_001), revision: null })).toBe(400)
  expect(await put('articles/not-an-id', { body: 'x', revision: null })).toBe(404)
  expect(await put('defaults', { words: [], checks: ['nonsense'], wordLimit: null })).toBe(400)
  expect(await put(`articles/${id}`, { body: 'null\0character', revision: null })).toBe(200)
})
