import { useState, useEffect } from 'react'
import { SquareDashedMousePointer, X, Copy, Check, ArrowRight, Magnet, Trash2 } from 'lucide-react'
import { cn, sendMessageToTab } from '../lib/utils'
import { ElementInfo, MessageHandlerInput, MessageType } from '../types'
import { useTab } from '../hooks/use-tab'
import { Timeline, TimelineAction, TimelineRow } from "@xzdarcy/react-timeline-editor"
import { nanoid } from "nanoid"

function SidePanel() {
    const [isInspecting, setIsInspecting] = useState(false)
    const [snapEnabled, setSnapEnabled] = useState(false)
    const [rows, setRows] = useState<TimelineRow[]>([])
    const [elements, setElements] = useState<Record<string, ElementInfo>>({})
    const [selectedElement, setSelectedElement] = useState<ElementInfo | null>(null)
    const { tabId, tabName, tabActive } = useTab()

    useEffect(() => {
        // if esc is pressec cancel inspection
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && isInspecting) {
                setIsInspecting(false)
                sendMessageToTab(tabId!, { type: MessageType.INSPECT_ELEMENT, payload: { start: false } })
            }
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [isInspecting, tabId])

    useEffect(() => {
        if (!selectedElement) {
            sendMessageToTab(tabId!, { type: MessageType.CLEAR_HIGHLIGHT })
            return
        }
        sendMessageToTab(tabId!, { type: MessageType.HIGHLIGHT_ELEMENT, payload: selectedElement })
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
                    // add the element to the timeline
                    setElements(prevElements => {
                        prevElements[elementInfo.id] = elementInfo
                        return prevElements
                    })
                    setRows(prevRows => {
                        if (prevRows.length === 0) {
                            // Create first row with the action
                            return [{
                                id: `row-${prevRows.length}`,
                                actions: [
                                    {
                                        id: `action-${elementInfo.id}`,
                                        start: 0,
                                        end: 1,
                                        effectId: 'some-effect',
                                    }
                                ]
                            }]
                        } else {
                            // Add action to the last row
                            const newRows = [...prevRows]
                            const lastRow = newRows[newRows.length - 1]
                            const lastAction = lastRow.actions[lastRow.actions.length - 1]
                            const newStart = lastAction.end

                            lastRow.actions.push({
                                id: `action-${elementInfo.id}`,
                                start: newStart + 0.01,
                                end: newStart + 1,
                                effectId: 'some-effect',
                            })

                            return newRows
                        }
                    })
                    break
            }
        }

        chrome.runtime.onMessage.addListener(handleMessage)
        return () => chrome.runtime.onMessage.removeListener(handleMessage)
    }, [tabId])

    const handleInspectToggle = () => {
        const newState = !isInspecting
        setIsInspecting(newState)
        sendMessageToTab(tabId!, { type: MessageType.INSPECT_ELEMENT, payload: { start: newState } })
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
                                    onClick={() => chrome.tabs.update(tabId!, { active: true })}
                                    className={cn(
                                        'flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium',
                                        'text-primary-foreground transition-all duration-200',
                                        'hover:bg-primary/90 hover:shadow-[0_0_20px_rgba(147,255,100,0.3)]',
                                        'active:scale-95'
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
                <div className='inline-flex items-center bg-card/50 backdrop-blur-sm border border-border/50 p-1 mb-2 rounded-xl'>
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

            <Timeline
                editorData={rows}
                effects={{}}
                onChange={setRows}
                autoScroll
                autoReRender
                gridSnap={snapEnabled}
                style={{
                    maxWidth: '100%',
                    height: '150px',
                    borderRadius: '7px',
                }}
                getScaleRender={(scale) => <CustomScale scale={scale} />}
                getActionRender={(action) => <ActionRenderer key={action.id} action={action} elements={elements} selectedElement={selectedElement} setSelectedElement={setSelectedElement} />}
            />

            {
                selectedElement && (
                    <ElementDetailsPanel
                        element={selectedElement}
                        rows={rows}
                        setRows={setRows}
                        onClose={() => setSelectedElement(null)}
                    />
                )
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

const ActionRenderer = (props: { action: TimelineAction, elements: Record<string, ElementInfo>, selectedElement: ElementInfo | null, setSelectedElement: (element: ElementInfo | null) => void }) => {
    const { action, elements, selectedElement, setSelectedElement } = props;
    const elementId = action.id.replace('action-', '')
    const element = elements[elementId]
    return <div className={cn('rounded flex items-center justify-center h-full select-none', selectedElement?.id === elementId ? 'bg-primary/10' : '')}
        onClick={() => { element?.id === selectedElement?.id ? setSelectedElement(null) : setSelectedElement(element) }}>
        <div className='truncate'>{element?.tagName}</div>
    </div>
}

const ElementDetailsPanel = (props: {
    element: ElementInfo,
    rows: TimelineRow[],
    setRows: (rows: TimelineRow[]) => void,
    onClose: () => void
}) => {
    const { element, rows, setRows, onClose } = props

    // Find the action for this element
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

    const { action } = actionData
    const duration = action.end - action.start

    const updateAction = (updates: Partial<TimelineAction>) => {
        const newRows = [...rows]
        const { rowIndex, actionIndex } = actionData
        newRows[rowIndex].actions[actionIndex] = { ...action, ...updates }
        setRows(newRows)
    }

    const deleteAction = () => {
        const newRows = [...rows]
        const { rowIndex, actionIndex } = actionData
        newRows[rowIndex].actions.splice(actionIndex, 1)

        // Remove row if it has no actions
        if (newRows[rowIndex].actions.length === 0) {
            newRows.splice(rowIndex, 1)
        }

        setRows(newRows)
        onClose()
    }

    return (
        <div className='mt-4 p-4 bg-card border border-border rounded-lg space-y-4'>
            {/* Header */}
            <div className='flex items-center justify-between'>
                <div className='flex items-center gap-2'>
                    <div className='text-sm font-semibold text-foreground'>
                        <span className='text-primary'>{element.tagName}</span>
                        {element.id && <span className='text-blue-400'>#{element.id}</span>}
                        {element.className && <span className='text-yellow-400'>.{element.className.split(' ')[0]}</span>}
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
                                className='flex-1 px-2 py-1 text-xs bg-background border border-border rounded focus:outline-none focus:ring-1 focus:ring-primary'
                                defaultValue='none'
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
                                    defaultValue='0.3'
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
                                className='flex-1 px-2 py-1 text-xs bg-background border border-border rounded focus:outline-none focus:ring-1 focus:ring-primary'
                                defaultValue='none'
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
                                    defaultValue='0.3'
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