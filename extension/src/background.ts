// The click is what lets the extension read the page (activeTab), so a panel
// that's already open is told to try again.
chrome.action.onClicked.addListener(({ windowId }) => {
  void chrome.sidePanel.open({ windowId })
  chrome.runtime.sendMessage({ clicked: windowId }).catch(() => {})
})
