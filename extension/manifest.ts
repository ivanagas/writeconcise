// key fixes the extension's id to fapcihkkaddflocealkejnaechodjjcf, which the
// server trusts for sign-in. The Chrome Web Store gives its own key.
const KEY = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAqOiqHoFW68Osy2n5NwVSGJM2vofGQuvTQhbl8cNfDKCbiUtxy88EzMV2jHhqfns2rQlut54g6e0ZDZrF8hyDHntDfY1wr9wtMQtM4P6w+0ShMcBcHWoiabs1mxYeuLamYQvCkWaiFD+iFIlluqMASc3K6AZKAgz7CFoJydSfSQp0fDyXK/WqO43Y9nfdDmloUsUL5p4FenrYHKwEpdsF0IdpU5GDr3OFjs6hBOxBJKloJLvup7/Nap/LBH8d6E/0EXxgURjsoegz2v06NfhGLHjemp3ovDz0YUi/m2ium/pR4c9CeVinntGgSLurmtkUMeS+j+y+8S8fx+Wf96g0pwIDAQAB'

const icons = { 16: 'icons/16.png', 32: 'icons/32.png', 48: 'icons/48.png', 128: 'icons/128.png' }

// Reads Google Docs, and any other page only after a click on the icon there.
export const manifest = (site: string): chrome.runtime.ManifestV3 => ({
  manifest_version: 3,
  name: 'Write Concise',
  version: '0.1.0',
  description: 'Find words to cut while you write in Google Docs and other sites.',
  key: KEY,
  icons,
  minimum_chrome_version: '116',
  action: { default_title: 'Check this page with Write Concise', default_icon: icons },
  background: { service_worker: 'background.js' },
  side_panel: { default_path: 'panel.html' },
  permissions: ['activeTab', 'scripting', 'sidePanel'],
  host_permissions: ['https://docs.google.com/document/*', `${site}/*`],
})
