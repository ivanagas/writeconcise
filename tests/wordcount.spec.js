const { test, expect } = require('@playwright/test')
const { openApp, editor, clearEditor, addKeyword, openSection } = require('./helpers')

const total = page => page.locator('#word-count').getByText('Total:').locator('span')
const highlighted = page => page.locator('#word-count').getByText('Highlighted:').locator('span')

test.beforeEach(async ({ page }) => {
  await openApp(page)
  await openSection(page, 'Word Count')
  await expect(total(page)).toBeVisible()
})

test('counts words as you type', async ({ page }) => {
  await clearEditor(page)
  await page.keyboard.type('one two three')
  await expect(total(page)).toHaveText('3')
  await page.keyboard.type(' four five')
  await expect(total(page)).toHaveText('5')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await expect(total(page)).toHaveText('4')
})

test('counts highlighted words', async ({ page }) => {
  await clearEditor(page)
  await page.keyboard.type('very good, very nice, not very bad')
  await expect(highlighted(page)).toHaveText('0')
  await addKeyword(page, 'very')
  await expect(highlighted(page)).toHaveText('3')
  await addKeyword(page, 'nice')
  await expect(highlighted(page)).toHaveText('4')
})

test('an empty editor counts 0 words', async ({ page }) => {
  await expect(total(page)).toHaveText('0')
})

test('counts words across line breaks', async ({ page }) => {
  await clearEditor(page)
  await page.keyboard.type('one two')
  await page.keyboard.press('Enter')
  await page.keyboard.type('three')
  await expect(total(page)).toHaveText('3')
})

test.describe('word limit', () => {
  const limit = page => page.locator('#wordTarget')
  const message = page => page.locator('.target-message')

  test('shows how far over and under the limit you are', async ({ page }) => {
    await clearEditor(page)
    await page.keyboard.type('one two three four five six')
    await limit(page).fill('4')
    await limit(page).press('Enter')
    await expect(message(page)).toHaveText('2 over the limit')
    await expect(message(page)).toHaveClass(/text-danger/)

    await editor(page).click()
    await page.keyboard.press('ControlOrMeta+End')
    for (let i = 0; i < 14; i++) await page.keyboard.press('Backspace')
    await expect(total(page)).toHaveText('3')
    await expect(message(page)).toHaveText('1 under the limit')
    await expect(message(page)).toHaveClass(/text-success/)
  })

  test('words over the limit are shaded in the editor', async ({ page }) => {
    const over = page.locator('#input-overlay span.wc-over')
    await clearEditor(page)
    await page.keyboard.type('one two three four five six')
    await expect(over).toHaveCount(0)
    await limit(page).fill('4')
    await limit(page).press('Enter')
    await expect(over).toHaveText(['five six'])

    // Cutting back to the limit removes the shading
    await editor(page).click()
    await page.keyboard.press('ControlOrMeta+End')
    for (let i = 0; i < 9; i++) await page.keyboard.press('Backspace')
    await expect(total(page)).toHaveText('4')
    await expect(over).toHaveCount(0)
  })

  test('the shading survives a reload', async ({ page }) => {
    await limit(page).fill('2')
    await limit(page).press('Enter')
    await page.reload()
    await clearEditor(page)
    await page.keyboard.type('alpha beta gamma delta')
    await expect(page.locator('#input-overlay span.wc-over')).toHaveText(['gamma delta'])
  })

  test('the limit is remembered and opens Word Count on reload', async ({ page }) => {
    await limit(page).fill('500')
    await limit(page).press('Enter')
    await page.reload()
    await expect(limit(page)).toBeVisible()
    await expect(limit(page)).toHaveValue('500')
    await expect(message(page)).toHaveText('500 under the limit')
  })

  test('clearing the limit hides the status', async ({ page }) => {
    await limit(page).fill('10')
    await limit(page).press('Enter')
    await expect(message(page)).toBeVisible()
    await limit(page).fill('')
    await limit(page).press('Enter')
    await expect(message(page)).toHaveCount(0)
  })
})
