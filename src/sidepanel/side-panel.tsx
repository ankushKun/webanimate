import { useState, useEffect, useRef } from 'react'
import { SquareDashedMousePointer, X, Copy, Check, ArrowRight, Magnet, Trash2, ArrowUp, ArrowDown, Play, Pause, Video, Download } from 'lucide-react'
import { cn, sendMessageToTab } from '../lib/utils'
import { ElementInfo, MessageHandlerInput, MessageType, HighlightElementResponse } from '../types'
import { useTab } from '../hooks/use-tab'
import { Timeline, TimelineAction, TimelineRow, TimelineState } from "@xzdarcy/react-timeline-editor"
import { nanoid } from "nanoid"

function SidePanel() {
    const [isInspecting, setIsInspecting] = useState(false)
    const [snapEnabled, setSnapEnabled] = useState(false)
    const [rows, setRows] = useState<TimelineRow[]>([{
        id: `row-0`,
        actions: []
    }])
    const [elements, setElements] = useState<Record<string, ElementInfo>>({})
    const [selectedElement, setSelectedElement] = useState<ElementInfo | null>(null)
    const [elementNotFound, setElementNotFound] = useState<{ selector: string, elementInfo: ElementInfo } | null>(null)
    const timelineRef = useRef<TimelineState>(null)
    const timelineContainerRef = useRef<HTMLDivElement>(null)
    const [isPlaying, setIsPlaying] = useState(false)
    const [animationStates, setAnimationStates] = useState<Record<string, { inPlayed: boolean, outPlayed: boolean }>>({})
    const { tabId, tabName, tabActive } = useTab()
    const [recordEnabled, setRecordEnabled] = useState(false)
    const [isRecording, setIsRecording] = useState(false)
    const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null)
    const [recordedMimeType, setRecordedMimeType] = useState<string>('video/webm')
    const mediaRecorderRef = useRef<MediaRecorder | null>(null)
    const recordedChunksRef = useRef<Blob[]>([])

    useEffect(() => {
        // if esc is pressec cancel inspection
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && isInspecting && tabId) {
                setIsInspecting(false)
                sendMessageToTab(tabId, { type: MessageType.INSPECT_ELEMENT, payload: { start: false } })
            }
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [isInspecting, tabId])

    // Clear highlights when sidebar is closed
    useEffect(() => {
        const handleVisibilityChange = () => {
            if (document.hidden && tabId) {
                // Sidebar is now hidden, clear all highlights
                sendMessageToTab(tabId, { type: MessageType.CLEAR_HIGHLIGHT })
                setSelectedElement(null)
            }
        }
        
        document.addEventListener('visibilitychange', handleVisibilityChange)
        
        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange)
        }
    }, [tabId])

    useEffect(() => {
        if (!tabId) return // Guard against undefined tabId

        if (!selectedElement) {
            sendMessageToTab(tabId, { type: MessageType.CLEAR_HIGHLIGHT })
            setElementNotFound(null)
            return
        }

        // Clear element not found state when selecting a new element
        setElementNotFound(null)

        // Send highlight message and handle response
        sendMessageToTab(tabId, { type: MessageType.HIGHLIGHT_ELEMENT, payload: selectedElement })
            .then((response: HighlightElementResponse | null) => {
                console.log('[WebAnimate] Side panel received highlight response:', response)
                if (response && response.success && !response.found) {
                    // Element not found, update state
                    console.log('[WebAnimate] Setting elementNotFound state')
                    setElementNotFound({
                        selector: response.selector || selectedElement.selector,
                        elementInfo: selectedElement
                    })
                } else if (response && !response.success && response.error) {
                    console.error('[WebAnimate] Highlight error:', response.error)
                } else if (!response) {
                    console.warn('[WebAnimate] No response received from content script')
                }
            })
            .catch((error) => {
                console.error('[WebAnimate] Error sending highlight message:', error)
            })
    }, [selectedElement, tabId])

    // Listen for element selection from content script
    useEffect(() => {
        function handleMessage({ message }: MessageHandlerInput) {
            switch (message.type) {
                case MessageType.INSPECT_ELEMENT:
                    // Handle cancelled inspection from Escape key
                    if (message.payload?.cancelled) {
                        setIsInspecting(false)
                    }
                    break
                case MessageType.SELECT_ELEMENT:
                    // setSelectedElement(message.payload as ElementInfo)
                    setIsInspecting(false)
                    // Also tell content script to stop inspection
                    if (tabId) {
                        sendMessageToTab(tabId, { type: MessageType.INSPECT_ELEMENT, payload: { start: false } })
                    }
                    const id = nanoid()
                    const elementInfo = message.payload as ElementInfo
                    elementInfo.id = elementInfo.id || id
                    // Initialize default animation values if not present
                    if (!elementInfo.inAnimation) {
                        elementInfo.inAnimation = { type: 'none', duration: 0.3 }
                    }
                    if (!elementInfo.outAnimation) {
                        elementInfo.outAnimation = { type: 'none', duration: 0.3 }
                    }
                    // Note: Don't hide elements immediately - only hide during playback
                    // This allows users to see and interact with elements when editing
                    // add the element to the timeline
                    setElements(prevElements => {
                        prevElements[elementInfo.id!] = elementInfo
                        return prevElements
                    })
                    setRows(prevRows => {
                        // Add action to the last row
                        const newRows = [...prevRows]

                        // Ensure we have at least one row
                        if (newRows.length === 0) {
                            newRows.push({
                                id: `row-0`,
                                actions: []
                            })
                        }

                        const lastRow = newRows[newRows.length - 1]
                        const lastAction = lastRow.actions[lastRow.actions.length - 1]
                        const newStart = lastAction ? lastAction.end : 0

                        lastRow.actions.push({
                            id: `action-${elementInfo.id}`,
                            start: lastAction ? newStart + 0.01 : 0,
                            end: lastAction ? newStart + 1 : 1,
                            effectId: 'some-effect',
                        })

                        return newRows
                    })
                    break
            }
        }

        chrome.runtime.onMessage.addListener(handleMessage)
        return () => chrome.runtime.onMessage.removeListener(handleMessage)
    }, [tabId])

    // Listen to Timeline time changes and trigger animations
    useEffect(() => {
        if (!timelineRef.current || !tabId) return

        const timeline = timelineRef.current
        const listener = timeline.listener

        // Function to scroll timeline to keep cursor in view
        // Based on the timeline editor's example: time * (scaleWidth / scale) + startLeft - autoScrollFrom
        const scrollToKeepCursorVisible = (time: number) => {
            if (!timelineRef.current || !timelineContainerRef.current) return

            try {
                // Use the same scale values as defined in Timeline props
                const scale = 1
                const scaleWidth = 160
                const startLeft = 20

                // Calculate the offset from left edge to keep cursor visible
                // This is the distance from the left edge where we want the cursor to be positioned
                const containerWidth = timelineContainerRef.current.clientWidth || 800
                const autoScrollFrom = Math.min(containerWidth * 0.6, 500) // 30% of container or 500px max

                // Calculate scroll position following the example formula:
                // left = time * (scaleWidth / scale) + startLeft - autoScrollFrom
                // This positions the cursor at 'autoScrollFrom' pixels from the left edge
                const pixelsPerSecond = scaleWidth / scale
                const cursorPosition = time * pixelsPerSecond + startLeft
                const left = cursorPosition - autoScrollFrom

                // Only scroll if the calculated position is valid (non-negative)
                if (left >= 0) {
                    timelineRef.current.setScrollLeft(left)
                } else {
                    timelineRef.current.setScrollLeft(0)
                }
            } catch (error) {
                // Silently fail if we can't access timeline internals
                console.debug('[WebAnimate] Could not scroll timeline:', error)
            }
        }

        // Listen to time changes (setTimeByTick event)
        const handleTimeChange = (args: { time: number; engine: any }) => {
            const time = args.time

            // Scroll to keep cursor visible only when playing
            if (timeline.isPlaying) {
                scrollToKeepCursorVisible(time)
            }
            // Get all actions sorted by start time
            const allActions = rows.flatMap(row =>
                row.actions.map(action => ({
                    ...action,
                    elementId: action.id.replace('action-', ''),
                    element: elements[action.id.replace('action-', '')]
                }))
            ).filter(item => item.element).sort((a, b) => a.start - b.start)

            // Check all actions in order
            allActions.forEach(({ start, end, id: actionId, element }) => {
                const stateKey = actionId
                const currentState = animationStates[stateKey] || { inPlayed: false, outPlayed: false }

                // Trigger in animation at start time
                if (time >= start && time < start + 0.15 && !currentState.inPlayed) {
                    if (element.inAnimation && element.inAnimation.type !== 'none') {
                        sendMessageToTab(tabId, {
                            type: MessageType.PLAY_ANIMATION,
                            payload: {
                                selector: element.selector,
                                animation: element.inAnimation,
                                direction: 'in'
                            }
                        })
                        setAnimationStates(prev => ({
                            ...prev,
                            [stateKey]: { inPlayed: true, outPlayed: false }
                        }))
                    }
                }

                // Trigger out animation at end time
                if (time >= end && time < end + 0.15 && currentState.inPlayed && !currentState.outPlayed) {
                    if (element.outAnimation && element.outAnimation.type !== 'none') {
                        sendMessageToTab(tabId, {
                            type: MessageType.PLAY_ANIMATION,
                            payload: {
                                selector: element.selector,
                                animation: element.outAnimation,
                                direction: 'out'
                            }
                        })
                        setAnimationStates(prev => ({
                            ...prev,
                            [stateKey]: { inPlayed: true, outPlayed: true }
                        }))
                    }
                }
            })
        }

        // Listen to pause event to stop all animations
        const handlePause = () => {
            if (tabId) {
                sendMessageToTab(tabId, { type: MessageType.STOP_ALL_ANIMATIONS })
                // Re-hide all elements with in animations when pausing
                sendMessageToTab(tabId, { type: MessageType.RESET_HIDDEN_ELEMENTS })
            }
            // Stop recording if active
            if (isRecording) {
                stopRecording()
            }
        }

        // Listen to ended event to reset states
        const handleEnded = () => {
            setAnimationStates({})
            // Re-hide all elements with in animations when playback ends
            if (tabId) {
                sendMessageToTab(tabId, { type: MessageType.RESET_HIDDEN_ELEMENTS })
            }
            // Reset timeline cursor to start when playback ends
            if (timelineRef.current) {
                timelineRef.current.setTime(0)
            }
            // Stop recording if active
            if (isRecording) {
                stopRecording()
            }
        }

        listener.on('setTimeByTick', handleTimeChange)
        listener.on('paused', () => {
            setIsPlaying(false)
            handlePause()
        })
        listener.on('play', () => {
            setIsPlaying(true)
        })
        listener.on('ended', () => {
            setIsPlaying(false)
            handleEnded()
        })

        return () => {
            listener.off('setTimeByTick', handleTimeChange)
            listener.off('paused', handlePause)
            listener.off('play', () => { })
            listener.off('ended', handleEnded)
        }
    }, [tabId, rows, elements, animationStates, isRecording])

    const startRecording = async () => {
        if (!tabId) return

        try {
            // Get the media stream for the tab using tabCapture
            // Use simplest configuration to capture exact tab dimensions without black borders
            chrome.tabCapture.capture(
                {
                    audio: false,
                    video: true
                },
                (stream) => {
                    if (!stream) {
                        console.error('[WebAnimate] Failed to capture tab stream')
                        setIsRecording(false)
                        return
                    }

                    // Log the actual video track settings to debug dimensions
                    const videoTrack = stream.getVideoTracks()[0]
                    if (videoTrack) {
                        const settings = videoTrack.getSettings()
                        console.log('[WebAnimate] Video track settings:', {
                            width: settings.width,
                            height: settings.height,
                            frameRate: settings.frameRate,
                            aspectRatio: settings.aspectRatio
                        })
                    }

                    // Initialize MediaRecorder with near-lossless quality settings
                    recordedChunksRef.current = []

                    // Try different codecs in order of preference
                    // Using extremely high bitrate (100 Mbps) for minimal compression
                    let options: MediaRecorderOptions
                    let mimeType = 'video/webm'

                    if (MediaRecorder.isTypeSupported('video/mp4')) {
                        // Prefer MP4 if supported
                        mimeType = 'video/mp4'
                        options = {
                            mimeType: 'video/mp4',
                            videoBitsPerSecond: 100000000 // 100 Mbps - near-lossless quality
                        }
                    } else if (MediaRecorder.isTypeSupported('video/x-matroska;codecs=avc1')) {
                        // Try Matroska with H.264
                        mimeType = 'video/x-matroska;codecs=avc1'
                        options = {
                            mimeType: 'video/x-matroska;codecs=avc1',
                            videoBitsPerSecond: 100000000
                        }
                    } else if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9')) {
                        // VP9 in WebM with near-lossless quality
                        mimeType = 'video/webm'
                        options = {
                            mimeType: 'video/webm;codecs=vp9',
                            videoBitsPerSecond: 100000000 // 100 Mbps - near-lossless quality
                        }
                    } else if (MediaRecorder.isTypeSupported('video/webm;codecs=h264')) {
                        mimeType = 'video/webm'
                        options = {
                            mimeType: 'video/webm;codecs=h264',
                            videoBitsPerSecond: 100000000
                        }
                    } else {
                        mimeType = 'video/webm'
                        options = {
                            videoBitsPerSecond: 100000000
                        }
                    }

                    console.log('[WebAnimate] Recording with format:', mimeType, 'at 100 Mbps')
                    const mediaRecorder = new MediaRecorder(stream, options)

                    // Store the mime type for download
                    setRecordedMimeType(mimeType)

                    mediaRecorder.ondataavailable = (event) => {
                        if (event.data.size > 0) {
                            recordedChunksRef.current.push(event.data)
                        }
                    }

                    mediaRecorder.onstop = () => {
                        // Create video blob and URL with the recorded mime type
                        const blob = new Blob(recordedChunksRef.current, { type: mimeType })
                        const url = URL.createObjectURL(blob)
                        setRecordedVideoUrl(url)

                        // Stop all tracks
                        stream.getTracks().forEach(track => track.stop())
                    }

                    // Request data in smaller chunks for better quality
                    mediaRecorder.start(100) // Collect data every 100ms
                    mediaRecorderRef.current = mediaRecorder
                    setIsRecording(true)
                }
            )
        } catch (error) {
            console.error('[WebAnimate] Error starting recording:', error)
            setIsRecording(false)
        }
    }

    const stopRecording = () => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop()
            mediaRecorderRef.current = null
            setIsRecording(false)
        }
    }

    const handlePlayPause = () => {
        if (!timelineRef.current || !tabId) return

        const timeline = timelineRef.current

        if (timeline.isPlaying) {
            timeline.pause()
        } else {
            // Clear all highlights when starting playback
            sendMessageToTab(tabId, { type: MessageType.CLEAR_HIGHLIGHT })
            setSelectedElement(null)

            // Hide all elements with in animations when starting playback
            rows.forEach(row => {
                row.actions.forEach(action => {
                    const elementId = action.id.replace('action-', '')
                    const element = elements[elementId]
                    if (element && element.inAnimation && element.inAnimation.type !== 'none') {
                        sendMessageToTab(tabId, {
                            type: MessageType.HIDE_ELEMENT,
                            payload: { selector: element.selector }
                        })
                    }
                })
            })

            // Reset to start if at the end
            const allActions = rows.flatMap(row => row.actions)
            const maxEnd = allActions.length > 0 ? Math.max(...allActions.map(a => a.end)) : 0
            const currentTime = timeline.getTime()

            if (maxEnd > 0 && currentTime >= maxEnd) {
                timeline.setTime(0)
                setAnimationStates({})
                // Re-hide all elements with in animations when resetting
                sendMessageToTab(tabId, { type: MessageType.RESET_HIDDEN_ELEMENTS })
            }

            // Start recording if enabled
            if (recordEnabled && !isRecording) {
                startRecording()
            }

            timeline.play({ autoEnd: true })
        }
    }

    const handleInspectToggle = () => {
        if (!tabId) return
        const newState = !isInspecting
        setIsInspecting(newState)
        sendMessageToTab(tabId, { type: MessageType.INSPECT_ELEMENT, payload: { start: newState } })
    }

    const moveActionToRow = (actionId: string, direction: 'up' | 'down') => {
        setRows(prevRows => {
            // Find the action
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

            // Remove action from source row
            const [actionToMove] = newRows[sourceRowIndex].actions.splice(sourceActionIndex, 1)

            // If target row doesn't exist, create it
            if (targetRowIndex < 0) {
                newRows.unshift({
                    id: `row-${nanoid()}`,
                    actions: [actionToMove]
                })
            } else if (targetRowIndex >= newRows.length) {
                newRows.push({
                    id: `row-${nanoid()}`,
                    actions: [actionToMove]
                })
            } else {
                // Add to existing target row
                newRows[targetRowIndex].actions.push(actionToMove)
            }

            // Remove source row if empty
            const adjustedSourceIndex = targetRowIndex < 0 ? sourceRowIndex + 1 : sourceRowIndex
            if (newRows[adjustedSourceIndex].actions.length === 0) {
                newRows.splice(adjustedSourceIndex, 1)
            }

            return newRows
        })
    }

    // const handleClearSelection = () => {
    // setSelectedElement(null)
    // }

    // const handleCopySelector = async () => {
    //     if (!selectedElement?.selector) return
    //     await navigator.clipboard.writeText(selectedElement.selector)
    //     setCopiedSelector(true)
    //     setTimeout(() => setCopiedSelector(false), 2000)
    // }

    return (

        <div className='p-3 min-h-screen'>
            {
                !tabActive && (
                    <div className='absolute inset-0 z-20 -m-3 flex items-center justify-center bg-background/80 backdrop-blur-sm'>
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
                )
            }
            {/* Toolbar */}
            <div className='flex items-center justify-between'>
                <div className='inline-flex items-center bg-card/50 backdrop-blur-sm border border-border/50 p-1 mb-2 rounded-xl'>
                    <button
                        onClick={handleInspectToggle}
                        title="Inspect Element"
                        className={cn(
                            'group relative flex items-center justify-center w-9 h-9 rounded-lg',
                            'transition-all duration-200 ease-out cursor-pointer',
                            isInspecting
                                ? 'bg-primary text-primary-foreground shadow-[0_0_20px_rgba(147,255,100,0.3)]'
                                : 'bg-transparent text-muted-foreground hover:text-foreground hover:bg-accent'
                        )}
                    >
                        <span className={cn(
                            'transition-transform duration-150',
                            isInspecting ? 'scale-110' : 'group-hover:scale-105'
                        )}>
                            <SquareDashedMousePointer size={18} strokeWidth={1.5} />
                        </span>
                    </button>
                </div>
                <div className='w-full' />
                <div className='inline-flex items-center gap-1 bg-card/50 backdrop-blur-sm border border-border/50 p-1 mb-2 rounded-xl'>
                    <button
                        onClick={handlePlayPause}
                        disabled={!tabId || rows.every(row => row.actions.length === 0)}
                        title={isPlaying ? "Pause" : "Play"}
                        className={cn(
                            'group relative flex items-center justify-center w-9 h-9 rounded-lg',
                            'transition-all duration-200 ease-out cursor-pointer',
                            isPlaying
                                ? 'bg-primary text-primary-foreground shadow-[0_0_20px_rgba(147,255,100,0.3)]'
                                : 'bg-transparent text-muted-foreground hover:text-foreground hover:bg-accent',
                            (!tabId || rows.every(row => row.actions.length === 0)) && 'opacity-50 cursor-not-allowed'
                        )}
                    >
                        <span className={cn(
                            'transition-transform duration-150',
                            isPlaying ? 'scale-110' : 'group-hover:scale-105'
                        )}>
                            {isPlaying ? (
                                <Pause size={18} strokeWidth={1.5} />
                            ) : (
                                <Play size={18} strokeWidth={1.5} />
                            )}
                        </span>
                    </button>
                    <button
                        onClick={() => setRecordEnabled(!recordEnabled)}
                        disabled={!tabId || rows.every(row => row.actions.length === 0) || isPlaying}
                        title={recordEnabled ? "Recording enabled (will record on play)" : "Enable recording"}
                        className={cn(
                            'group relative flex items-center justify-center w-9 h-9 rounded-lg',
                            'transition-all duration-200 ease-out cursor-pointer',
                            recordEnabled
                                ? 'bg-red-500/20 text-red-500'
                                : 'bg-transparent text-muted-foreground hover:text-foreground hover:bg-accent',
                            (!tabId || rows.every(row => row.actions.length === 0) || isPlaying) && 'opacity-50 cursor-not-allowed'
                        )}
                    >
                        <span className={cn(
                            'transition-transform duration-150',
                            recordEnabled ? 'scale-110' : 'group-hover:scale-105',
                            isRecording && 'animate-pulse'
                        )}>
                            <Video size={18} strokeWidth={1.5} />
                        </span>
                    </button>
                    <button
                        onClick={() => setSnapEnabled(!snapEnabled)}
                        title="Toggle Snapping"
                        className={cn(
                            'group relative flex items-center justify-center w-9 h-9 rounded-lg',
                            'transition-all duration-200 ease-out cursor-pointer',
                            snapEnabled
                                ? 'bg-primary/10'
                                : 'bg-transparent text-muted-foreground hover:text-foreground hover:bg-accent'
                        )}
                    >
                        <span className={cn(
                            'transition-transform duration-150',
                            snapEnabled ? 'scale-110' : 'group-hover:scale-105'
                        )}>
                            <Magnet size={18} strokeWidth={1.5} />
                        </span>
                    </button>
                </div>
            </div>

            <div ref={timelineContainerRef}>
                <Timeline
                    ref={timelineRef}
                    editorData={rows}
                    effects={{}}
                    onChange={(newRows) => setRows(newRows)}
                    autoScroll
                    autoReRender
                    gridSnap={snapEnabled}
                    dragLine={snapEnabled}
                    // scale={60}
                    // scaleWidth={20}
                    // startLeft={100}
                    onClickActionOnly={(e, { action }) => {
                        // Only called when clicking (not dragging), so safe to select
                        const elementId = action.id.replace('action-', '')
                        const element = elements[elementId]
                        if (element) {
                            if (selectedElement?.id === element.id) {
                                setSelectedElement(null)
                            } else {
                                setSelectedElement(element)
                            }
                        }
                    }}
                    style={{
                        maxWidth: '100%',
                        height: '150px',
                        borderRadius: '7px',
                    }}
                    getScaleRender={(scale) => <CustomScale scale={scale} />}
                    getActionRender={(action) => <ActionRenderer key={action.id} action={action} elements={elements} selectedElement={selectedElement} setSelectedElement={setSelectedElement} moveActionToRow={moveActionToRow} />}
                />
            </div>

            {/* Download button for recorded video */}
            {recordedVideoUrl && (
                <div className='mt-4 p-4 bg-card border border-border rounded-lg'>
                    <div className='flex items-center justify-between gap-3'>
                        <div className='text-sm font-medium text-foreground'>
                            Recording complete!
                        </div>
                        <button
                            onClick={() => {
                                // Determine file extension from mime type
                                let extension = 'webm'
                                if (recordedMimeType.includes('mp4')) {
                                    extension = 'mp4'
                                } else if (recordedMimeType.includes('matroska')) {
                                    extension = 'mkv'
                                } else if (recordedMimeType.includes('webm')) {
                                    extension = 'webm'
                                }

                                const a = document.createElement('a')
                                a.href = recordedVideoUrl
                                a.download = `webanimate-${new Date().getTime()}.${extension}`
                                a.click()
                            }}
                            className={cn(
                                'flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium',
                                'text-primary-foreground transition-all duration-200',
                                'hover:bg-primary/90 hover:shadow-[0_0_20px_rgba(147,255,100,0.3)]',
                                'active:scale-95'
                            )}
                        >
                            <Download size={16} strokeWidth={2} />
                            Download Video
                        </button>
                    </div>
                </div>
            )}

            {
                selectedElement && elementNotFound ? (
                    <ElementNotFoundBanner
                        selector={elementNotFound.selector}
                        element={elementNotFound.elementInfo}
                        onClose={() => {
                            setSelectedElement(null)
                            setElementNotFound(null)
                        }}
                    />
                ) : selectedElement ? (
                    <ElementDetailsPanel
                        element={selectedElement}
                        rows={rows}
                        setRows={setRows}
                        elements={elements}
                        setElements={setElements}
                        setSelectedElement={setSelectedElement}
                        onClose={() => setSelectedElement(null)}
                    />
                ) : null
            }

        </div>
    )
}

