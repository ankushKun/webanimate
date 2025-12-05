import { X, Trash2, Clock, Timer, Layers, Sparkles, RefreshCw } from 'lucide-react'
import { ElementInfo } from '../../types'
import { TimelineAction, TimelineRow } from "@xzdarcy/react-timeline-editor"
import { IconButton, Card, Label, InputGroup, NumberInput, Select } from '../../components'

export interface ElementDetailsPanelProps {
    element: ElementInfo,
    rows: TimelineRow[],
    setRows: (rows: TimelineRow[]) => void,
    elements: Record<string, ElementInfo>,
    setElements: (elements: Record<string, ElementInfo> | ((prev: Record<string, ElementInfo>) => Record<string, ElementInfo>)) => void,
    setSelectedElement: (element: ElementInfo | null) => void,
    onClose: () => void,
    tabId: number | undefined,
    onReselect: (actionId: string) => void
}

export const ElementDetailsPanel = (props: ElementDetailsPanelProps) => {
    const { element, rows, setRows, elements, setElements, setSelectedElement, onClose, tabId, onReselect } = props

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
            <Card className='mt-4'>
                <div className='text-sm text-muted-foreground'>Action not found</div>
            </Card>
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
        <Card className='mt-4 space-y-4'>
            {/* Header with Toolbar */}
            <div className='flex items-center justify-between truncate max-w-full pb-2 border-b border-border/30'>
                <div className='flex items-center gap-2 truncate max-w-full'>
                    <div className='text-sm font-semibold text-foreground truncate max-w-full flex items-center gap-2'>
                        <span className='text-primary truncate max-w-full'>{element.tagName}</span>
                        {element.id && <span className='text-blue-400 text-xs font-normal truncate max-w-full bg-blue-400/10 px-1.5 py-0.5 rounded-md'>#{element.id}</span>}
                        {element.className && typeof element.className === 'string' && <span className='text-yellow-400 text-xs font-normal truncate max-w-full bg-yellow-400/10 px-1.5 py-0.5 rounded-md'>.{element.className.split(' ')[0]}</span>}
                    </div>
                </div>
                {/* Toolbar */}
                <div className='flex items-center gap-1'>
                    <IconButton
                        onClick={() => onReselect(action.id)}
                        icon={RefreshCw}
                        size="sm"
                        variant="ghost"
                        className="h-6 w-6"
                        tooltip="Reselect Element"
                    />
                    <IconButton
                        onClick={deleteAction}
                        icon={Trash2}
                        size="sm"
                        variant="ghost"
                        className="h-6 w-6 text-red-400 hover:text-red-300 hover:bg-red-500/20"
                        tooltip="Delete from Timeline"
                    />
                    <IconButton
                        onClick={onClose}
                        icon={X}
                        size="sm"
                        variant="ghost"
                        className="h-6 w-6"
                        tooltip="Close"
                    />
                </div>
            </div>

            {/* Selector */}
            <div className='text-xs text-muted-foreground truncate bg-background/30 p-2 rounded-lg border border-border/30 font-mono' title={element.selector}>
                {element.selector}
            </div>

            {/* Timeline Controls */}
            <div className='space-y-2'>
                <Label icon={Clock}>Timeline</Label>
                <InputGroup className="grid grid-cols-3 gap-2 bg-transparent border-none p-0">
                    <NumberInput
                        label="Start"
                        value={action.start}
                        onChange={(e) => {
                            const newStart = parseFloat(e.target.value)
                            updateAction({ start: newStart, end: newStart + duration })
                        }}
                        step={0.1}
                        icon={Timer}
                    />
                    <NumberInput
                        label="End"
                        value={action.end}
                        onChange={(e) => updateAction({ end: parseFloat(e.target.value) })}
                        step={0.1}
                        icon={Timer}
                    />
                    <NumberInput
                        label="Duration"
                        value={parseFloat(duration.toFixed(2))}
                        onChange={(e) => updateAction({ end: action.start + parseFloat(e.target.value) })}
                        step={0.1}
                        icon={Timer}
                    />
                </InputGroup>
            </div>

            {/* Animation Controls */}
            <div className='space-y-3'>
                <Label icon={Sparkles}>Animations</Label>

                {/* In Animation */}
                <div className="bg-secondary/20 p-2 rounded-xl border border-border/30 space-y-2">
                    <div className='text-[10px] uppercase tracking-wider font-semibold text-muted-foreground ml-1'>In Animation</div>
                    <div className='flex gap-2'>
                        <Select
                            value={currentElement.inAnimation?.type || 'none'}
                            onChange={(e) => updateElementAnimation('inAnimation', {
                                type: e.target.value,
                                duration: currentElement.inAnimation?.duration || 0.5
                            })}
                            icon={Layers}
                        >
                            <option value='none'>None</option>
                            <option value='fade-in'>Fade In</option>
                            <option value='slide-in-left'>Slide In Left</option>
                            <option value='slide-in-right'>Slide In Right</option>
                            <option value='slide-in-up'>Slide In Up</option>
                            <option value='slide-in-down'>Slide In Down</option>
                            <option value='scale-in'>Scale In</option>
                        </Select>
                        <div className='w-24'>
                            <NumberInput
                                placeholder='Duration'
                                value={currentElement.inAnimation?.duration || 0.5}
                                onChange={(e) => updateElementAnimation('inAnimation', {
                                    type: currentElement.inAnimation?.type || 'none',
                                    duration: parseFloat(e.target.value) || 0
                                })}
                                step={0.1}
                                min={0}
                                icon={Timer}
                            />
                        </div>
                    </div>
                </div>

                {/* Out Animation */}
                <div className="bg-secondary/20 p-2 rounded-xl border border-border/30 space-y-2">
                    <div className='text-[10px] uppercase tracking-wider font-semibold text-muted-foreground ml-1'>Out Animation</div>
                    <div className='flex gap-2'>
                        <Select
                            value={currentElement.outAnimation?.type || 'none'}
                            onChange={(e) => updateElementAnimation('outAnimation', {
                                type: e.target.value,
                                duration: currentElement.outAnimation?.duration || 0.5
                            })}
                            icon={Layers}
                        >
                            <option value='none'>None</option>
                            <option value='fade-out'>Fade Out</option>
                            <option value='slide-out-left'>Slide Out Left</option>
                            <option value='slide-out-right'>Slide Out Right</option>
                            <option value='slide-out-up'>Slide Out Up</option>
                            <option value='slide-out-down'>Slide Out Down</option>
                            <option value='scale-out'>Scale Out</option>
                        </Select>
                        <div className='w-24'>
                            <NumberInput
                                placeholder='Duration'
                                value={currentElement.outAnimation?.duration || 0.5}
                                onChange={(e) => updateElementAnimation('outAnimation', {
                                    type: currentElement.outAnimation?.type || 'none',
                                    duration: parseFloat(e.target.value) || 0
                                })}
                                step={0.1}
                                min={0}
                                icon={Timer}
                            />
                        </div>
                    </div>
                </div>
            </div>
        </Card>
    )
}
