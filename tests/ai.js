// Stands in for Claude during the tests, so they cost nothing. It cuts the word
// "basically" from sentences, and whole sentences that start with "Drop". It
// fails on "unanswerable" and is slow on "slowly". GET returns the requests so far.
import { createServer } from 'node:http'

const requests = []

createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json')
  if (req.method !== 'POST') return res.end(JSON.stringify(requests))
  let body = ''
  for await (const chunk of req) body += chunk
  const request = JSON.parse(body)
  requests.push(request)
  const draft = request.messages[0].content
  if (draft.includes('unanswerable')) {
    res.statusCode = 500
    return res.end(JSON.stringify({ type: 'error', error: { type: 'api_error', message: draft } }))
  }
  if (draft.includes('slowly')) await new Promise(resolve => setTimeout(resolve, 2000))
  const suggestions = [...draft.matchAll(/\[(\d+)\] ([^[\n]*)/g)].flatMap(([, number, text]) => {
    const sentence = Number(number)
    if (text.startsWith('Drop')) return [{ sentence, replacement: '' }]
    return text.includes('basically ') ? [{ sentence, replacement: text.replace('basically ', '').trim() }] : []
  })
  res.end(JSON.stringify({
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: request.model,
    content: [
      { type: 'thinking', thinking: '', signature: 'test' },
      { type: 'text', text: JSON.stringify({ suggestions }) },
    ],
    stop_reason: 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 100, output_tokens: 50 },
  }))
}).listen(8098, '127.0.0.1')
