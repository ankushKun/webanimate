import { Message, MessageHandlerInput, MessageType } from "../types"
import { startInspection, stopInspection, isInspecting, highlightElementFromTimeline, clearTimelineHighlight } from "./selection"

console.log('[WebAnimate] Content script loaded')



function handleInspectElement(message: Message) {
    const shouldStart = message.payload?.start

    if (shouldStart && !isInspecting) {
        startInspection()
    } else if (!shouldStart && isInspecting) {
        stopInspection()
    }
}

function handleHighlightElement(message: Message) {
    const elementInfo = message.payload
    if (elementInfo) {
        highlightElementFromTimeline(elementInfo)
    }
}

// Triggers when a message is sent from the side panel or background
chrome.runtime.onMessage.addListener(({ message }: MessageHandlerInput) => {
    switch (message.type) {
        case MessageType.INSPECT_ELEMENT:
            handleInspectElement(message)
            break
        case MessageType.HIGHLIGHT_ELEMENT:
            handleHighlightElement(message)
            break
        case MessageType.CLEAR_HIGHLIGHT:
            clearTimelineHighlight()
            break
    }
})