export default SidePanel

const CustomScale = (props: { scale: number }) => {
    const { scale } = props;
    const min = parseInt(scale / 60 + '');
    const second = (scale % 60 + '').padStart(2, '0');
    return <span className='text-xs text-muted-foreground'> {`${min}:${second}`} </span>
}

const ActionRenderer = (props: {
    action: TimelineAction,
    elements: Record<string, ElementInfo>,
    selectedElement: ElementInfo | null,
    setSelectedElement: (element: ElementInfo | null) => void,
    moveActionToRow: (actionId: string, direction: 'up' | 'down') => void
}) => {
    const { action, elements, selectedElement, setSelectedElement, moveActionToRow } = props;
    const [hovered, setHovered] = useState(false)
    const elementId = action.id.replace('action-', '')
    const element = elements[elementId]
    const selfSelected = element?.id === selectedElement?.id

    const handleMoveUp = (e: React.MouseEvent) => {
        e.preventDefault()
        e.stopPropagation()
        moveActionToRow(action.id, 'up')
    }

    const handleMoveDown = (e: React.MouseEvent) => {
        e.preventDefault()
        e.stopPropagation()
        moveActionToRow(action.id, 'down')
    }

    return <div className={cn('rounded-sm flex items-center justify-center gap-1 h-full select-none relative', selfSelected ? 'bg-primary/10' : '')}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
    >
        <div className='truncate'>{element?.tagName}</div>
        {(hovered) && <div className='flex flex-col items-center justify-center w-fit absolute right-3'>
            <ArrowUp size={14} className='cursor-pointer hover:text-primary transition-colors hover:scale-110 hover:bg-primary/10 rounded-sm' onClick={handleMoveUp} />
            <ArrowDown size={14} className='cursor-pointer hover:text-primary transition-colors hover:scale-110 hover:bg-primary/10 rounded-sm' onClick={handleMoveDown} />
        </div>}
    </div>
}

