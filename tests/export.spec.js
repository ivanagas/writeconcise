// Downloading the text in the editor, which works without an account.
import { readFile } from 'node:fs/promises'
import { test, expect } from '@playwright/test'
import { fileName } from '../src/lib/export'
import { openApp, editor, paste } from './helpers'

const MARKDOWN = '# Why *less* is more: a draft\n\n- [link](https://example.com)\n  1. nested_item\n\n```js\nconst a = "<b>" && 1 \\* 2\n```\n\n| a | b |\n|---|---|\n\ttab, trailing spaces  \nCafé 🎉\n'

test('downloads exactly what was written, Markdown included', async ({ page }) => {
  await openApp(page)
  const link = page.getByText('Download .md')
  await expect(link).toHaveCount(0)
  await paste(editor(page), { text: MARKDOWN, html: '<h1>Why <em>less</em></h1>' })
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()])
  expect(download.suggestedFilename()).toBe('Why less is more a draft.md')
  expect(await readFile(await download.path(), 'utf8')).toBe(MARKDOWN)
})

test('names files after the first line, safely on any system', () => {
  expect(fileName('\n\n## Heading\nBody')).toBe('Heading')
  expect(fileName('../../etc/passwd')).toBe('etc passwd')
  expect(fileName('What? "Yes": 1/2...')).toBe('What Yes 1 2')
  expect(fileName('C# tips')).toBe('C# tips')
  expect(fileName('🎉'.repeat(100))).toBe('🎉'.repeat(60))
  expect(fileName('***')).toBe('Untitled')
})
