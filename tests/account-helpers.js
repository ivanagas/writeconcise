// For the tests that sign in. Each uses its own new account.
import { randomUUID } from 'node:crypto'
import { expect } from '@playwright/test'
import { editor } from './helpers'

const newEmail = () => `test-${randomUUID()}@example.com`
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

export { newEmail, codeFor, signIn, rows, status, signedInAs, write, secondTab }
