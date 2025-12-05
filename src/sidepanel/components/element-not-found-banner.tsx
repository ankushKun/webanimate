import { X } from 'lucide-react'
import { ElementInfo } from '../../types'
import { IconButton, Card } from '../../components'

export interface ElementNotFoundBannerProps {
    selector: string,
    element: ElementInfo,
    onClose: () => void
}

export const ElementNotFoundBanner = (props: ElementNotFoundBannerProps) => {
    const { selector, element, onClose } = props

    return (
        <Card className='mt-4 bg-red-500/5 border-red-500/20 space-y-3'>
            {/* Header */}
            <div className='flex items-center justify-between'>
                <div className='flex items-center gap-2'>
                    <div className='text-sm font-semibold text-red-400 flex items-center gap-2'>
                        <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500"></span>
                        </span>
                        Element Not Found
                    </div>
                </div>
                <IconButton
                    onClick={onClose}
                    icon={X}
                    size="sm"
                    variant="ghost"
                    className="h-6 w-6 text-red-400 hover:text-red-300 hover:bg-red-500/20"
                />
            </div>

            {/* Element Info */}
            <div className='space-y-2'>
                <div className='flex items-center gap-2'>
                    <div className='text-xs text-foreground flex items-center gap-2'>
                        <span className='text-primary font-medium'>{element.tagName}</span>
                        {element.id && <span className='text-blue-400 bg-blue-400/10 px-1.5 py-0.5 rounded-md'>#{element.id}</span>}
                        {element.className && typeof element.className === 'string' && <span className='text-yellow-400 bg-yellow-400/10 px-1.5 py-0.5 rounded-md'>.{element.className.split(' ')[0]}</span>}
                    </div>
                </div>

                {/* Selector */}
                <div className='text-xs text-muted-foreground'>
                    <div className='font-medium mb-1 opacity-70'>Selector:</div>
                    <div className='font-mono bg-background/50 p-2 rounded-lg border border-red-500/10 break-all text-red-300/80'>
                        {selector}
                    </div>
                </div>
            </div>

            {/* Message */}
            <div className='text-xs text-muted-foreground bg-red-500/5 p-2 rounded-lg border border-red-500/10'>
                This element cannot be found in the current page. It may have been removed or the page structure has changed.
            </div>
        </Card>
    )
}
