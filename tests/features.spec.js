// Browser tests for the usage-driven features: catching writing pasted into
// Highlight, the filler-words preset and the new More Checks.
const { test, expect } = require('@playwright/test')
const { openApp, editor, overlay, clearEditor, expectInSync, addKeyword, openSection, paste } = require('./helpers')

const essay = 'My interest in biochemistry developed in sixth form. Reading about enzymes made me want to study it further.'
const highlightInput = page => page.getByPlaceholder('Enter a word or phrase')
const chips = page => page.locator('.keyword-input__keyword')

test.beforeEach(async ({ page }) => {
  await openApp(page)
})

test.describe('writing pasted into Highlight', () => {
  test('goes straight into an empty editor', async ({ page }) => {
    await paste(highlightInput(page), { text: essay })
    await expect(editor(page)).toHaveText(essay)
    await expectInSync(page)
    await expect(highlightInput(page)).toHaveValue('')
    await expect(chips(page)).toHaveCount(0)
    await expect(page.locator('.moved-notice')).toContainText('Moved your text into the editor')
  })

  test('asks before replacing text already in the editor', async ({ page }) => {
    await editor(page).click()
    await page.keyboard.type('My first draft.')
    await paste(highlightInput(page), { text: essay })
    const prompt = page.locator('.writing-prompt')
    await expect(prompt).toContainText('That looks like your writing')
    await expect(editor(page)).toHaveText('My first draft.')
    await prompt.getByRole('button', { name: 'Replace editor text' }).click()
    await expect(editor(page)).toHaveText(essay)
    await expect(prompt).toHaveCount(0)
  })

  test('can add to the end of the editor instead', async ({ page }) => {
    await editor(page).click()
    await page.keyboard.type('My first draft.')
    await paste(highlightInput(page), { text: essay })
    await page.getByRole('button', { name: 'Add to the end' }).click()
    await expect(editor(page)).toContainText('My first draft.')
    await expect(editor(page)).toContainText('Reading about enzymes')
    await expectInSync(page)
  })

  test('cancel leaves everything alone', async ({ page }) => {
    await editor(page).click()
    await page.keyboard.type('My first draft.')
    await paste(highlightInput(page), { text: essay })
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(editor(page)).toHaveText('My first draft.')
    await expect(chips(page)).toHaveCount(0)
  })

  test('typing a sentence and pressing Enter is caught too', async ({ page }) => {
    await addKeyword(page, 'This is my whole essay about cells and how they divide.')
    await expect(editor(page)).toHaveText('This is my whole essay about cells and how they divide.')
    await expect(chips(page)).toHaveCount(0)
  })

  test('short words and phrases still paste as keywords', async ({ page }) => {
    await editor(page).click()
    await page.keyboard.type('It is very good.')
    await highlightInput(page).click()
    await paste(highlightInput(page), { text: 'very' })
    // A short paste isn't intercepted, so the browser's own paste runs;
    // synthetic events don't insert text, so type it like a person would.
    await highlightInput(page).fill('very')
    await highlightInput(page).press('Enter')
    await expect(overlay(page).locator('span.text-danger')).toHaveText(['very'])
    await expect(page.locator('.writing-prompt')).toHaveCount(0)
  })
})

test('Filler words adds the preset in one click', async ({ page }) => {
  await editor(page).click()
  await page.keyboard.type('I think this is just really very good, and that is that.')
  await page.locator('.filler-preset').click()
  await expect(overlay(page).locator('span.text-danger')).toHaveText(['I think', 'just', 'really', 'very', 'that', 'that'])
  await expect(chips(page).filter({ hasText: /^\s*x\s+very\s*$/ })).toHaveCount(1)
  // Adding it twice doesn't duplicate chips
  const count = await chips(page).count()
  await page.locator('.filler-preset').click()
  await expect(chips(page)).toHaveCount(count)
})

test('Try It keeps your own text when the editor has some', async ({ page }) => {
  await editor(page).click()
  await page.keyboard.type('My text is very short.')
  await page.locator('.hightlight-btn').getByText('Try It').click()
  await expect(editor(page)).toHaveText('My text is very short.')
  await expect(overlay(page).locator('span.text-danger')).toHaveText(['very'])
})

test.describe('more checks', () => {
  const long = 'This sentence keeps running with many extra words that nobody needs because ' +
    'the writer could not decide where it should finally end so it carried on regardless.'
  const text = `${long} The essay was written quickly. Mitochondria matter. Mitochondria produce energy.`

  test.beforeEach(async ({ page }) => {
    await clearEditor(page)
    await page.keyboard.type(text)
    await openSection(page, 'More Checks')
  })

  test('each check shows a count before it is turned on', async ({ page }) => {
    await expect(page.locator('[data-check=longSentences]')).toHaveText('(1)')
    await expect(page.locator('[data-check=passive]')).toHaveText('(1)')
    await expect(page.locator('[data-check=repeated]')).toHaveText('(2)')
    await expect(overlay(page).locator('span')).toHaveCount(0)
  })

  test('long sentences', async ({ page }) => {
    await page.locator('label[for=longSentencesSwitch]').click()
    await expect(overlay(page).locator('span.wc-long')).toHaveText([long])
    await expectInSync(page)
  })

  test('passive voice', async ({ page }) => {
    await page.locator('label[for=passiveSwitch]').click()
    await expect(overlay(page).locator('span.wc-passive')).toHaveText(['was written'])
  })

  test('repeated words', async ({ page }) => {
    await page.locator('label[for=repeatedSwitch]').click()
    await expect(overlay(page).locator('span.wc-repeat')).toHaveText(['Mitochondria', 'Mitochondria'])
  })

  test('new checks persist across reloads', async ({ page }) => {
    await page.locator('label[for=passiveSwitch]').click()
    await page.reload()
    await openSection(page, 'More Checks')
    await expect(page.locator('#passiveSwitch')).toBeChecked()
    await expect(page.locator('#repeatedSwitch')).not.toBeChecked()
  })

  test('counts update as you edit', async ({ page }) => {
    await editor(page).click()
    await page.keyboard.press('ControlOrMeta+End')
    await page.keyboard.type(' The cake was eaten.')
    await expect(page.locator('[data-check=passive]')).toHaveText('(2)')
  })
})
