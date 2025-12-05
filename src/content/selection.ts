// Handles the selection of an element
// Creates an overlay element and a tooltip element
// Handles the mouse over and out events
// Handles the click event
// Handles the keyboard event

import { MessageType } from "../types"

let isInspecting = false
let selectedElement: HTMLElement | null = null
let hoveredElement: HTMLElement | null = null
let timelineHighlightedElement: HTMLElement | null = null

// Overlay elements
let highlightOverlay: HTMLDivElement | null = null
let infoTooltip: HTMLDivElement | null = null

// Create the highlight overlay element
function createOverlayElements() {
    // Highlight overlay
    highlightOverlay = document.createElement('div')
    highlightOverlay.id = 'webanimate-highlight-overlay'
    Object.assign(highlightOverlay.style, {
        position: 'fixed',
        pointerEvents: 'none',
        zIndex: '2147483646',
        border: '2px solid #93ff64',
        backgroundColor: 'rgba(147, 255, 100, 0.1)',
        borderRadius: '4px',
        transition: 'all 0.05s ease-out',
        boxShadow: '0 0 0 1px rgba(0, 0, 0, 0.1), 0 0 20px rgba(147, 255, 100, 0.3)',
        display: 'none',
    })
    document.body.appendChild(highlightOverlay)

    // Info tooltip
    infoTooltip = document.createElement('div')
    infoTooltip.id = 'webanimate-info-tooltip'
    Object.assign(infoTooltip.style, {
        position: 'fixed',
        pointerEvents: 'none',
        zIndex: '2147483647',
        backgroundColor: '#1a1a1a',
        color: '#fff',
        padding: '6px 10px',
        borderRadius: '6px',
        fontSize: '12px',
        fontFamily: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, monospace',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)',
        display: 'none',
        maxWidth: '400px',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
    })
    document.body.appendChild(infoTooltip)
}

// Remove overlay elements
function removeOverlayElements() {
    highlightOverlay?.remove()
    infoTooltip?.remove()
    highlightOverlay = null
    infoTooltip = null
}

// Update highlight position based on element
function updateHighlight(element: HTMLElement) {
    if (!highlightOverlay || !infoTooltip) return

    const rect = element.getBoundingClientRect()

    // Update highlight overlay
    Object.assign(highlightOverlay.style, {
        display: 'block',
        top: `${rect.top}px`,
        left: `${rect.left}px`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
    })

    // Build element info string
    const tagName = element.tagName.toLowerCase()
    const id = element.id ? `#${element.id}` : ''
    const classes = element.className && typeof element.className === 'string'
        ? '.' + element.className.trim().split(/\s+/).join('.')
        : ''
    const dimensions = `${Math.round(rect.width)}×${Math.round(rect.height)}`

    const selector = `${tagName}${id}${classes}`
    infoTooltip.innerHTML = `
        <span style="color: #93ff64; font-weight: 600;">${tagName}</span><span style="color: #64b5f6;">${id}</span><span style="color: #ffd54f;">${classes}</span>
        <span style="color: #888; margin-left: 8px;">${dimensions}</span>
    `

    // Position tooltip above or below element
    const tooltipHeight = 32
    const gap = 8
    let tooltipTop = rect.top - tooltipHeight - gap

    // If tooltip would go off top of screen, position below element
    if (tooltipTop < 8) {
        tooltipTop = rect.bottom + gap
    }

    // Keep tooltip in horizontal bounds
    let tooltipLeft = rect.left
    const tooltipWidth = infoTooltip.offsetWidth || 200

    if (tooltipLeft + tooltipWidth > window.innerWidth - 8) {
        tooltipLeft = window.innerWidth - tooltipWidth - 8
    }
    if (tooltipLeft < 8) {
        tooltipLeft = 8
    }

    Object.assign(infoTooltip.style, {
        display: 'block',
        top: `${tooltipTop}px`,
        left: `${tooltipLeft}px`,
    })
}

// Hide highlight
function hideHighlight() {
    if (highlightOverlay) highlightOverlay.style.display = 'none'
    if (infoTooltip) infoTooltip.style.display = 'none'
}