const ElementDetailsPanel = (props: {
    element: ElementInfo,
    rows: TimelineRow[],
    setRows: (rows: TimelineRow[]) => void,
    elements: Record<string, ElementInfo>,
    setElements: (elements: Record<string, ElementInfo> | ((prev: Record<string, ElementInfo>) => Record<string, ElementInfo>)) => void,
    setSelectedElement: (element: ElementInfo | null) => void,
    onClose: () => void
}) => {
    const { element, rows, setRows, elements, setElements, setSelectedElement, onClose } = props

    // Find the action for this element (recalculate on every render to get fresh data)
    const findAction = (): { action: TimelineAction, rowIndex: number, actionIndex: number } | null => {
        for (let i = 0; i < rows.length; i++) {
            const row = rows[i]
            for (let j = 0; j < row.actions.length; j++) {
                const action = row.actions[j]
                const actionElementId = action.id.replace('action-', '')
                if (actionElementId === element.id) {
                    return { action, rowIndex: i, actionIndex: j }
                }
            }
        }
        return null
    }

    const actionData = findAction()

    if (!actionData) {
        return (
            <div className='mt-4 p-4 bg-card border border-border rounded-lg'>
                <div className='text-sm text-muted-foreground'>Action not found</div>
            </div>
        )
    }

    const { action, rowIndex, actionIndex } = actionData
    const duration = action.end - action.start

    // Get the latest element data from state
    const currentElement = element.id ? elements[element.id] || element : element

    const updateAction = (updates: Partial<TimelineAction>) => {
        const newRows = [...rows]
        const currentAction = newRows[rowIndex].actions[actionIndex]
        newRows[rowIndex].actions[actionIndex] = { ...currentAction, ...updates }
        setRows(newRows)
    }

    const updateElementAnimation = (animationType: 'inAnimation' | 'outAnimation', animation: { type: string, duration: number }) => {
        if (!currentElement.id) return

        setElements(prevElements => {
            const updated = { ...prevElements }
            updated[currentElement.id!] = {
                ...updated[currentElement.id!],
                [animationType]: {
                    type: animation.type as any,
                    duration: animation.duration
                }
            }
            // Update selected element to reflect changes
            setSelectedElement(updated[currentElement.id!])
            return updated
        })
    }

    const deleteAction = () => {
        const newRows = [...rows]
        newRows[rowIndex].actions.splice(actionIndex, 1)

        // Remove row if it has no actions
        if (newRows[rowIndex].actions.length === 0) {
            newRows.splice(rowIndex, 1)
        }

        // Remove element from elements state
        if (currentElement.id) {
            setElements(prevElements => {
                const updated = { ...prevElements }
                delete updated[currentElement.id!]
                return updated
            })
        }

        setRows(newRows)
        onClose()
    }

    return (
        <div className='mt-4 p-4 bg-card border border-border rounded-lg space-y-4'>
            {/* Header */}
            <div className='flex items-center justify-between truncate max-w-full'>
                <div className='flex items-center gap-2 truncate max-w-full'>
                    <div className='text-sm font-semibold text-foreground truncate max-w-full'>
                        <span className='text-primary truncate max-w-full'>{element.tagName}</span>
                        {element.id && <span className='text-blue-400 truncate max-w-full'>#{element.id}</span>}
                        {element.className && typeof element.className === 'string' && <span className='text-yellow-400 truncate max-w-full'>.{element.className.split(' ')[0]}</span>}
                    </div>
                </div>
                <button
                    onClick={onClose}
                    className='text-muted-foreground hover:text-foreground transition-colors'
                >
                    <X size={16} />
                </button>
            </div>

            {/* Selector */}
            <div className='text-xs text-muted-foreground truncate' title={element.selector}>
                {element.selector}
            </div>

            {/* Timeline Controls */}
            <div className='space-y-2'>
                <div className='text-xs font-medium text-foreground'>Timeline</div>
                <div className='grid grid-cols-3 gap-2'>
                    <div>
                        <label className='text-xs text-muted-foreground'>Start</label>
                        <input
                            type='number'
                            value={action.start}
                            onChange={(e) => {
                                const newStart = parseFloat(e.target.value)
                                updateAction({ start: newStart, end: newStart + duration })
                            }}
                            step='0.1'
                            className='w-full px-2 py-1 text-xs bg-background border border-border rounded focus:outline-none focus:ring-1 focus:ring-primary'
                        />
                    </div>
                    <div>
                        <label className='text-xs text-muted-foreground'>End</label>
                        <input
                            type='number'
                            value={action.end}
                            onChange={(e) => updateAction({ end: parseFloat(e.target.value) })}
                            step='0.1'
                            className='w-full px-2 py-1 text-xs bg-background border border-border rounded focus:outline-none focus:ring-1 focus:ring-primary'
                        />
                    </div>
                    <div>
                        <label className='text-xs text-muted-foreground'>Duration</label>
                        <input
                            type='number'
                            value={duration.toFixed(2)}
                            onChange={(e) => updateAction({ end: action.start + parseFloat(e.target.value) })}
                            step='0.1'
                            className='w-full px-2 py-1 text-xs bg-background border border-border rounded focus:outline-none focus:ring-1 focus:ring-primary'
                        />
                    </div>
                </div>
            </div>

            {/* Animation Controls */}
            <div className='space-y-2'>
                <div className='text-xs font-medium text-foreground'>Animations</div>
                <div className='space-y-3'>
                    {/* In Animation */}
                    <div>
                        <label className='text-xs text-muted-foreground'>In Animation</label>
                        <div className='flex gap-2'>
                            <select
                                value={currentElement.inAnimation?.type || 'none'}
                                onChange={(e) => updateElementAnimation('inAnimation', {
                                    type: e.target.value,
                                    duration: currentElement.inAnimation?.duration || 0.3
                                })}
                                className='flex-1 px-2 py-1 text-xs bg-background border border-border rounded focus:outline-none focus:ring-1 focus:ring-primary'
                            >
                                <option value='none'>None</option>
                                <option value='fade-in'>Fade In</option>
                                <option value='slide-in-left'>Slide In Left</option>
                                <option value='slide-in-right'>Slide In Right</option>
                                <option value='slide-in-up'>Slide In Up</option>
                                <option value='slide-in-down'>Slide In Down</option>
                                <option value='scale-in'>Scale In</option>
                            </select>
                            <div className='w-20'>
                                <input
                                    type='number'
                                    placeholder='Duration'
                                    value={currentElement.inAnimation?.duration || 0.3}
                                    onChange={(e) => updateElementAnimation('inAnimation', {
                                        type: currentElement.inAnimation?.type || 'none',
                                        duration: parseFloat(e.target.value) || 0
                                    })}
                                    step='0.1'
                                    min='0'
                                    className='w-full px-2 py-1 text-xs bg-background border border-border rounded focus:outline-none focus:ring-1 focus:ring-primary'
                                />
                            </div>
                        </div>
                    </div>

                    {/* Out Animation */}
                    <div>
                        <label className='text-xs text-muted-foreground'>Out Animation</label>
                        <div className='flex gap-2'>
                            <select
                                value={currentElement.outAnimation?.type || 'none'}
                                onChange={(e) => updateElementAnimation('outAnimation', {
                                    type: e.target.value,
                                    duration: currentElement.outAnimation?.duration || 0.3
                                })}
                                className='flex-1 px-2 py-1 text-xs bg-background border border-border rounded focus:outline-none focus:ring-1 focus:ring-primary'
                            >
                                <option value='none'>None</option>
                                <option value='fade-out'>Fade Out</option>
                                <option value='slide-out-left'>Slide Out Left</option>
                                <option value='slide-out-right'>Slide Out Right</option>
                                <option value='slide-out-up'>Slide Out Up</option>
                                <option value='slide-out-down'>Slide Out Down</option>
                                <option value='scale-out'>Scale Out</option>
                            </select>
                            <div className='w-20'>
                                <input
                                    type='number'
                                    placeholder='Duration'
                                    value={currentElement.outAnimation?.duration || 0.3}
                                    onChange={(e) => updateElementAnimation('outAnimation', {
                                        type: currentElement.outAnimation?.type || 'none',
                                        duration: parseFloat(e.target.value) || 0
                                    })}
                                    step='0.1'
                                    min='0'
                                    className='w-full px-2 py-1 text-xs bg-background border border-border rounded focus:outline-none focus:ring-1 focus:ring-primary'
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Delete Button */}
            <button
                onClick={deleteAction}
                className='w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg hover:bg-red-400/20 transition-colors'
            >
                <Trash2 size={14} />
                Delete from Timeline
            </button>
        </div>
    )
}

