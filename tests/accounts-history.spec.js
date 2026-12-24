// Version history, and how far articles have been cut. Needs a database, like
// accounts.spec.js.
import { test, expect } from '@playwright/test'
import pg from 'pg'
import { signIn, rows, status, write } from './account-helpers'
import { openApp, editor, openSection, openTracked, REAL_BROWSER } from './helpers'

const listed = page => page.locator('.version')
const preview = page => page.locator('.version-text')
const openHistory = page => page.locator('.history').click()
const passage = (word, count) => Array(count).fill(word).join(' ')

async function sql(query, values) {
  const client = new pg.Client({ connectionString: process.env.TEST_DATABASE_URL })
  await client.connect()
  try {
    return (await client.query(query, values)).rows
  } finally {
    await client.end()
  }
}

const library = async page => (await page.request.get('/api/library')).json()
const versionsOf = async (page, id) => (await page.request.get(`/api/articles/${id}/versions`)).json()
const bodyOf = async (page, id) => (await (await page.request.get(`/api/versions/${id}`)).json()).body
const bodies = async (page, id) => Promise.all((await versionsOf(page, id)).map(version => bodyOf(page, version.id)))

// As if the article was started, and its versions kept, some time ago.
async function age(id, interval) {
  await sql(`update articles set created_at = created_at - $2::interval, updated_at = updated_at - $2::interval where id = $1`, [id, interval])
  await sql(`update article_versions set kept_at = kept_at - $2::interval, written_at = written_at - $2::interval where article_id = $1`, [id, interval])
}

test.describe('in the app', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page)
    await signIn(page)
  })

  test('a cut passage can be found and restored, and so can what replaced it', async ({ page }) => {
    const long = `Keep this. ${passage('gone', 29)} gone.`
    await write(page, long)
    await write(page, 'Keep this. And this is new.')
    await openHistory(page)
    await expect(listed(page)).toHaveText([/32 words, longest draft/])
    await expect(preview(page)).toHaveText(long)
    await expect(preview(page).locator('mark')).toHaveText(`${passage('gone', 29)} gone.`)
    await page.getByRole('button', { name: 'Restore this version' }).click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(editor(page)).toHaveText(long)
    await expect(status(page)).toHaveText('Saved')

    await openHistory(page)
    await expect(listed(page)).toHaveCount(2)
    await listed(page).filter({ hasText: '6 words' }).click()
    await expect(preview(page)).toHaveText('Keep this. And this is new.')
    await page.getByRole('button', { name: 'Restore this version' }).click()
    await expect(editor(page)).toHaveText('Keep this. And this is new.')
    await expect(status(page)).toHaveText('Saved')
    await page.reload()
    await expect(editor(page)).toHaveText('Keep this. And this is new.')
  })

  test('restoring straight after typing keeps what was just typed, and can be undone', async ({ page }) => {
    await write(page, passage('old', 30))
    await write(page, 'Newer')
    await page.keyboard.type(' and newest')
    await openHistory(page)
    await expect(preview(page)).toHaveText(passage('old', 30))
    await page.getByRole('button', { name: 'Restore this version' }).click()
    await expect(editor(page)).toHaveText(passage('old', 30))
    await expect(status(page)).toHaveText('Saved')
    const { articles: [article] } = await library(page)
    expect(await bodies(page, article.id)).toContain('Newer and newest')
    await editor(page).click()
    await page.keyboard.press('ControlOrMeta+Z')
    await expect(editor(page)).toHaveText('Newer and newest')
  })

  test('nothing is restored when the current version cannot be kept', async ({ page }) => {
    await write(page, passage('old', 30))
    await write(page, 'Newer')
    await openHistory(page)
    await expect(preview(page)).toHaveText(passage('old', 30))
    await page.route('**/api/articles/*/versions', route => route.abort())
    await page.getByRole('button', { name: 'Restore this version' }).click()
    await expect(page.getByRole('alert')).toContainText("didn't work")
    await expect(editor(page)).toHaveText('Newer')
  })

  test('an article without earlier versions says when they are kept', async ({ page }) => {
    await expect(page.locator('.history')).toHaveCount(0)
    await write(page, 'Just started')
    await openHistory(page)
    await expect(page.getByRole('dialog')).toContainText('No earlier versions yet')
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('history survives deleting and undoing', async ({ page }) => {
    await write(page, passage('old', 30))
    await write(page, 'Short now')
    await page.getByLabel('Delete Short now').click()
    await expect(rows(page)).toHaveCount(0)
    await page.locator('#articles').getByText('Undo').click()
    await rows(page).getByText('Short now').click()
    await openHistory(page)
    await expect(preview(page)).toHaveText(passage('old', 30))
  })

  test('words cut are counted from the longest draft', async ({ page }) => {
    await write(page, passage('one', 10))
    await write(page, passage('one', 40))
    await expect(page.locator('.words-cut')).toHaveCount(0)
    // A small trim isn't worth pointing out in the list.
    await write(page, passage('one', 35))
    await expect(page.locator('#articles .words-cut')).toHaveCount(0)
    await write(page, passage('one', 30))
    await expect(page.locator('#articles .words-cut')).toHaveText('40 down to 30 words')
    await openSection(page, 'Word Count')
    await expect(page.locator('#word-count .words-cut')).toHaveText('10 (25%)')
    await page.reload()
    await expect(page.locator('#articles .words-cut')).toHaveText('40 down to 30 words')
    await page.getByText('New article', { exact: true }).click()
    await expect(page.locator('#word-count .words-cut')).toHaveCount(0)
  })

  test('works on a phone without sideways scrolling', async ({ page }) => {
    await write(page, passage('old', 30))
    await write(page, 'Short now')
    await page.setViewportSize({ width: 390, height: 750 })
    await openHistory(page)
    await expect(preview(page)).toHaveText(passage('old', 30))
    const button = page.getByRole('button', { name: 'Restore this version' })
    await expect(button).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
    await button.click()
    await expect(editor(page)).toHaveText(passage('old', 30))
  })
})