// Get a unique CSS selector for an element
function getElementSelector(element: HTMLElement): string {
    // Priority 1: ID is the most stable
    if (element.id) {
        return `#${element.id}`
    }

    // Priority 2: Data attributes (often more stable than classes)
    const dataAttrs: string[] = []
    Array.from(element.attributes).forEach(attr => {
        if (attr.name.startsWith('data-') && attr.value) {
            dataAttrs.push(`[${attr.name}="${attr.value}"]`)
        }
    })
    if (dataAttrs.length > 0) {
        const dataSelector = element.tagName.toLowerCase() + dataAttrs[0]
        // Verify uniqueness
        const matches = document.querySelectorAll(dataSelector)
        if (matches.length === 1) {
            return dataSelector
        }
    }

    const path: string[] = []
    let current: HTMLElement | null = element

    while (current && current !== document.body) {
        let selector = current.tagName.toLowerCase()

        if (current.id) {
            selector = `#${current.id}`
            path.unshift(selector)
            break
        }

        // Try data attributes first (more stable than classes)
        const dataAttr = Array.from(current.attributes).find(attr =>
            attr.name.startsWith('data-') && attr.value
        )
        if (dataAttr) {
            selector += `[${dataAttr.name}="${dataAttr.value}"]`
            path.unshift(selector)
            current = current.parentElement
            continue
        }

        // Handle className - can be string or DOMTokenList
        let classNameStr = ''
        if (typeof current.className === 'string') {
            classNameStr = current.className
        } else if (current.className) {
            // DOMTokenList or other - use getAttribute which always returns a string or null
            classNameStr = current.getAttribute('class') || ''
        }

        // Use more classes if available (up to 3 instead of 2) for better uniqueness
        if (classNameStr && classNameStr.trim()) {
            const classes = classNameStr.trim().split(/\s+/).filter(c => c && !c.includes('[') && !c.includes(']')).slice(0, 3)
            if (classes.length) {
                selector += '.' + classes.join('.')
            }
        }

        // Add nth-child if needed for uniqueness
        const parent = current.parentElement
        if (parent) {
            // Check if there are multiple children with the same tag
            const siblings = Array.from(parent.children).filter(
                child => child.tagName === current!.tagName
            )
            if (siblings.length > 1) {
                // nth-child counts ALL children, not just same tag
                // Find the actual position among all children
                const allChildren = Array.from(parent.children)
                const actualIndex = allChildren.indexOf(current) + 1
                selector += `:nth-child(${actualIndex})`
            }
        }

        path.unshift(selector)
        current = current.parentElement
    }

    return path.join(' > ')
}

// Get element info for sending to side panel
function getElementInfo(element: HTMLElement) {
    const rect = element.getBoundingClientRect()
    const computedStyle = window.getComputedStyle(element)

    // Handle className - it can be a string or DOMTokenList
    let classNameValue: string | null = null
    if (element.className) {
        if (typeof element.className === 'string') {
            classNameValue = element.className
        } else {
            // DOMTokenList or other object - convert to string
            classNameValue = String(element.className) || null
        }
    }

    // Get data attributes for more stable identification
    const dataAttributes: Record<string, string> = {}
    Array.from(element.attributes).forEach(attr => {
        if (attr.name.startsWith('data-')) {
            dataAttributes[attr.name] = attr.value
        }
    })

    return {
        tagName: element.tagName.toLowerCase(),
        id: element.id || null,
        className: classNameValue,
        selector: getElementSelector(element),
        rect: {
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
        },
        computedStyle: {
            backgroundColor: computedStyle.backgroundColor,
            color: computedStyle.color,
            fontSize: computedStyle.fontSize,
            fontFamily: computedStyle.fontFamily,
            padding: computedStyle.padding,
            margin: computedStyle.margin,
            border: computedStyle.border,
            borderRadius: computedStyle.borderRadius,
            transform: computedStyle.transform,
            opacity: computedStyle.opacity,
        },
        innerText: element.innerText?.slice(0, 100) || null,
        // Store additional identifying info for fallback
        dataAttributes: Object.keys(dataAttributes).length > 0 ? dataAttributes : undefined,
    }
}

// Mouse event handlers
function handleMouseOver(e: MouseEvent) {
    if (!isInspecting) return

    const target = e.target as HTMLElement
    if (!target || target === highlightOverlay || target === infoTooltip) return
    if (target.id?.startsWith('webanimate-')) return

    hoveredElement = target
    updateHighlight(target)
}