const ElementNotFoundBanner = (props: {
    selector: string,
    element: ElementInfo,
    onClose: () => void
}) => {
    const { selector, element, onClose } = props

    return (
        <div className='mt-4 p-4 bg-red-400/5 border border-red-400/20 rounded-lg space-y-3'>
            {/* Header */}
            <div className='flex items-center justify-between'>
                <div className='flex items-center gap-2'>
                    <div className='text-sm font-semibold text-red-400'>
                        Element Not Found
                    </div>
                </div>
                <button
                    onClick={onClose}
                    className='text-muted-foreground hover:text-foreground transition-colors'
                >
                    <X size={16} />
                </button>
            </div>

            {/* Element Info */}
            <div className='space-y-2'>
                <div className='flex items-center gap-2'>
                    <div className='text-xs text-foreground'>
                        <span className='text-primary'>{element.tagName}</span>
                        {element.id && <span className='text-blue-400'>#{element.id}</span>}
                        {element.className && typeof element.className === 'string' && <span className='text-yellow-400'>.{element.className.split(' ')[0]}</span>}
                    </div>
                </div>

                {/* Selector */}
                <div className='text-xs text-muted-foreground'>
                    <div className='font-medium mb-1'>Selector:</div>
                    <div className='font-mono bg-background/50 p-2 rounded border border-border break-all'>
                        {selector}
                    </div>
                </div>
            </div>

            {/* Message */}
            <div className='text-xs text-muted-foreground'>
                This element cannot be found in the current page. It may have been removed or the page structure has changed.
            </div>
        </div>
    )
}