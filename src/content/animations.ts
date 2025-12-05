// Animation utilities for playing CSS animations on elements
import { AnimationType, ElementAnimation } from "../types"

// Track active animations for cleanup
const activeAnimations = new Map<HTMLElement, {
    animationClass: string,
    timeoutId: number
}>()

// Track elements that should be hidden (have in animations)
const hiddenElements = new Map<HTMLElement, {
    originalDisplay: string,
    originalOpacity: string,
    originalVisibility: string,
    originalPointerEvents: string
}>()

// Animation keyframes and classes
const animationStyles = `
@keyframes webanimate-fade-in {
    from { opacity: 0; }
    to { opacity: 1; }
}

@keyframes webanimate-fade-out {
    from { opacity: 1; }
    to { opacity: 0; }
}

@keyframes webanimate-slide-in-left {
    from { transform: translateX(-100%); opacity: 0; }
    to { transform: translateX(0); opacity: 1; }
}

@keyframes webanimate-slide-out-left {
    from { transform: translateX(0); opacity: 1; }
    to { transform: translateX(-100%); opacity: 0; }
}

@keyframes webanimate-slide-in-right {
    from { transform: translateX(100%); opacity: 0; }
    to { transform: translateX(0); opacity: 1; }
}

@keyframes webanimate-slide-out-right {
    from { transform: translateX(0); opacity: 1; }
    to { transform: translateX(100%); opacity: 0; }
}

@keyframes webanimate-slide-in-up {
    from { transform: translateY(100%); opacity: 0; }
    to { transform: translateY(0); opacity: 1; }
}

@keyframes webanimate-slide-out-up {
    from { transform: translateY(0); opacity: 1; }
    to { transform: translateY(-100%); opacity: 0; }
}

@keyframes webanimate-slide-in-down {
    from { transform: translateY(-100%); opacity: 0; }
    to { transform: translateY(0); opacity: 1; }
}

@keyframes webanimate-slide-out-down {
    from { transform: translateY(0); opacity: 1; }
    to { transform: translateY(-100%); opacity: 0; }
}

@keyframes webanimate-scale-in {
    from { transform: scale(0); opacity: 0; }
    to { transform: scale(1); opacity: 1; }
}

@keyframes webanimate-scale-out {
    from { transform: scale(1); opacity: 1; }
    to { transform: scale(0); opacity: 0; }
}

.webanimate-fade-in {
    animation: webanimate-fade-in var(--webanimate-duration, 0.5s) ease-out forwards;
}

.webanimate-fade-out {
    animation: webanimate-fade-out var(--webanimate-duration, 0.5s) ease-out forwards;
}

.webanimate-slide-in-left {
    animation: webanimate-slide-in-left var(--webanimate-duration, 0.5s) ease-out forwards;
}

.webanimate-slide-out-left {
    animation: webanimate-slide-out-left var(--webanimate-duration, 0.5s) ease-out forwards;
}

.webanimate-slide-in-right {
    animation: webanimate-slide-in-right var(--webanimate-duration, 0.5s) ease-out forwards;
}

.webanimate-slide-out-right {
    animation: webanimate-slide-out-right var(--webanimate-duration, 0.5s) ease-out forwards;
}

.webanimate-slide-in-up {
    animation: webanimate-slide-in-up var(--webanimate-duration, 0.5s) ease-out forwards;
}

.webanimate-slide-out-up {
    animation: webanimate-slide-out-up var(--webanimate-duration, 0.5s) ease-out forwards;
}

.webanimate-slide-in-down {
    animation: webanimate-slide-in-down var(--webanimate-duration, 0.5s) ease-out forwards;
}

.webanimate-slide-out-down {
    animation: webanimate-slide-out-down var(--webanimate-duration, 0.5s) ease-out forwards;
}

.webanimate-scale-in {
    animation: webanimate-scale-in var(--webanimate-duration, 0.5s) ease-out forwards;
}

.webanimate-scale-out {
    animation: webanimate-scale-out var(--webanimate-duration, 0.5s) ease-out forwards;
}
`

// Inject animation styles into the page
function ensureAnimationStyles() {
    const styleId = 'webanimate-animation-styles'
    if (document.getElementById(styleId)) return

    const style = document.createElement('style')
    style.id = styleId
    style.textContent = animationStyles
    document.head.appendChild(style)
}

// Map animation type to CSS class name
function getAnimationClass(animationType: AnimationType): string {
    if (animationType === 'none') return ''
    return `webanimate-${animationType}`
}

