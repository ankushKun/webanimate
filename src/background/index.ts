import { Message } from "../types"
import { debug } from "../lib/debug"

// Initialize extension on install
chrome.runtime.onInstalled.addListener((details) => {
    debug.log('Extension installed:', details.reason)
})

// Handle messages from popup or content script
chrome.runtime.onMessage.addListener(({ message }: { message: Message }, sender) => {
    debug.log('Background received message:', message, 'from:', sender.tab?.url || 'extension')
})

// Allow the side panel to be opened programmatically
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false })

export { }
