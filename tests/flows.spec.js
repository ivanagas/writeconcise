// The rest of the main flows: first load, returning visitors, undo, copy,
// leaving the page, the About dialog and keyword entry details.
import { test, expect } from '@playwright/test'
import { openApp, editor, overlay, clearEditor, addKeyword, openSection, expectInSync, paste } from './helpers'

const keywordInput = page => page.getByPlaceholder('Enter a word or phrase')
const chips = page => page.locator('.keyword-input__keyword')
const danger = page => overlay(page).locator('span.text-danger')
const visibleText = page => overlay(page).evaluate(el => el.innerText.replace(/\u00a0/g, ' ').trimEnd())
const stored = (page, key) => page.evaluate(k => localStorage.getItem(k), key)

test.describe('editor', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page)
  })

  test('is focused on load, so you can start typing', async ({ page }) => {
    await expect(editor(page)).toBeFocused()
    await page.keyboard.type('Straight in.')
    await expect(overlay(page)).toHaveText('Straight in.')
  })

  test('typed and pasted blank lines are kept', async ({ page }) => {
    // Lines as drawn: innerText reports blank lines differently per markup.
    const lines = () => overlay(page).evaluate(el => {
      const range = document.createRange()
      range.selectNodeContents(el)
      return Math.round(range.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight))
    })
    await clearEditor(page)
    await page.keyboard.type('One\n\nTwo\nThree')
    await expect.poll(lines).toBe(4)
    await page.keyboard.press('ControlOrMeta+A')
    await paste(editor(page), { text: 'Four\n\n\nFive\nSix' })
    await expect.poll(lines).toBe(5)
  })

  test('repeated spaces are kept', async ({ page }) => {
    await clearEditor(page)
    await page.keyboard.type('two  spaces   three')
    await expect.poll(() => visibleText(page)).toBe('two  spaces   three')
  })

  test('Enter splits a line and Backspace joins it again', async ({ page }) => {
    await clearEditor(page)
    await page.keyboard.type('onetwo')
    for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft')
    await page.keyboard.press('Enter')
    await expect.poll(() => visibleText(page)).toBe('one\ntwo')
    await page.keyboard.press('Backspace')
    await expect.poll(() => visibleText(page)).toBe('onetwo')
  })

  test('typing over a selection replaces it', async ({ page }) => {
    await clearEditor(page)
    await page.keyboard.type('Old words')
    await page.keyboard.press('ControlOrMeta+A')
    await page.keyboard.type('New')
    await expect(overlay(page)).toHaveText('New')
  })

  test('undo and redo', async ({ page }) => {
    await clearEditor(page)
    await page.keyboard.type('Keep this.')
    await page.keyboard.press('ControlOrMeta+A')
    await paste(editor(page), { text: 'Replaced.' })
    await expect(overlay(page)).toHaveText('Replaced.')
    await page.keyboard.press('ControlOrMeta+Z')
    await expect(overlay(page)).toHaveText('Keep this.')
    await page.keyboard.press('ControlOrMeta+Shift+Z')
    await expect(overlay(page)).toHaveText('Replaced.')
  })

  test('copy gives the plain text, line breaks included', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await addKeyword(page, 'very')
    await clearEditor(page)
    await page.keyboard.type('A very\n\nshort note')
    await page.keyboard.press('ControlOrMeta+A')
    await page.keyboard.press('ControlOrMeta+C')
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('A very\n\nshort note')
  })

  test('highlights land on the right words across blank lines', async ({ page }) => {
    await addKeyword(page, 'very')
    await editor(page).click()
    await page.keyboard.type('very\n\n\nnot verygood but very\nend very')
    await expect(danger(page)).toHaveText(['very', 'very', 'very'])
    await expectInSync(page)
  })

  test('cut removes the text', async ({ page }) => {
    await clearEditor(page)
    await page.keyboard.type('Going away')
    await page.keyboard.press('ControlOrMeta+A')
    await page.keyboard.press('ControlOrMeta+X')
    await expect(overlay(page)).toHaveText('')
    await expect(page.getByText('Try an example')).toBeVisible()
  })

  test('the page grows with long text instead of the editor scrolling', async ({ page }) => {
    await paste(editor(page), { text: Array.from({ length: 80 }, (_, i) => `Line ${i}`).join('\n') })
    await expect(overlay(page)).toContainText('Line 79')
    const { pageHeight, last } = await page.evaluate(() => ({
      pageHeight: document.documentElement.scrollHeight,
      last: window.innerHeight,
    }))
    expect(pageHeight).toBeGreaterThan(last * 1.5)
  })
})

