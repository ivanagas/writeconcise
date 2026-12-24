// Downloads people's writing as Markdown files. The editor holds plain text, so
// each file is exactly what they typed: any Markdown in it is already theirs.
import { strToU8, zipSync, type Zippable } from 'fflate'

export interface Draft {
  body: string
  updatedAt: string | number
}

// The first line, without what a file name can't hold on some systems.
export function fileName(body: string) {
  const title = body.trim().split('\n', 1)[0]!
    .replace(/^#+\s/, '')
    .replace(/[\p{Cc}\\/:*?"<>|]+/gu, ' ')
    .replace(/\s+/g, ' ')
  return [...title].slice(0, 60).join('').replace(/^[. ]+|[. ]+$/g, '') || 'Untitled'
}

// The link stays off the page, so PostHog never sees the file name.
function download(name: string, type: string, content: BlobPart) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([content], { type }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000)
}

export function downloadArticle(body: string) {
  download(`${fileName(body)}.md`, 'text/markdown;charset=utf-8', body)
}

export function downloadAll(drafts: Draft[]) {
  const files: Zippable = {}
  const taken = new Set<string>()
  for (const { body, updatedAt } of drafts) {
    const title = fileName(body)
    let name = title
    // Some systems treat "Draft" and "draft" as the same file.
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${title} (${n})`
    taken.add(name.toLowerCase())
    files[`${name}.md`] = [strToU8(body), { mtime: updatedAt }]
  }
  download('Write Concise articles.zip', 'application/zip', zipSync(files))
}
