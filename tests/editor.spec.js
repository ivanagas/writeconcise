const { test, expect } = require('@playwright/test')
const { openApp, editor, overlay, clearEditor, expectInSync, paste: pasteInto } = require('./helpers')

const paste = (page, data) => pasteInto(editor(page), data)

test.beforeEach(async ({ page }) => {
  await openApp(page)
})

test('starts with an empty editor and a placeholder', async ({ page }) => {
  await expect(editor(page)).toHaveText('')
  await expect(overlay(page)).toHaveText('')
  const placeholder = await editor(page).evaluate(el => getComputedStyle(el, '::before').content)
  expect(placeholder).toContain('Paste or write your text here')
  await expect(page.getByText('Try an example')).toBeVisible()
})

test('Try an example loads the example and highlights it', async ({ page }) => {
  await page.getByText('Try an example').click()
  await expect(editor(page)).toContainText('It is a nice thing to write very concisely.')
  await expect(overlay(page).locator('span.text-danger').first()).toBeVisible()
  await expectInSync(page)
  await expect(page.getByText('Try an example')).toBeHidden()
  await expect(page.locator('.editor-actions .clear-text')).toBeVisible()
})

test.describe('typing', () => {
  test('typed text appears in the overlay', async ({ page }) => {
    await clearEditor(page)
    await page.keyboard.type('Hello there, this is a test.')
    await expect(editor(page)).toHaveText('Hello there, this is a test.')
    await expect(overlay(page)).toHaveText('Hello there, this is a test.')
  })

  test('multiple lines stay in sync', async ({ page }) => {
    await clearEditor(page)
    await page.keyboard.type('First line')
    await page.keyboard.press('Enter')
    await page.keyboard.type('Second line')
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    await page.keyboard.type('Third line after a blank')
    await expectInSync(page)
    await expect(overlay(page)).toContainText('Third line after a blank')
  })

  test('editing in the middle of text stays in sync', async ({ page }) => {
    await clearEditor(page)
    await page.keyboard.type('The quick fox')
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft')
    await page.keyboard.type('brown ')
    await page.keyboard.press('End')
    await page.keyboard.press('Backspace')
    await expect(overlay(page)).toHaveText('The quick brown fo')
    await expectInSync(page)
  })

  test('html-like text is shown literally, not rendered', async ({ page }) => {
    await clearEditor(page)
    await page.keyboard.type('a <b>bold</b> & "quoted" claim')
    await expect(overlay(page)).toHaveText('a <b>bold</b> & "quoted" claim')
    await expect(overlay(page).locator('b')).toHaveCount(0)
  })

  test('clear text link empties the editor', async ({ page }) => {
    await page.keyboard.type('Some words')
    await page.locator('.editor-actions .clear-text').click()
    await expect(editor(page)).toHaveText('')
    await expect(overlay(page)).toHaveText('')
  })
})

test.describe('pasting', () => {
  test('pasted plain text matches what is shown', async ({ page }) => {
    await clearEditor(page)
    await paste(page, { text: 'Pasted words go here.' })
    await expect(editor(page)).toHaveText('Pasted words go here.')
    await expectInSync(page)
  })

  test('pasted plain text that looks like HTML stays text', async ({ page }) => {
    await clearEditor(page)
    await paste(page, { text: 'a <img src=x onerror="window.__pwned=1"> <b>bold</b> claim' })
    await expect(editor(page).locator('img, b')).toHaveCount(0)
    await expect(overlay(page)).toHaveText('a <img src=x onerror="window.__pwned=1"> <b>bold</b> claim')
    expect(await page.evaluate(() => window.__pwned)).toBeUndefined()
  })

  test('pasting rich text inserts only the plain text', async ({ page }) => {
    await clearEditor(page)
    await paste(page, { text: 'Big red words', html: '<h1 style="color:red">Big <i>red</i> words</h1>' })
    await expect(editor(page).locator('h1, i')).toHaveCount(0)
    await expect(editor(page)).toHaveText('Big red words')
    await expectInSync(page)
  })

  test('pasting multiple paragraphs stays in sync', async ({ page }) => {
    await clearEditor(page)
    await paste(page, { text: 'Paragraph one is here.\n\nParagraph two is here.\nAnd a third line.' })
    await expectInSync(page)
    await expect(overlay(page)).toContainText('Paragraph two is here.')
  })

  test('pasting into the middle of existing text stays in sync', async ({ page }) => {
    await clearEditor(page)
    await page.keyboard.type('Start end')
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft')
    await paste(page, { text: 'middle ' })
    await expect(overlay(page)).toHaveText('Start middle end')
    await expectInSync(page)
  })

  test('overlay and editor take up the same space after a long paste', async ({ page }) => {
    await clearEditor(page)
    const long = Array.from({ length: 15 }, (_, i) => `Sentence number ${i} is fairly long so that it wraps across lines.`).join(' ')
    await paste(page, { text: long + '\n\n' + long })
    await expectInSync(page)
    const [editorHeight, overlayHeight] = await Promise.all([
      editor(page).evaluate(el => el.scrollHeight),
      overlay(page).evaluate(el => el.scrollHeight),
    ])
    expect(Math.abs(editorHeight - overlayHeight)).toBeLessThanOrEqual(2)
  })
})

test('About opens and closes the modal', async ({ page }) => {
  await page.getByText('About', { exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText('What is Write Concise?')
  await expect(dialog.getByRole('link', { name: 'Writing, Briefly by Paul Graham' })).toBeVisible()
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toBeHidden()
})

test('sidebar sections collapse and expand', async ({ page }) => {
  const input = page.getByPlaceholder('Enter a word or phrase')
  await expect(input).toBeVisible()
  await page.locator('h4', { hasText: 'Highlight' }).click()
  await expect(input).toBeHidden()
  await page.locator('h4', { hasText: 'Highlight' }).click()
  await expect(input).toBeVisible()
})