test.describe('leaving the page', () => {
  async function dialogsOnClose(page) {
    const types = []
    page.on('dialog', dialog => {
      types.push(dialog.type())
      dialog.accept()
    })
    await page.close({ runBeforeUnload: true })
    if (!page.isClosed()) await page.waitForEvent('close')
    return types
  }

  test('warns when there is text to lose', async ({ page }) => {
    await openApp(page)
    await editor(page).click()
    await page.keyboard.type('Unsaved')
    expect(await dialogsOnClose(page)).toEqual(['beforeunload'])
  })

  test('does not warn when the editor is empty', async ({ page }) => {
    await openApp(page)
    await editor(page).click()
    await page.keyboard.type('Unsaved')
    await page.locator('.editor-actions .clear-text').click()
    expect(await dialogsOnClose(page)).toEqual([])
  })
})

test.describe('returning visitors', () => {
  test('saved keywords, checks and limit from earlier visits still apply', async ({ page }) => {
    await openApp(page, {
      storage: { keywordList: 'very,a number of', highlightLyWords: 'true', highlightPassive: 'false', wordTarget: '6' },
    })
    await expect(chips(page)).toHaveText([/very/, /a number of/])
    await editor(page).click()
    await page.keyboard.type('A number of very good dogs really bark')
    await expect(danger(page)).toHaveText(['A number of', 'very'])
    await expect(overlay(page).locator('span.text-warning')).toHaveText(['really'])
    await expect(overlay(page).locator('span.wc-over')).toHaveText(['really', ' bark'])
    await openSection(page, 'More Checks')
    await expect(page.locator('#lyWordsSwitch')).toBeChecked()
    await expect(page.locator('#passiveSwitch')).not.toBeChecked()
  })

  test('changes to keywords are saved', async ({ page }) => {
    await openApp(page)
    await addKeyword(page, 'good')
    await addKeyword(page, 'nice')
    expect(await stored(page, 'keywordList')).toBe('nice,good')
    await chips(page).filter({ hasText: 'nice' }).locator('span').click()
    expect(await stored(page, 'keywordList')).toBe('good')
    await page.locator('.hightlight-btn').getByText('Clear').click()
    expect(await stored(page, 'keywordList')).toBe('')
    await page.reload()
    await expect(keywordInput(page)).toBeVisible()
    await expect(chips(page)).toHaveCount(0)
  })
})

test.describe('entering keywords', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page)
  })

  test('leaving the input adds the keyword', async ({ page }) => {
    await keywordInput(page).fill('nice')
    await keywordInput(page).blur()
    await expect(chips(page)).toHaveText([/nice/])
    await expect(keywordInput(page)).toHaveValue('')
  })

  test('the same keyword is only added once', async ({ page }) => {
    await addKeyword(page, 'nice')
    await addKeyword(page, 'NICE')
    await expect(chips(page)).toHaveCount(1)
  })

  test('newest keyword comes first', async ({ page }) => {
    await addKeyword(page, 'one')
    await addKeyword(page, 'two')
    await expect(chips(page)).toHaveText([/two/, /one/])
  })

  test('blank input is ignored', async ({ page }) => {
    await addKeyword(page, '   ')
    await expect(chips(page)).toHaveCount(0)
  })

  test('a list with repeats does not break the page', async ({ page }) => {
    await addKeyword(page, 'good, good, nice')
    await addKeyword(page, 'fine')
    await expect(chips(page).first()).toContainText('fine')
    await clearEditor(page)
    await page.keyboard.type('good, nice and fine')
    await expect(danger(page)).toHaveText(['good', 'nice', 'fine'])
  })

  test('Clear and Undo swap places', async ({ page }) => {
    const buttons = page.locator('.hightlight-btn')
    await expect(buttons.getByText('Clear')).toBeHidden()
    await expect(buttons.getByText('Undo')).toBeHidden()
    await addKeyword(page, 'nice')
    await buttons.getByText('Clear').click()
    await expect(buttons.getByText('Clear')).toBeHidden()
    await buttons.getByText('Undo').click()
    await expect(chips(page)).toHaveText([/nice/])
    await expect(buttons.getByText('Undo')).toBeHidden()
  })

  test('the moved-text notice can be dismissed', async ({ page }) => {
    await paste(keywordInput(page), { text: 'This was meant for the editor. It is a whole paragraph.' })
    const notice = page.locator('.moved-notice')
    await notice.getByRole('button', { name: 'Close' }).click()
    await expect(notice).toHaveCount(0)
  })
})

