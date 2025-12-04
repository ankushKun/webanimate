
export type Message = {
    type: MessageTypes
    payload?: any
}

export enum MessageType {
    INSPECT_ELEMENT = "INSPECT_ELEMENT",
    SELECT_ELEMENT = "SELECT_ELEMENT",
    HIGHLIGHT_ELEMENT = "HIGHLIGHT_ELEMENT",
    CLEAR_HIGHLIGHT = "CLEAR_HIGHLIGHT",
}

export type MessageTypes = typeof MessageType[keyof typeof MessageType]

export type MessageHandlerInput = {
    message: Message,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response: any) => void
}

export type ElementRect = {
    top: number
    left: number
    width: number
    height: number
}

export type ElementComputedStyle = {
    backgroundColor: string
    color: string
    fontSize: string
    fontFamily: string
    padding: string
    margin: string
    border: string
    borderRadius: string
    transform: string
    opacity: string
}

export type ElementInfo = {
    tagName: string
    id: string | null
    className: string | null
    selector: string
    rect: ElementRect
    computedStyle: ElementComputedStyle
    innerText: string | null
}

// Response types for message handlers
export type HighlightElementResponse = {
    success: boolean
    found: boolean
    selector?: string
    error?: string
}

export type MessageResponse = HighlightElementResponse | null
