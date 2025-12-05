import { useState } from 'react'
import { ArrowUp, ArrowDown } from 'lucide-react'
import { cn } from '../../lib/utils'
import { ElementInfo } from '../../types'
import { TimelineAction } from "@xzdarcy/react-timeline-editor"

export interface ActionRendererProps {
    action: TimelineAction,
    elements: Record<string, ElementInfo>,
    selectedElement: ElementInfo | null,
    setSelectedElement: (element: ElementInfo | null) => void,
    moveActionToRow: (actionId: string, direction: 'up' | 'down') => void
}

export const ActionRenderer = (props: ActionRendererProps) => {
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
