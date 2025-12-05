import { useRef, useCallback } from 'react'
import { TimelineRow, TimelineState } from "@xzdarcy/react-timeline-editor"
import { ElementInfo } from '../types'
import {
    TIMELINE_SCALE,
    TIMELINE_SCALE_WIDTH,
    TIMELINE_START_LEFT,
    AUTO_SCROLL_MAX_OFFSET,
    AUTO_SCROLL_VIEWPORT_RATIO
} from '../lib/constants'

export interface AnimationState {
    inPlayed: boolean
    outPlayed: boolean
}

export interface UseTimelinePlaybackOptions {
    rows: TimelineRow[]
    elements: Record<string, ElementInfo>
    onAnimationIn: (element: ElementInfo) => void
    onAnimationOut: (element: ElementInfo) => void
}

export interface UseTimelinePlaybackReturn {
    timelineRef: React.RefObject<TimelineState>
    timelineContainerRef: React.RefObject<HTMLDivElement>
    animationStatesRef: React.MutableRefObject<Record<string, AnimationState>>
    scrollToKeepCursorVisible: (time: number) => void
    resetAnimationStates: () => void
    getMaxEndTime: () => number
}

export function useTimelinePlayback({
    rows,
}: UseTimelinePlaybackOptions): UseTimelinePlaybackReturn {
    const timelineRef = useRef<TimelineState>(null)
    const timelineContainerRef = useRef<HTMLDivElement>(null)
    const animationStatesRef = useRef<Record<string, AnimationState>>({})

    const scrollToKeepCursorVisible = useCallback((time: number) => {
        if (!timelineRef.current || !timelineContainerRef.current) return

        try {
            const containerWidth = timelineContainerRef.current.clientWidth || 800
            const autoScrollFrom = Math.min(containerWidth * AUTO_SCROLL_VIEWPORT_RATIO, AUTO_SCROLL_MAX_OFFSET)

            const pixelsPerSecond = TIMELINE_SCALE_WIDTH / TIMELINE_SCALE
            const cursorPosition = time * pixelsPerSecond + TIMELINE_START_LEFT
            const left = cursorPosition - autoScrollFrom

            if (left >= 0) {
                timelineRef.current.setScrollLeft(left)
            } else {
                timelineRef.current.setScrollLeft(0)
            }
        } catch {
            // Silently fail if we can't access timeline internals
        }
    }, [])

    const resetAnimationStates = useCallback(() => {
        animationStatesRef.current = {}
    }, [])

    const getMaxEndTime = useCallback((): number => {
        const allActions = rows.flatMap(row => row.actions)
        return allActions.length > 0 ? Math.max(...allActions.map(a => a.end)) : 0
    }, [rows])

    return {
        timelineRef,
        timelineContainerRef,
        animationStatesRef,
        scrollToKeepCursorVisible,
        resetAnimationStates,
        getMaxEndTime
    }
}

// Helper to get all actions with their elements
export function getAllActionsWithElements(
    rows: TimelineRow[],
    elements: Record<string, ElementInfo>
) {
    return rows.flatMap(row =>
        row.actions.map(action => ({
            ...action,
            elementId: action.id.replace('action-', ''),
            element: elements[action.id.replace('action-', '')]
        }))
    ).filter(item => item.element).sort((a, b) => a.start - b.start)
}
