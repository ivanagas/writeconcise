import { AsyncLocalStorage } from 'node:async_hooks'

const FROM = 'Write Concise <login@writeconcise.com>'

async function send(email: string, code: string) {
  const key = process.env.RESEND_API_KEY
  if (!key) {
    if (process.env.VERCEL) throw new Error('RESEND_API_KEY is not set')
    console.log(`Sign-in code for ${email}: ${code}`)
    return
  }
  // The tests set RESEND_URL to catch the emails.
  const response = await fetch(process.env.RESEND_URL ?? 'https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: FROM,
      to: [email],
      subject: `${code} is your Write Concise code`,
      text: `Your Write Concise sign-in code is ${code}. It works for 10 minutes.\n\nIf you didn't ask for it, you can ignore this email.`,
    }),
  })
  if (!response.ok) throw new Error(`Resend answered ${response.status}`)
}

// Better Auth reports success even when the email couldn't be sent, so each
// request keeps its own note of that.
const sending = new AsyncLocalStorage<{ failed: boolean }>()

export async function sendCode(email: string, code: string) {
  try {
    await send(email, code)
  } catch (error) {
    const note = sending.getStore()
    if (note) note.failed = true
    throw error
  }
}

// Runs a request, and turns its response into an error if an email didn't go out.
export async function reportingFailedEmail(run: () => Promise<Response>): Promise<Response> {
  const note = { failed: false }
  const response = await sending.run(note, run)
  return note.failed ? Response.json({ code: 'EMAIL_NOT_SENT' }, { status: 502 }) : response
}
