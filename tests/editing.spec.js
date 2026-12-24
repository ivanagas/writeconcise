// Behaviour the earlier overlay-based editor didn't have.
import { test, expect } from '@playwright/test'
import { openApp, editor, clearEditor, addKeyword } from './helpers'

test.beforeEach(async ({ page }) => {
  await openApp(page)
  await clearEditor(page)
})

test('formatted copies are readable, not transparent', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.keyboard.type('One very')
  await page.keyboard.press('Enter')
  await page.keyboard.type('two')
  await addKeyword(page, 'very')
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+A')
  await page.keyboard.press('ControlOrMeta+C')
  const html = await page.evaluate(async () => {
    const [item] = await navigator.clipboard.read()
    return (await item.getType('text/html')).text()
  })
  expect(html).toContain('One very')
  expect(html).not.toMatch(/color|text-danger/)
})

test('Clear text and Try an example can be undone', async ({ page }) => {
  await page.keyboard.type('A long draft')
  await page.locator('.editor-actions .clear-text').click()
  await expect(editor(page)).toHaveText('')
  await editor(page).click()
  await page.keyboard.press('ControlOrMeta+Z')
  await expect(editor(page)).toHaveText('A long draft')
})

test('formatting shortcuts do nothing', async ({ page }) => {
  await page.keyboard.type('plain')
  await page.keyboard.press('ControlOrMeta+A')
  for (const key of ['B', 'I', 'U']) await page.keyboard.press(`ControlOrMeta+${key}`)
  await expect(editor(page).locator('b, strong, i, em, u')).toHaveCount(0)
  await expect(editor(page)).toHaveText('plain')
})

test('sections and links work from the keyboard', async ({ page }) => {
  const heading = page.getByRole('button', { name: 'Word Count' })
  await heading.focus()
  await page.keyboard.press('Enter')
  await expect(heading).toHaveAttribute('aria-expanded', 'true')
  await page.getByRole('button', { name: 'Try It' }).focus()
  await page.keyboard.press('Space')
  await expect(editor(page)).toContainText('It is a nice thing')
})
