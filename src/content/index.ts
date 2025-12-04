import { Message, MessageHandlerInput, MessageType } from "../types"
import { startInspection, stopInspection, isInspecting } from "./selection"

console.log('WebAnimate content script loaded')



function handleInspectElement(message: Message) {
    const shouldStart = message.payload?.start

    if (shouldStart && !isInspecting) {
        startInspection()
    } else if (!shouldStart && isInspecting) {
        stopInspection()
    }
}

// Triggers when a message is sent from the side panel or background
chrome.runtime.onMessage.addListener(({ message }: MessageHandlerInput) => {
    switch (message.type) {
        case MessageType.INSPECT_ELEMENT:
            handleInspectElement(message)
            break
    }
})
