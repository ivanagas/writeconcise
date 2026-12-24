// Stands in for Resend during the tests: keeps the emails the server sends, and
// refuses the ones to unsendable@example.com.
import { createServer } from 'node:http'

const emails = []

createServer(async (req, res) => {
  if (req.method === 'POST') {
    let body = ''
    for await (const chunk of req) body += chunk
    const email = JSON.parse(body)
    if (email.to[0] === 'unsendable@example.com') res.statusCode = 500
    else emails.push(email)
  }
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(emails))
}).listen(8099, '127.0.0.1')
