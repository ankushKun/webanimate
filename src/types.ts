
export type Message = {
    type: MessageTypes
    payload?: any
}

export enum MessageType {
    INSPECT_ELEMENT = "INSPECT_ELEMENT",
    SELECT_ELEMENT = "SELECT_ELEMENT",
    HIGHLIGHT_ELEMENT = "HIGHLIGHT_ELEMENT",
    CLEAR_HIGHLIGHT = "CLEAR_HIGHLIGHT",
    PLAY_ANIMATION = "PLAY_ANIMATION",
    STOP_ALL_ANIMATIONS = "STOP_ALL_ANIMATIONS",
    HIDE_ELEMENT = "HIDE_ELEMENT",
    RESET_HIDDEN_ELEMENTS = "RESET_HIDDEN_ELEMENTS",
    GET_VIEWPORT_SIZE = "GET_VIEWPORT_SIZE"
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

export type AnimationType =
    | 'none'
    | 'fade-in' | 'fade-out'
    | 'slide-in-left' | 'slide-out-left'
    | 'slide-in-right' | 'slide-out-right'
    | 'slide-in-up' | 'slide-out-up'
    | 'slide-in-down' | 'slide-out-down'
    | 'scale-in' | 'scale-out'

export type ElementAnimation = {
    type: AnimationType
    duration: number // in seconds
}

export type ElementInfo = {
    id?: string | null // DOM element's id attribute (if exists), or unique timeline tracking id (assigned when added to timeline)
    tagName: string
    className: string | null
    selector: string
    rect: ElementRect
    computedStyle: ElementComputedStyle
    innerText: string | null
    dataAttributes?: Record<string, string> // Data attributes for more stable element identification
    inAnimation?: ElementAnimation
    outAnimation?: ElementAnimation
}

// Response types for message handlers
export type HighlightElementResponse = {
    success: boolean
    found: boolean
    selector?: string
    error?: string
}

export type MessageResponse = HighlightElementResponse | null
