// Which events reach PostHog, and that people's writing doesn't. Requests are
// decoded and dropped here, so nothing is sent.
import { test, expect } from '@playwright/test'
import { editor, clearEditor, addKeyword, openSection, openTracked, paste, REAL_BROWSER } from './helpers'

test.use({ userAgent: REAL_BROWSER })

test('replays show what people do, without what they write', async ({ page, baseURL }) => {
  const { sent, replayed } = await openTracked(page, baseURL.replace('localhost', '127.0.0.1'))
  await editor(page).click()
  await page.keyboard.type('Secrettyped secrettyped secrettyped was very written.\nSecretline')
  await paste(editor(page), { text: ' secretpasted' })
  await addKeyword(page, 'secretkeyword')
  await page.getByPlaceholder('Enter a word or phrase').fill('secrethalf')
  await page.getByPlaceholder('Enter a word or phrase').fill('')
  await openSection(page, 'More Checks')
  await page.locator('label[for=passiveSwitch]').click()
  await expect(page.locator('.wc-passive').first()).toBeVisible()
  await editor(page).locator('div').first().click()
  await page.locator('.keyword-input__keyword span').click()
  await replayed('Passive voice')
  await replayed('*****')
  await page.locator('h4', { hasText: 'Word Count' }).click()
  await replayed('Highlighted:')
  // A full snapshot of the page as it is now, not only the changes to it.
  await page.reload()
  await page.waitForTimeout(3000)
  // Short keywords are sent on purpose, in the one event that counts them.
  expect(sent('keyword added')).not.toMatch(/secret(typed|line|pasted|keyword|half)/)
})

test('actions are tracked with the same events, without the writing itself', async ({ page, baseURL }) => {
  // The app skips its own events on localhost:8080, so use the IP address.
  const longKeyword = 'unusually longwinded secretphrase somewhere here'
  const { events, named } = await openTracked(page, baseURL.replace('localhost', '127.0.0.1'))
  await addKeyword(page, 'Very')
  await addKeyword(page, longKeyword)
  await page.locator('.filler-preset').click()
  await paste(page.getByPlaceholder('Enter a word or phrase'), { text: 'My secretpatient was seen today. They are doing well.' })
  await clearEditor(page)
  await page.keyboard.type('Banana banana banana secretword.')
  await page.locator('.uncommon-word', { hasText: 'banana' }).click()
  await openSection(page, 'Word Count')
  await page.locator('#wordTarget').fill('3')
  await page.locator('#wordTarget').press('Enter')
  await openSection(page, 'More Checks')
  await page.locator('label[for=passiveSwitch]').click()
  await expect.poll(() => named('check toggled').length, { timeout: 15000 }).toBe(1)

  expect(named('$pageview')).toHaveLength(1)
  expect(named('keyword added')).toEqual([
    expect.objectContaining({ word: 'very' }),
    expect.objectContaining({ word_length: longKeyword.length }),
  ])
  expect(named('filler words added')).toHaveLength(1)
  expect(named('text moved to editor')).toEqual([expect.objectContaining({ mode: 'auto', length: 53 })])
  expect(named('uncommon word added')).toEqual([expect.objectContaining({ word: 'banana' })])
  expect(named('word limit set')).toEqual([expect.objectContaining({ limit: 3 })])
  expect(named('check toggled')).toEqual([expect.objectContaining({ check: 'passive', on: true })])
  expect(JSON.stringify(events)).not.toMatch(/secretpatient|secretword|secretphrase/)
})
