import { Message } from "../types"

// Triggers when extension is installed
chrome.runtime.onInstalled.addListener((details) => {
    console.log('WebAnimate extension installed:', details.reason)
    chrome.storage.local.set({
        isEnabled: false,
    })
})

// Triggers when a message is sent from a popup or content script
chrome.runtime.onMessage.addListener(({ message }: { message: Message }, sender, sendResponse) => {
    console.log('Background received message:', message, 'from:', sender, sendResponse)
})

// Allows the side panel to be opened programmatically
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false })

export { }
