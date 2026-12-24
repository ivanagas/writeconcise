// Takes out what Google adds to a plain text download: comments, bullets and
// the lines it draws. Otherwise they'd count as words.
export function cleanDocText(download: string) {
  let text = download.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')

  // Comments are listed at the end as "[a]Their comment", with "[a]" in the text.
  const list = text.lastIndexOf('\n[a]')
  if (list !== -1 && text.slice(0, list).includes('[a]')) {
    const labels = [...text.slice(list).matchAll(/^\[([a-z]{1,3})\]/gm)].map(([label]) => label)
    text = text.slice(0, list)
    for (const label of labels) text = text.replace(label, '')
  }

  return text
    .replace(/^(\s*)\* /gm, '$1')
    .replace(/^_{10,}$/gm, '')
    .trimEnd()
}