function handleMouseOut(e: MouseEvent) {
    if (!isInspecting) return

    const relatedTarget = e.relatedTarget as HTMLElement
    if (relatedTarget?.id?.startsWith('webanimate-')) return

    // Only hide if we're leaving to nothing or outside the document
    if (!relatedTarget || !document.body.contains(relatedTarget)) {
        hoveredElement = null
        hideHighlight()
    }
}

function handleClick(e: MouseEvent) {
    if (!isInspecting) return

    e.preventDefault()
    e.stopPropagation()

    const target = e.target as HTMLElement
    if (!target || target.id?.startsWith('webanimate-')) return

    selectedElement = target

    // Send selected element info to side panel
    const elementInfo = getElementInfo(target)
    chrome.runtime.sendMessage({
        message: {
            type: MessageType.SELECT_ELEMENT,
            payload: elementInfo,
        }
    })
}

function handleKeyDown(e: KeyboardEvent) {
    // Escape to cancel inspection
    if (e.key === 'Escape' && isInspecting) {
        stopInspection()
        chrome.runtime.sendMessage({
            message: {
                type: MessageType.INSPECT_ELEMENT,
                payload: { start: false, cancelled: true },
            }
        })
    }
}

// Start inspection mode
function startInspection() {
    isInspecting = true
    createOverlayElements()

    document.addEventListener('mouseover', handleMouseOver, true)
    document.addEventListener('mouseout', handleMouseOut, true)
    document.addEventListener('click', handleClick, true)
    document.addEventListener('keydown', handleKeyDown, true)

    // Change cursor
    document.body.style.cursor = 'crosshair'
}

// Stop inspection mode
function stopInspection() {
    isInspecting = false
    hoveredElement = null

    document.removeEventListener('mouseover', handleMouseOver, true)
    document.removeEventListener('mouseout', handleMouseOut, true)
    document.removeEventListener('click', handleClick, true)
    document.removeEventListener('keydown', handleKeyDown, true)

    removeOverlayElements()

    // Restore cursor
    document.body.style.cursor = ''
}

// Update highlight position on scroll/resize
function updateTimelineHighlight() {
    if (timelineHighlightedElement) {
        updateHighlight(timelineHighlightedElement)
    }
}