test.describe('which versions are kept', () => {
  let id, revision, save
  test.beforeEach(async ({ page }) => {
    await openApp(page)
    await signIn(page)
    id = crypto.randomUUID()
    revision = null
    save = async body => {
      const response = await page.request.put(`/api/articles/${id}`, { data: { body, revision } })
      expect(response.status()).toBe(200)
      return ({ revision } = await response.json())
    }
  })

  test('not every save, but one every ten minutes', async ({ page }) => {
    await save('a')
    await save('a b')
    await save('a b c')
    expect(await versionsOf(page, id)).toEqual([])
    await age(id, '11 minutes')
    await save('a b c d')
    await save('a b c d e')
    expect(await bodies(page, id)).toEqual(['a b c'])
    await age(id, '11 minutes')
    await save('a b c d e f')
    expect(await bodies(page, id)).toEqual(['a b c d e', 'a b c'])
  })

  test('the longest draft, once, however slowly it is cut', async ({ page }) => {
    await save('a b c d')
    await save('a b c')
    await save('a b')
    expect(await bodies(page, id)).toEqual(['a b c d'])
    // A longer draft takes its place.
    await save('a b c d e f')
    await save('a b c d e')
    expect(await bodies(page, id)).toEqual(['a b c d e f'])
    expect((await library(page)).articles[0]).toMatchObject({ words: 5, longestWords: 6 })
  })

  test('text pasted over, even by something longer, but not text moved around', async ({ page }) => {
    const first = Array.from({ length: 30 }, (_, i) => `first${i}`)
    await save(first.join(' '))
    await save(first.toReversed().join(' '))
    expect(await versionsOf(page, id)).toEqual([])
    await save(passage('second', 60))
    expect(await bodies(page, id)).toEqual([first.toReversed().join(' ')])
  })

  test('at most fifty, and always the longest', async ({ page }) => {
    await save(passage('long', 100))
    for (let i = 0; i < 55; i++) await save(passage(`w${i}`, 25))
    const versions = await versionsOf(page, id)
    expect(versions).toHaveLength(51)
    expect(versions.at(-1).words).toBe(100)
    expect(await bodyOf(page, versions[0].id)).toBe(passage('w53', 25))
  })

  test('the current one on request, without repeats', async ({ page }) => {
    await save('as it is')
    for (let i = 0; i < 2; i++) expect((await page.request.post(`/api/articles/${id}/versions`)).status()).toBe(200)
    expect(await bodies(page, id)).toEqual(['as it is'])
  })
})

