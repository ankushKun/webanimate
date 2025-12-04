import { Message, MessageHandlerInput, MessageType, HighlightElementResponse } from "../types"
import { startInspection, stopInspection, isInspecting, highlightElementFromTimeline, clearTimelineHighlight } from "./selection"
import { playAnimation, stopAllAnimations, hideElementForInAnimation, resetHiddenElements } from "./animations"

console.log('[WebAnimate] Content script loaded')



function handleInspectElement(message: Message): void {
    const shouldStart = message.payload?.start

    if (shouldStart && !isInspecting) {
        startInspection()
    } else if (!shouldStart && isInspecting) {
        stopInspection()
    }
}

function handleHighlightElement(message: Message, sendResponse: (response: HighlightElementResponse) => void): void {
    const elementInfo = message.payload
    if (elementInfo) {
        const result = highlightElementFromTimeline(elementInfo)
        const response: HighlightElementResponse = { success: true, ...result }
        console.log('[WebAnimate] Highlight response:', response)
        sendResponse(response)
    } else {
        const response: HighlightElementResponse = { success: false, found: false, error: 'No element info provided' }
        console.log('[WebAnimate] Highlight error - no element info')
        sendResponse(response)
    }
}

// Triggers when a message is sent from the side panel or background
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('[WebAnimate] Content script received message:', request)
    // Extract the nested message structure that was sent from utils.ts
    const message: Message = request?.message || request
    console.log('[WebAnimate] Extracted message:', message, 'type:', message?.type)

    if (!message || !message.type) {
        console.warn('[WebAnimate] Invalid message format:', request)
        return
    }

    switch (message.type) {
        case MessageType.INSPECT_ELEMENT:
            handleInspectElement(message)
            break
        case MessageType.HIGHLIGHT_ELEMENT:
            handleHighlightElement(message, sendResponse)
            return true // Indicates we will send a response asynchronously
        case MessageType.CLEAR_HIGHLIGHT:
            clearTimelineHighlight()
            break
        case MessageType.PLAY_ANIMATION:
            const { selector, animation, direction } = message.payload || {}
            if (selector && animation) {
                playAnimation(selector, animation, direction || 'in')
            }
            break
        case MessageType.STOP_ALL_ANIMATIONS:
            stopAllAnimations()
            break
        case MessageType.HIDE_ELEMENT:
            const { selector: hideSelector } = message.payload || {}
            if (hideSelector) {
                hideElementForInAnimation(hideSelector)
            }
            break
        case MessageType.RESET_HIDDEN_ELEMENTS:
            resetHiddenElements()
            break
        default:
            console.warn('[WebAnimate] Unknown message type:', message.type)
    }
})
