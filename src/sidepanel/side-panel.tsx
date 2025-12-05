import { useState, useEffect, useRef, useCallback } from 'react'
import { SquareDashedMousePointer, X, ArrowRight, Magnet, Play, Pause, Video, Download, Scissors } from 'lucide-react'
import { cn, sendMessageToTab } from '../lib/utils'
import { debug } from '../lib/debug'
import { ElementInfo, MessageType, HighlightElementResponse } from '../types'
import { useTab } from '../hooks/use-tab'
import { useRecording } from '../hooks/use-recording'
import { Timeline, TimelineRow, TimelineState } from "@xzdarcy/react-timeline-editor"
import { nanoid } from "nanoid"
import { IconButton } from '../components'
import { CustomScale, ActionRenderer, ElementDetailsPanel, ElementNotFoundBanner } from './components'
import {
    ANIMATION_TRIGGER_THRESHOLD_S,
    RECORDING_END_BUFFER_MS,
    RESET_DELAY_BUFFER_MS,
    HIGHLIGHT_RESET_DELAY_MS,
    DEFAULT_ANIMATION_DURATION,
    DEFAULT_ACTION_DURATION,
    ACTION_GAP,
    TIMELINE_SCALE,
    TIMELINE_SCALE_WIDTH,
    TIMELINE_START_LEFT,
    AUTO_SCROLL_MAX_OFFSET,
    AUTO_SCROLL_VIEWPORT_RATIO
} from '../lib/constants'

// ============================================================================
// Types
// ============================================================================

interface AnimationState {
    inPlayed: boolean
    outPlayed: boolean
}

interface ElementNotFoundState {
    selector: string
    elementInfo: ElementInfo
}

// ============================================================================
// Main Component
// ============================================================================