test('versions are private, and go when the article or the account does', async ({ page, browser, baseURL }) => {
  await openApp(page)
  const email = await signIn(page)
  await write(page, `Secret ${passage('draft', 30)}`)
  await write(page, 'Short')
  const { articles: [{ id }] } = await library(page)
  const [version] = await versionsOf(page, id)
  const left = async () => (await sql('select from article_versions where article_id = $1', [id])).length

  const context = await browser.newContext({ baseURL })
  const other = await context.newPage()
  const attempts = [['get', `versions/${version.id}`], ['post', `articles/${id}/versions`], ['post', `articles/${id}/undelete`]]
  for (const [method, path] of attempts) expect((await other.request[method](`/api/${path}`)).status(), path).toBe(401)
  expect((await other.request.get(`/api/articles/${id}/versions`)).status()).toBe(401)
  await openApp(other)
  await signIn(other)
  for (const [method, path] of attempts) expect((await other.request[method](`/api/${path}`)).status(), path).toBe(404)
  expect(await versionsOf(other, id)).toEqual([])

  // Deleted articles can't be read, and are really gone after a day.
  expect((await page.request.delete(`/api/articles/${id}`)).status()).toBe(200)
  expect((await page.request.get(`/api/articles/${id}`)).status()).toBe(404)
  expect((await page.request.get(`/api/versions/${version.id}`)).status()).toBe(404)
  expect(await versionsOf(page, id)).toEqual([])
  await library(page)
  expect(await left()).toBe(1)
  await sql("update articles set deleted_at = deleted_at - interval '25 hours' where id = $1", [id])
  await library(page)
  expect(await left()).toBe(0)

  await page.reload()
  await write(page, passage('again', 30))
  await write(page, 'Short')
  const kept = () => sql('select from article_versions v join articles a on a.id = v.article_id join "user" u on u.id = a.user_id where u.email = $1', [email])
  expect(await kept()).toHaveLength(1)
  // An account takes everything with it straight away, deleted articles included.
  const { articles: [open] } = await library(page)
  const deleted = crypto.randomUUID()
  for (const [body, revision] of [[passage('more', 30), null], ['Short', 1]]) {
    expect((await page.request.put(`/api/articles/${deleted}`, { data: { body, revision } })).status()).toBe(200)
  }
  expect((await page.request.delete(`/api/articles/${deleted}`)).status()).toBe(200)
  expect(await kept()).toHaveLength(2)
  expect((await page.request.delete('/api/account')).status()).toBe(200)
  const ids = [[open.id, deleted]]
  expect(await sql('select from articles where id = any($1)', ids)).toHaveLength(0)
  expect(await sql('select from article_versions where article_id = any($1)', ids)).toHaveLength(0)
  await context.close()
})

test.describe('analytics', () => {
  test.use({ userAgent: REAL_BROWSER })

  test('and replays never include old versions', async ({ page, baseURL }) => {
    const { sent, named, replayed } = await openTracked(page, baseURL.replace('localhost', '127.0.0.1'))
    await signIn(page)
    await write(page, passage('Secretversion', 30))
    await write(page, 'Short')
    await openHistory(page)
    await listed(page).first().click()
    await preview(page).click()
    await page.getByRole('button', { name: 'Restore this version' }).click()
    await expect.poll(() => named('version restored').length, { timeout: 15000 }).toBe(1)
    expect(named('history opened')).toEqual([expect.objectContaining({ versions: 1 })])
    // The dialog was recorded, without what was in it.
    await replayed('modal-title')
    expect(sent()).not.toContain('secretversion')
  })
})
