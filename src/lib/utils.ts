import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { Message, MessageResponse } from "../types"

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs))
}

// Check if page supports content scripts
export function isValidPage(url: string | undefined): boolean {
    if (!url) return false
    return !url.startsWith('chrome://') &&
        !url.startsWith('chrome-extension://') &&
        !url.startsWith('about:') &&
        !url.startsWith('edge://') &&
        !url.startsWith('devtools://')
}

export function getDomainName(url: string | undefined): string {
    if (!url) return 'No page'
    try {
        return new URL(url).hostname.replace('www.', '')
    } catch {
        return 'Unknown'
    }
}

// Safe message sender that handles errors gracefully
export async function sendMessageToTab(tabId: number, message: Message): Promise<MessageResponse> {
    return new Promise((resolve) => {
        // Wrap message to match MessageHandlerInput structure
        chrome.tabs.sendMessage(tabId, { message }, (response: MessageResponse) => {
            // Check for errors (e.g., no content script)
            const error = chrome.runtime.lastError
            if (error) {
                console.log('Message error (expected on some pages):', error.message)
                resolve(null)
                return
            }
            resolve(response)
        })
    })
}

// Retry sending message with exponential backoff
export async function sendMessageWithRetry(tabId: number, message: Message, maxRetries = 3): Promise<MessageResponse> {
    for (let i = 0; i < maxRetries; i++) {
        const response = await sendMessageToTab(tabId, message)
        if (response) return response
        // Wait before retry (100ms, 200ms, 400ms)
        await new Promise(r => setTimeout(r, 100 * Math.pow(2, i)))
    }
    return null
}