test('uncommon words are counted, sorted, and need three uses', async ({ page }) => {
  await openApp(page)
  await editor(page).click()
  await page.keyboard.type('Mango banana mango banana mango Banana, banana! papaya papaya the the the')
  await expect(page.locator('.uncommon-word')).toHaveText(['+ banana (4)', '+ mango (3)'])
})

test('word limits below 1 are treated as no limit', async ({ page }) => {
  await openApp(page)
  await openSection(page, 'Word Count')
  await page.locator('#wordTarget').fill('5')
  await page.locator('#wordTarget').press('Enter')
  expect(await stored(page, 'wordTarget')).toBe('5')
  await page.locator('#wordTarget').fill('-3')
  await page.locator('#wordTarget').press('Enter')
  await expect(page.locator('.target-status')).toHaveCount(0)
  expect(await stored(page, 'wordTarget')).toBeNull()
})

test('every sidebar section opens and closes, with the same ones open at first', async ({ page }) => {
  await openApp(page)
  const sections = { Highlight: ['#highlight', true], 'Uncommon Words': ['#uncommon', true], 'Word Count': ['#word-count', false], 'More Checks': ['#checks', false] }
  for (const [title, [body, open]] of Object.entries(sections)) {
    const heading = page.getByRole('button', { name: title, exact: true })
    await expect(heading).toHaveAttribute('aria-expanded', String(open))
    const shown = () => page.locator(body).evaluate(el => getComputedStyle(el).display !== 'none')
    expect(await shown()).toBe(open)
    await heading.click()
    await expect.poll(shown).toBe(!open)
    await heading.click()
    await expect.poll(shown).toBe(open)
  }
})

test.describe('About dialog', () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page)
    await page.getByText('About', { exact: true }).click()
  })

  test('closes with Escape', async ({ page }) => {
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('closes when you click outside it, not inside', async ({ page }) => {
    await page.getByRole('dialog').getByText('What is Write Concise?').click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.mouse.click(5, 400)
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('has all its links', async ({ page }) => {
    const hrefs = await page.getByRole('dialog').getByRole('link').evaluateAll(links => links.map(a => a.getAttribute('href')))
    expect(hrefs).toEqual([
      'https://www.orwell.ru/library/essays/politics/english/e_polit/',
      'https://dilbertblog.typepad.com/the_dilbert_blog/2007/06/the_day_you_bec.html',
      'http://paulgraham.com/writing44.html',
      'https://ianvanagas.com/',
      'mailto:ianvanagas@gmail.com',
    ])
  })
})

test('page title and share tags', async ({ page }) => {
  await openApp(page)
  await expect(page).toHaveTitle('Write Concise')
  const meta = name => page.locator(`meta[property="${name}"], meta[name="${name}"]`)
  await expect(meta('description')).toHaveAttribute('content', 'Write Concise is a tool to help you write better by writing less')
  await expect(meta('og:image')).toHaveAttribute('content', 'https://www.writeconcise.com/writeconciseimage.jpeg')
  await expect(meta('twitter:card')).toHaveAttribute('content', 'summary_large_image')
})