// Find element using multiple fallback strategies
function findElementWithFallback(elementInfo: any): HTMLElement | null {
    // Strategy 1: Try the original selector
    try {
        const element = document.querySelector(elementInfo.selector) as HTMLElement
        if (element) {
            console.log('[WebAnimate] Found element using original selector')
            return element
        }
    } catch (error) {
        console.warn('[WebAnimate] Error with original selector:', elementInfo.selector, error)
    }

    // Strategy 2: Try finding by ID if available
    if (elementInfo.id) {
        try {
            const element = document.getElementById(elementInfo.id) as HTMLElement
            if (element && element.tagName.toLowerCase() === elementInfo.tagName.toLowerCase()) {
                console.log('[WebAnimate] Found element using ID')
                return element
            }
        } catch (error) {
            console.warn('[WebAnimate] Error finding by ID:', error)
        }
    }

    // Strategy 3: Try finding by data attributes
    if (elementInfo.dataAttributes && Object.keys(elementInfo.dataAttributes).length > 0) {
        try {
            let dataSelector = elementInfo.tagName
            for (const [key, value] of Object.entries(elementInfo.dataAttributes)) {
                dataSelector += `[${key}="${value}"]`
            }
            const element = document.querySelector(dataSelector) as HTMLElement
            if (element) {
                console.log('[WebAnimate] Found element using data attributes')
                return element
            }
        } catch (error) {
            console.warn('[WebAnimate] Error finding by data attributes:', error)
        }
    }

    // Strategy 4: Try finding by position (rect) - find element at similar position
    if (elementInfo.rect) {
        try {
            const candidates = document.elementsFromPoint(
                elementInfo.rect.left + elementInfo.rect.width / 2,
                elementInfo.rect.top + elementInfo.rect.height / 2
            ) as HTMLElement[]

            // Find the best match by tag name and similar dimensions
            for (const candidate of candidates) {
                if (candidate.tagName.toLowerCase() === elementInfo.tagName.toLowerCase()) {
                    const candidateRect = candidate.getBoundingClientRect()
                    const sizeMatch = Math.abs(candidateRect.width - elementInfo.rect.width) < 10 &&
                        Math.abs(candidateRect.height - elementInfo.rect.height) < 10

                    if (sizeMatch) {
                        console.log('[WebAnimate] Found element using position matching')
                        return candidate
                    }
                }
            }
        } catch (error) {
            console.warn('[WebAnimate] Error finding by position:', error)
        }
    }

    // Strategy 5: Try finding by tag + text content (if available and unique enough)
    if (elementInfo.innerText && elementInfo.innerText.trim().length > 0 && elementInfo.innerText.trim().length < 50) {
        try {
            const allElements = document.querySelectorAll(elementInfo.tagName)
            for (const el of Array.from(allElements) as HTMLElement[]) {
                if (el.innerText?.trim() === elementInfo.innerText.trim()) {
                    const elRect = el.getBoundingClientRect()
                    // Verify it's roughly in the same position
                    if (Math.abs(elRect.top - elementInfo.rect.top) < 100 &&
                        Math.abs(elRect.left - elementInfo.rect.left) < 100) {
                        console.log('[WebAnimate] Found element using text content')
                        return el
                    }
                }
            }
        } catch (error) {
            console.warn('[WebAnimate] Error finding by text content:', error)
        }
    }

    // Strategy 6: Try finding by exact position match (last resort)
    try {
        const allElements = document.querySelectorAll(elementInfo.tagName)
        for (const el of Array.from(allElements) as HTMLElement[]) {
            const elRect = el.getBoundingClientRect()
            // Check if position and size match very closely (within 5px)
            if (Math.abs(elRect.top - elementInfo.rect.top) < 5 &&
                Math.abs(elRect.left - elementInfo.rect.left) < 5 &&
                Math.abs(elRect.width - elementInfo.rect.width) < 5 &&
                Math.abs(elRect.height - elementInfo.rect.height) < 5) {
                console.log('[WebAnimate] Found element using exact position match')
                return el
            }
        }
    } catch (error) {
        console.warn('[WebAnimate] Error with position-based search:', error)
    }

    return null
}

// Highlight element from timeline selection
function highlightElementFromTimeline(elementInfo: any): { found: boolean, selector?: string } {
    // Clear any previous timeline highlight
    if (timelineHighlightedElement) {
        clearTimelineHighlight()
    }

    // Find the element using multiple fallback strategies
    let element: HTMLElement | null = findElementWithFallback(elementInfo)

    if (!element) {
        console.warn('[WebAnimate] Element not found with any strategy:', elementInfo.selector)
        console.warn('[WebAnimate] Element info:', elementInfo)

        // Try to verify selector is valid by testing it
        try {
            const testResult = document.querySelector(elementInfo.selector)
            console.warn('[WebAnimate] Selector test result:', testResult)
        } catch (selectorError) {
            console.error('[WebAnimate] Invalid selector format:', selectorError)
        }

        return { found: false, selector: elementInfo.selector }
    }

    // Check if element is in view
    const rect = element.getBoundingClientRect()
    const isInView = (
        rect.top >= 0 &&
        rect.left >= 0 &&
        rect.bottom <= window.innerHeight &&
        rect.right <= window.innerWidth
    )

    // Smooth scroll into view if not visible
    if (!isInView) {
        element.scrollIntoView({
            behavior: 'smooth',
            block: 'center',
            inline: 'center'
        })
    }

    // Create overlay elements if they don't exist
    if (!highlightOverlay || !infoTooltip) {
        createOverlayElements()
    }

    // Store the highlighted element
    timelineHighlightedElement = element

    // Add scroll and resize listeners to update position
    window.addEventListener('scroll', updateTimelineHighlight, true)
    window.addEventListener('resize', updateTimelineHighlight)

    // Show the highlight overlay
    updateHighlight(element)

    return { found: true }
}

// Clear timeline highlight
function clearTimelineHighlight() {
    timelineHighlightedElement = null
    window.removeEventListener('scroll', updateTimelineHighlight, true)
    window.removeEventListener('resize', updateTimelineHighlight)
    hideHighlight()
}

export {
    startInspection,
    stopInspection,
    highlightElementFromTimeline,
    clearTimelineHighlight,

    selectedElement,
    hoveredElement,
    isInspecting
}