// Play animation on an element
export function playAnimation(selector: string, animation: ElementAnimation, direction: 'in' | 'out'): boolean {
    ensureAnimationStyles()

    const element = document.querySelector(selector) as HTMLElement
    if (!element) {
        // Element not found - silently return false (handled gracefully by extension)
        return false
    }

    // Clean up any existing animation on this element
    stopAnimation(element)

    // If playing in animation, show the element first (it was hidden)
    // This applies even if animation type is 'none' - element should still be shown
    if (direction === 'in') {
        showElement(selector)
    }

    if (animation.type === 'none') {
        return true
    }

    const animationClass = getAnimationClass(animation.type)
    if (!animationClass) {
        // Unknown animation type - silently return false (handled gracefully by extension)
        return false
    }

    // Set CSS custom property for duration
    element.style.setProperty('--webanimate-duration', `${animation.duration}s`)

    // Add animation class
    element.classList.add(animationClass)

    // Track this animation
    const timeoutId = window.setTimeout(() => {
        // Clean up after animation completes
        element.classList.remove(animationClass)
        activeAnimations.delete(element)

        // If this was an out animation, hide the element after it completes
        if (direction === 'out') {
            // Store original styles if not already stored
            if (!hiddenElements.has(element)) {
                const computedStyle = window.getComputedStyle(element)
                hiddenElements.set(element, {
                    originalDisplay: computedStyle.display,
                    originalOpacity: computedStyle.opacity,
                    originalVisibility: computedStyle.visibility,
                    originalPointerEvents: computedStyle.pointerEvents
                })
            }
            // Hide the element
            element.style.opacity = '0'
            element.style.visibility = 'hidden'
            element.style.pointerEvents = 'none'
        }
    }, animation.duration * 1000)

    activeAnimations.set(element, {
        animationClass,
        timeoutId
    })

    return true
}

// Stop animation on a specific element
export function stopAnimation(element: HTMLElement): void {
    const active = activeAnimations.get(element)
    if (active) {
        clearTimeout(active.timeoutId)
        element.classList.remove(active.animationClass)
        element.style.removeProperty('--webanimate-duration')
        activeAnimations.delete(element)
    }
}

// Hide element that has an in animation (until animation plays)
export function hideElementForInAnimation(selector: string): boolean {
    const element = document.querySelector(selector) as HTMLElement
    if (!element) {
        // Element not found - silently return false (handled gracefully by extension)
        return false
    }

    // Only store original styles if not already hidden
    if (!hiddenElements.has(element)) {
        const computedStyle = window.getComputedStyle(element)
        hiddenElements.set(element, {
            originalDisplay: computedStyle.display,
            originalOpacity: computedStyle.opacity,
            originalVisibility: computedStyle.visibility,
            originalPointerEvents: computedStyle.pointerEvents
        })
    }

    // Hide the element invisibly while maintaining its DOM position and space
    element.style.opacity = '0'
    element.style.visibility = 'hidden'
    element.style.pointerEvents = 'none'
    return true
}

// Show element (restore original styles)
export function showElement(selector: string): boolean {
    const element = document.querySelector(selector) as HTMLElement
    if (!element) {
        // Element not found - silently return false (handled gracefully by extension)
        return false
    }

    const hidden = hiddenElements.get(element)
    if (hidden) {
        // Restore original styles
        element.style.display = hidden.originalDisplay
        element.style.opacity = hidden.originalOpacity
        element.style.visibility = hidden.originalVisibility
        element.style.pointerEvents = hidden.originalPointerEvents || ''
        hiddenElements.delete(element)
    } else {
        // If not in hidden map, just ensure it's visible
        element.style.removeProperty('display')
        element.style.removeProperty('opacity')
        element.style.removeProperty('visibility')
        element.style.removeProperty('pointer-events')
    }
    return true
}

// Stop all active animations
export function stopAllAnimations(): void {
    activeAnimations.forEach((active, element) => {
        clearTimeout(active.timeoutId)
        element.classList.remove(active.animationClass)
        element.style.removeProperty('--webanimate-duration')
    })
    activeAnimations.clear()
}

// Reset all hidden elements (re-hide elements with in animations)
export function resetHiddenElements(): void {
    hiddenElements.forEach((hidden, element) => {
        element.style.opacity = '0'
        element.style.visibility = 'hidden'
        element.style.pointerEvents = 'none'
    })
}

