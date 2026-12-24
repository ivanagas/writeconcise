import { betterAuth } from 'better-auth'
import { emailOTP } from 'better-auth/plugins'
import { pool } from './db.js'
import { sendCode } from './email.js'

const onVercel = Boolean(process.env.VERCEL)

// People sign in with an emailed code. There are no passwords.
export const auth = betterAuth({
  database: pool,
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: onVercel
    ? { allowedHosts: ['writeconcise.com', 'www.writeconcise.com', '*.vercel.app'], protocol: 'https' }
    : { allowedHosts: ['localhost:*', '127.0.0.1:*'], protocol: 'http' },
  // The Chrome extension, and only that one: see extension/manifest.ts.
  trustedOrigins: ['chrome-extension://fapcihkkaddflocealkejnaechodjjcf'],
  session: { expiresIn: 60 * 60 * 24 * 60 },
  // Counted in the database, because function instances don't share memory.
  rateLimit: { enabled: onVercel, storage: 'database' },
  telemetry: { enabled: false },
  plugins: [
    emailOTP({
      expiresIn: 60 * 10,
      storeOTP: 'hashed',
      sendVerificationOTP: ({ email, otp }) => sendCode(email, otp),
    }),
  ],
})