function SidePanel() {
    // Tab state
    const { tabId, tabName, tabActive } = useTab()

    // UI state
    const [isInspecting, setIsInspecting] = useState(false)
    const [snapEnabled, setSnapEnabled] = useState(false)
    const [isPlaying, setIsPlaying] = useState(false)
    const [recordEnabled, setRecordEnabled] = useState(false)
    const [reselectingActionId, setReselectingActionId] = useState<string | null>(null)
    const [displayTime, setDisplayTime] = useState(0)

    // Element state
    const [elements, setElements] = useState<Record<string, ElementInfo>>({})
    const [selectedElement, setSelectedElement] = useState<ElementInfo | null>(null)
    const [elementNotFound, setElementNotFound] = useState<ElementNotFoundState | null>(null)

    // Timeline state
    const [rows, setRows] = useState<TimelineRow[]>([{
        id: `row-0`,
        actions: []
    }])
    const timelineRef = useRef<TimelineState>(null)
    const timelineContainerRef = useRef<HTMLDivElement>(null)
    const animationStatesRef = useRef<Record<string, AnimationState>>({})

    // Recording hook
    const {
        isRecording,
        recordedVideoUrl,
        recordedMimeType,
        startRecording,
        stopRecording,
        clearRecording
    } = useRecording({ tabId })

    // ========================================================================
    // Keyboard shortcuts
    // ========================================================================

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && (isInspecting || reselectingActionId) && tabId) {
                setIsInspecting(false)
                setReselectingActionId(null)
                sendMessageToTab(tabId, { type: MessageType.INSPECT_ELEMENT, payload: { start: false } })
            }
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [isInspecting, reselectingActionId, tabId])

    // ========================================================================
    // Visibility change handler
    // ========================================================================

    useEffect(() => {
        const handleVisibilityChange = () => {
            if (document.hidden && tabId) {
                sendMessageToTab(tabId, { type: MessageType.CLEAR_HIGHLIGHT })
                setSelectedElement(null)
            }
        }
        document.addEventListener('visibilitychange', handleVisibilityChange)
        return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
    }, [tabId])

    // ========================================================================
    // Reset hidden elements when recording completes
    // ========================================================================

    useEffect(() => {
        if (recordedVideoUrl && tabId) {
            setTimeout(() => {
                sendMessageToTab(tabId, { type: MessageType.RESET_HIDDEN_ELEMENTS })
            }, HIGHLIGHT_RESET_DELAY_MS)
        }
    }, [recordedVideoUrl, tabId])

    // ========================================================================
    // Element highlight handler
    // ========================================================================

    useEffect(() => {
        if (!tabId) return

        if (!selectedElement) {
            sendMessageToTab(tabId, { type: MessageType.CLEAR_HIGHLIGHT })
            setElementNotFound(null)
            return
        }

        setElementNotFound(null)

        sendMessageToTab(tabId, { type: MessageType.HIGHLIGHT_ELEMENT, payload: selectedElement })
            .then((response: HighlightElementResponse | null) => {
                debug.log('Side panel received highlight response:', response)
                if (response?.success && !response.found) {
                    debug.log('Setting elementNotFound state')
                    setElementNotFound({
                        selector: response.selector || selectedElement.selector,
                        elementInfo: selectedElement
                    })
                } else if (response && !response.success && response.error) {
                    debug.error('Highlight error:', response.error)
                }
            })
            .catch((error) => {
                debug.error('Error sending highlight message:', error)
            })
    }, [selectedElement, tabId])

    // ========================================================================
    // Message listener for element selection
    // ========================================================================

    useEffect(() => {
        function handleMessage({ message }: { message: { type: string; payload?: any } }) {
            switch (message.type) {
                case MessageType.INSPECT_ELEMENT:
                    if (message.payload?.cancelled) {
                        setIsInspecting(false)
                        setReselectingActionId(null)
                    }
                    break

                case MessageType.SELECT_ELEMENT:
                    handleElementSelection(message.payload as ElementInfo)
                    break
            }
        }

        chrome.runtime.onMessage.addListener(handleMessage)
        return () => chrome.runtime.onMessage.removeListener(handleMessage)
    }, [tabId, reselectingActionId, elements])

    // ========================================================================
    // Element selection handler
    // ========================================================================

    const handleElementSelection = useCallback((elementInfo: ElementInfo) => {
        setIsInspecting(false)

        if (tabId) {
            sendMessageToTab(tabId, { type: MessageType.INSPECT_ELEMENT, payload: { start: false } })
        }

        // Initialize default animations
        if (!elementInfo.inAnimation) {
            elementInfo.inAnimation = { type: 'none', duration: DEFAULT_ANIMATION_DURATION }
        }
        if (!elementInfo.outAnimation) {
            elementInfo.outAnimation = { type: 'none', duration: DEFAULT_ANIMATION_DURATION }
        }

        if (reselectingActionId) {
            // Reselecting an existing action's element
            const oldElementId = reselectingActionId.replace('action-', '')
            const newId = nanoid()
            elementInfo.id = newId

            // Copy animation settings from old element
            const oldElement = elements[oldElementId]
            if (oldElement) {
                elementInfo.inAnimation = oldElement.inAnimation
                elementInfo.outAnimation = oldElement.outAnimation
            }

            // Update elements: remove old, add new
            setElements(prev => {
                const updated = { ...prev }
                delete updated[oldElementId]
                updated[newId] = elementInfo
                return updated
            })

            // Update action ID in rows
            setRows(prevRows => {
                const newRows = [...prevRows]
                for (let i = 0; i < newRows.length; i++) {
                    const actionIndex = newRows[i].actions.findIndex(a => a.id === reselectingActionId)
                    if (actionIndex !== -1) {
                        newRows[i].actions[actionIndex] = {
                            ...newRows[i].actions[actionIndex],
                            id: `action-${newId}`
                        }
                        break
                    }
                }
                return newRows
            })

            setReselectingActionId(null)
            setSelectedElement(elementInfo)
        } else {
            // Adding a new element at cursor position
            const id = nanoid()
            elementInfo.id = elementInfo.id || id

            setElements(prev => ({
                ...prev,
                [elementInfo.id!]: elementInfo
            }))

            setRows(prevRows => {
                const newRows = [...prevRows]

                if (newRows.length === 0) {
                    newRows.push({ id: `row-0`, actions: [] })
                }

                // Get cursor position from timeline
                const cursorTime = timelineRef.current?.getTime() || 0
                const newStart = cursorTime
                const newEnd = newStart + DEFAULT_ACTION_DURATION

                // Helper to check if new action overlaps with existing actions in a row
                const hasOverlap = (row: typeof newRows[0]) => {
                    return row.actions.some(action =>
                        // Check if ranges overlap: !(end1 <= start2 || start1 >= end2)
                        !(newEnd <= action.start || newStart >= action.end)
                    )
                }

                // Find a row without overlap
                let targetRowIndex = newRows.findIndex(row => !hasOverlap(row))

                if (targetRowIndex === -1) {
                    // No row without overlap found, create a new row
                    newRows.push({ id: `row-${nanoid()}`, actions: [] })
                    targetRowIndex = newRows.length - 1
                }

                newRows[targetRowIndex].actions.push({
                    id: `action-${elementInfo.id}`,
                    start: newStart,
                    end: newEnd,
                    effectId: 'some-effect',
                })

                return newRows
            })
        }
    }, [tabId, reselectingActionId, elements])

    // ========================================================================
    // Timeline playback handler
    // ========================================================================

    useEffect(() => {
        if (!timelineRef.current || !tabId) return

        const timeline = timelineRef.current
        const listener = timeline.listener

        const scrollToKeepCursorVisible = (time: number) => {
            if (!timelineRef.current || !timelineContainerRef.current) return

            try {
                const containerWidth = timelineContainerRef.current.clientWidth || 800
                const autoScrollFrom = Math.min(containerWidth * AUTO_SCROLL_VIEWPORT_RATIO, AUTO_SCROLL_MAX_OFFSET)
                const pixelsPerSecond = TIMELINE_SCALE_WIDTH / TIMELINE_SCALE
                const cursorPosition = time * pixelsPerSecond + TIMELINE_START_LEFT
                const left = cursorPosition - autoScrollFrom

                timelineRef.current.setScrollLeft(left >= 0 ? left : 0)
            } catch {
                debug.log('Could not scroll timeline')
            }
        }

        const handleTimeChange = (args: { time: number }) => {
            const time = args.time
            setDisplayTime(time)

            if (timeline.isPlaying) {
                scrollToKeepCursorVisible(time)
            }

            // Get all actions with their elements
            const allActions = rows.flatMap(row =>
                row.actions.map(action => ({
                    ...action,
                    elementId: action.id.replace('action-', ''),
                    element: elements[action.id.replace('action-', '')]
                }))
            ).filter(item => item.element).sort((a, b) => a.start - b.start)

            // Trigger animations at appropriate times
            allActions.forEach(({ start, end, id: actionId, element }) => {
                const stateKey = actionId
                const currentState = animationStatesRef.current[stateKey] || { inPlayed: false, outPlayed: false }

                // Trigger in animation
                if (time >= start && time < start + ANIMATION_TRIGGER_THRESHOLD_S && !currentState.inPlayed) {
                    animationStatesRef.current[stateKey] = { inPlayed: true, outPlayed: false }

                    if (element.inAnimation && element.inAnimation.type !== 'none') {
                        sendMessageToTab(tabId, {
                            type: MessageType.PLAY_ANIMATION,
                            payload: {
                                selector: element.selector,
                                animation: element.inAnimation,
                                direction: 'in'
                            }
                        })
                    }
                }

                // Trigger out animation
                const outAnimationDuration = element.outAnimation?.duration || 0
                const outAnimationStart = end - outAnimationDuration

                if (time >= outAnimationStart && time < outAnimationStart + ANIMATION_TRIGGER_THRESHOLD_S &&
                    currentState.inPlayed && !currentState.outPlayed) {
                    animationStatesRef.current[stateKey] = { inPlayed: true, outPlayed: true }

                    if (element.outAnimation && element.outAnimation.type !== 'none') {
                        sendMessageToTab(tabId, {
                            type: MessageType.PLAY_ANIMATION,
                            payload: {
                                selector: element.selector,
                                animation: element.outAnimation,
                                direction: 'out'
                            }
                        })
                    }
                }
            })
        }

        const handlePause = () => {
            sendMessageToTab(tabId, { type: MessageType.STOP_ALL_ANIMATIONS })
            if (!recordEnabled) {
                sendMessageToTab(tabId, { type: MessageType.RESET_HIDDEN_ELEMENTS })
            }
        }

        const handleEnded = () => {
            let maxOutAnimationDuration = 0
            rows.forEach(row => {
                row.actions.forEach(action => {
                    const elementId = action.id.replace('action-', '')
                    const element = elements[elementId]
                    if (element?.outAnimation && element.outAnimation.type !== 'none') {
                        maxOutAnimationDuration = Math.max(maxOutAnimationDuration, element.outAnimation.duration || 0)
                    }
                })
            })

            animationStatesRef.current = {}

            if (!recordEnabled) {
                const resetDelay = (maxOutAnimationDuration * 1000) + RESET_DELAY_BUFFER_MS
                setTimeout(() => {
                    sendMessageToTab(tabId, { type: MessageType.RESET_HIDDEN_ELEMENTS })
                }, resetDelay)
            }

            timelineRef.current?.setTime(0)
        }

        // Handle manual cursor drag/click
        const handleAfterSetTime = (args: { time: number }) => {
            setDisplayTime(args.time)
        }

        listener.on('setTimeByTick', handleTimeChange)
        listener.on('afterSetTime', handleAfterSetTime)
        listener.on('paused', () => {
            setIsPlaying(false)
            handlePause()
        })
        listener.on('play', () => setIsPlaying(true))
        listener.on('ended', () => {
            setIsPlaying(false)
            setDisplayTime(0)
            handleEnded()
        })

        return () => {
            listener.off('setTimeByTick', handleTimeChange)
            listener.off('afterSetTime', handleAfterSetTime)
            listener.off('paused', handlePause)
            listener.off('play', () => { })
            listener.off('ended', handleEnded)
        }
    }, [tabId, rows, elements, recordEnabled])

    // ========================================================================
    // Action handlers
    // ========================================================================

    const handlePlayPause = async () => {
        if (!timelineRef.current || !tabId) return

        const timeline = timelineRef.current

        if (timeline.isPlaying) {
            timeline.pause()
        } else {
            sendMessageToTab(tabId, { type: MessageType.CLEAR_HIGHLIGHT })
            setSelectedElement(null)

            // Hide elements with in animations
            rows.forEach(row => {
                row.actions.forEach(action => {
                    const elementId = action.id.replace('action-', '')
                    const element = elements[elementId]
                    if (element?.inAnimation?.type !== 'none') {
                        sendMessageToTab(tabId, {
                            type: MessageType.HIDE_ELEMENT,
                            payload: { selector: element.selector }
                        })
                    }
                })
            })

            const allActions = rows.flatMap(row => row.actions)
            const maxEnd = allActions.length > 0 ? Math.max(...allActions.map(a => a.end)) : 0
            const currentTime = timeline.getTime()

            if (maxEnd > 0 && currentTime >= maxEnd) {
                timeline.setTime(0)
                animationStatesRef.current = {}
                if (!recordEnabled) {
                    sendMessageToTab(tabId, { type: MessageType.RESET_HIDDEN_ELEMENTS })
                }
            }

            // Start recording if enabled
            if (recordEnabled && !isRecording) {
                const recordingStarted = await startRecording()
                if (recordingStarted && maxEnd > 0) {
                    const recordingDurationMs = (maxEnd * 1000) + RECORDING_END_BUFFER_MS
                    debug.log(`Recording will stop in ${recordingDurationMs}ms (${maxEnd}s)`)
                    setTimeout(() => stopRecording(), recordingDurationMs)
                }
            }

            timeline.play({ autoEnd: true })
        }
    }

    const handleInspectToggle = () => {
        if (!tabId) return
        const newState = !isInspecting

        if (newState) {
            sendMessageToTab(tabId, { type: MessageType.CLEAR_HIGHLIGHT })
            setSelectedElement(null)
        }

        setIsInspecting(newState)
        sendMessageToTab(tabId, { type: MessageType.INSPECT_ELEMENT, payload: { start: newState } })
    }

    const moveActionToRow = (actionId: string, direction: 'up' | 'down') => {
        setRows(prevRows => {
            let sourceRowIndex = -1
            let sourceActionIndex = -1

            for (let i = 0; i < prevRows.length; i++) {
                const actionIndex = prevRows[i].actions.findIndex(a => a.id === actionId)
                if (actionIndex !== -1) {
                    sourceRowIndex = i
                    sourceActionIndex = actionIndex
                    break
                }
            }

            if (sourceRowIndex === -1) return prevRows

            const newRows = [...prevRows]
            const targetRowIndex = direction === 'up' ? sourceRowIndex - 1 : sourceRowIndex + 1
            const [actionToMove] = newRows[sourceRowIndex].actions.splice(sourceActionIndex, 1)

            if (targetRowIndex < 0) {
                newRows.unshift({ id: `row-${nanoid()}`, actions: [actionToMove] })
            } else if (targetRowIndex >= newRows.length) {
                newRows.push({ id: `row-${nanoid()}`, actions: [actionToMove] })
            } else {
                newRows[targetRowIndex].actions.push(actionToMove)
            }

            const adjustedSourceIndex = targetRowIndex < 0 ? sourceRowIndex + 1 : sourceRowIndex
            if (newRows[adjustedSourceIndex].actions.length === 0) {
                newRows.splice(adjustedSourceIndex, 1)
            }

            return newRows
        })
    }

    const handleReselect = (actionId: string) => {
        setReselectingActionId(actionId)
        if (tabId) {
            sendMessageToTab(tabId, { type: MessageType.CLEAR_HIGHLIGHT })
            setSelectedElement(null)
            sendMessageToTab(tabId, { type: MessageType.INSPECT_ELEMENT, payload: { start: true } })
        }
    }

    const handleDownload = () => {
        if (!recordedVideoUrl) return

        let extension = 'webm'
        if (recordedMimeType.includes('mp4')) {
            extension = 'mp4'
        } else if (recordedMimeType.includes('matroska')) {
            extension = 'mkv'
        }

        const a = document.createElement('a')
        a.href = recordedVideoUrl
        a.download = `webanimate-${Date.now()}.${extension}`
        a.click()
    }

    const handleContinueEditing = async () => {
        if (!recordedVideoUrl) return

        try {
            // Store the video URL and mime type in session storage
            await chrome.storage.session.set({
                editorVideoUrl: recordedVideoUrl,
                editorVideoMimeType: recordedMimeType
            })

            // Open editor in new tab
            const editorUrl = chrome.runtime.getURL('src/editor/index.html')
            chrome.tabs.create({ url: editorUrl })
        } catch (error) {
            debug.error('Error opening editor:', error)
        }
    }

    // ========================================================================
    // Render
    // ========================================================================

    const hasActions = rows.some(row => row.actions.length > 0)
    const allActions = rows.flatMap(row => row.actions)
    const maxEnd = allActions.length > 0 ? Math.max(...allActions.map(a => a.end)) : 0

    // Format time display
    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60)
        const secs = Math.floor(seconds % 60)
        const frames = Math.floor((seconds % 1) * 60) // 60fps
        return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`
    }

    return (
        <div className='h-screen flex flex-col bg-zinc-900 text-foreground overflow-hidden'>
            {/* Tab inactive overlay */}
            {!tabActive && (
                <div className='absolute inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm'>
                    <div className='max-w-[90%] w-full rounded-xl border border-border bg-card p-6 shadow-lg'>
                        <div className='flex flex-col items-center gap-4 text-center'>
                            <div className='text-sm text-muted-foreground'>
                                Go back to <br /><span className='font-semibold text-primary truncate'>{tabName}</span><br /> to continue using WebAnimate
                            </div>
                            <button
                                onClick={() => tabId && chrome.tabs.update(tabId, { active: true })}
                                disabled={!tabId}
                                className={cn(
                                    'flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium',
                                    'text-primary-foreground transition-all duration-200',
                                    'hover:bg-primary/90 hover:shadow-[0_0_20px_rgba(147,255,100,0.3)]',
                                    'active:scale-95',
                                    !tabId && 'opacity-50 cursor-not-allowed'
                                )}
                            >
                                Switch to tab
                                <ArrowRight size={16} strokeWidth={2} />
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ============================================================ */}
            {/* TOP SECTION: Video Preview */}
            {/* ============================================================ */}
            <div className='p-3 pb-0'>
                <div className='video-preview-container rounded-xl overflow-hidden bg-black/40 border border-white/5 relative'>
                    {recordedVideoUrl ? (
                        <>
                            {/* Video Preview Header */}
                            <div className='absolute top-0 left-0 right-0 z-10 flex items-center justify-between p-2 bg-gradient-to-b from-black/60 to-transparent'>
                                <div className='flex items-center gap-2'>
                                    <div className='w-2 h-2 rounded-full bg-green-500 animate-pulse' />
                                    <span className='text-xs font-medium text-white/80'>Recording Ready</span>
                                </div>
                                <IconButton
                                    onClick={clearRecording}
                                    icon={X}
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 w-6 text-white/70 hover:text-white hover:bg-white/10"
                                    tooltip="Dismiss"
                                />
                            </div>
                            {/* Video Player */}
                            <video
                                src={recordedVideoUrl}
                                controls
                                className='w-full aspect-video object-contain bg-black'
                                playsInline
                            />
                            {/* Action Buttons */}
                            <div className='p-2 bg-black/30 flex gap-2'>
                                <button
                                    onClick={handleDownload}
                                    className={cn(
                                        'flex-1 flex items-center justify-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm font-medium',
                                        'text-white/90 transition-all duration-200 border border-white/10',
                                        'hover:bg-white/15 hover:border-white/20',
                                        'active:scale-[0.98]'
                                    )}
                                >
                                    <Download size={14} strokeWidth={2} />
                                    Download
                                </button>
                                <button
                                    onClick={handleContinueEditing}
                                    className={cn(
                                        'flex-1 flex items-center justify-center gap-2 rounded-lg bg-primary/90 px-3 py-2 text-sm font-medium',
                                        'text-primary-foreground transition-all duration-200',
                                        'hover:bg-primary hover:shadow-[0_0_15px_rgba(147,255,100,0.2)]',
                                        'active:scale-[0.98]'
                                    )}
                                >
                                    <Scissors size={14} strokeWidth={2} />
                                    Continue Editing
                                </button>
                            </div>
                        </>
                    ) : (
                        <></>
                    )}
                </div>
            </div>

            {/* ============================================================ */}
            {/* MIDDLE SECTION: Element Details & Prompts (Scrollable) */}
            {/* ============================================================ */}
            <div className='flex-1 p-3 space-y-3 hide-scrollbar'>
                {/* Element Details Panel */}
                {selectedElement && elementNotFound ? (
                    <ElementNotFoundBanner
                        selector={elementNotFound.selector}
                        element={elementNotFound.elementInfo}
                        onClose={() => {
                            setSelectedElement(null)
                            setElementNotFound(null)
                        }}
                    />
                ) : selectedElement ? (
                    <div className='animate-in'>
                        <ElementDetailsPanel
                            element={selectedElement}
                            rows={rows}
                            setRows={setRows}
                            elements={elements}
                            setElements={setElements}
                            setSelectedElement={setSelectedElement}
                            onClose={() => setSelectedElement(null)}
                            tabId={tabId}
                            onReselect={handleReselect}
                        />
                    </div>
                ) : (
                    /* Empty State - Prompt to select element */
                    <div className='flex flex-col items-center justify-center py-8 px-4'>
                        <div className='w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center mb-3'>
                            <SquareDashedMousePointer size={22} className='text-white/30' />
                        </div>
                        <p className='text-sm text-white/40 text-center'>
                            {hasActions ? 'Click an action on the timeline to edit' : 'Use the inspect button to select elements'}
                        </p>
                    </div>
                )}
            </div>

            {/* ============================================================ */}
            {/* BOTTOM SECTION: Timeline (Fixed) */}
            {/* ============================================================ */}
            <div className='flex-shrink-0 border-t border-white/10 bg-[#141418]'>
                {/* Transport Bar */}
                <div className='flex items-center justify-between px-3 py-2 border-b border-white/5'>
                    {/* Left: Tools */}
                    <div className='flex items-center gap-1'>
                        <IconButton
                            onClick={handleInspectToggle}
                            icon={SquareDashedMousePointer}
                            active={isInspecting}
                            tooltip="Inspect Element"
                            className='h-8 w-8'
                        />
                        <IconButton
                            onClick={() => setSnapEnabled(!snapEnabled)}
                            icon={Magnet}
                            active={snapEnabled}
                            tooltip="Toggle Snapping"
                            className='h-8 w-8'
                        />
                    </div>

                    {/* Center: Playback Controls & Time */}
                    <div className='flex items-center gap-3'>
                        {/* Play/Pause Button */}
                        <button
                            onClick={handlePlayPause}
                            disabled={!tabId || !hasActions}
                            className={cn(
                                'w-9 h-9 rounded-full flex items-center justify-center transition-all duration-200',
                                'bg-white/10 hover:bg-white/15 border border-white/10',
                                isPlaying && 'bg-primary/20 border-primary/30',
                                (!tabId || !hasActions) && 'opacity-40 cursor-not-allowed'
                            )}
                        >
                            {isPlaying ? (
                                <Pause size={16} className='text-white' />
                            ) : (
                                <Play size={16} className='text-white ml-0.5' />
                            )}
                        </button>

                        {/* Time Display */}
                        <div className='flex items-center gap-1 text-xs font-mono bg-black/30 px-2 py-1 rounded-md border border-white/5'>
                            <span className='text-white/70'>{formatTime(displayTime)}</span>
                            <span className='text-white/30'>/</span>
                            <span className='text-white/40'>{formatTime(maxEnd)}</span>
                        </div>
                    </div>

                    {/* Right: Recording Controls */}
                    <div className='flex items-center gap-1'>
                        <IconButton
                            onClick={() => setRecordEnabled(!recordEnabled)}
                            disabled={!tabId || !hasActions || isPlaying}
                            icon={Video}
                            active={recordEnabled}
                            variant={recordEnabled ? 'danger' : 'default'}
                            className={cn('h-8 w-8', isRecording && 'animate-pulse')}
                            tooltip={recordEnabled ? "Recording enabled" : "Enable recording"}
                        />
                    </div>
                </div>

                {/* Timeline Container */}
                <div
                    ref={timelineContainerRef}
                    className="timeline-wrapper w-full overflow-hidden bg-[#0f0f12]"
                    onClick={() => setSelectedElement(null)}
                >
                    <Timeline
                        ref={timelineRef}
                        editorData={rows}
                        effects={{}}
                        onChange={setRows}
                        autoScroll
                        autoReRender
                        gridSnap={snapEnabled}
                        dragLine={snapEnabled}
                        onClickActionOnly={(e, { action }) => {
                            e?.stopPropagation?.()
                            const elementId = action.id.replace('action-', '')
                            const element = elements[elementId]
                            if (element) {
                                setSelectedElement(selectedElement?.id === element.id ? null : element)
                            }
                        }}
                        onClickRow={() => setSelectedElement(null)}
                        style={{
                            maxWidth: '100%',
                            minWidth: '100%',
                            height: '180px',
                        }}
                        getScaleRender={(scale) => <CustomScale scale={scale} />}
                        getActionRender={(action) => (
                            <ActionRenderer
                                key={action.id}
                                action={action}
                                elements={elements}
                                selectedElement={selectedElement}
                                setSelectedElement={setSelectedElement}
                                moveActionToRow={moveActionToRow}
                            />
                        )}
                    />
                </div>
            </div>
        </div>
    )
}

export default SidePanel