import { useState, useEffect } from 'react'
import { SquareDashedMousePointer, X, Copy, Check, ArrowRight } from 'lucide-react'
import { cn, sendMessageToTab } from '../lib/utils'
import { ElementInfo, MessageHandlerInput, MessageType } from '../types'
import { useTab } from '../hooks/use-tab'

function SidePanel() {
    const [isInspecting, setIsInspecting] = useState(false)
    const [selectedElement, setSelectedElement] = useState<ElementInfo | null>(null)
    const [copiedSelector, setCopiedSelector] = useState(false)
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
                    setSelectedElement(message.payload as ElementInfo)
                    setIsInspecting(false)
                    // Also tell content script to stop inspection
                    if (tabId) {
                        sendMessageToTab(tabId, { type: MessageType.INSPECT_ELEMENT, payload: { start: false } })
                    }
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

    const handleClearSelection = () => {
        setSelectedElement(null)
    }

    const handleCopySelector = async () => {
        if (!selectedElement?.selector) return
        await navigator.clipboard.writeText(selectedElement.selector)
        setCopiedSelector(true)
        setTimeout(() => setCopiedSelector(false), 2000)
    }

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
            <div className='inline-flex items-center bg-card/50 backdrop-blur-sm border border-border/50 p-1 rounded-xl'>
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

            {/* Inspecting indicator */}
            {isInspecting && (
                <div className='mt-3 flex items-center gap-2 text-sm text-muted-foreground animate-pulse'>
                    <span className='inline-block w-2 h-2 bg-primary rounded-full'></span>
                    Click an element on the page to select it
                </div>
            )}

            {/* Selected Element Info */}
            {selectedElement && (
                <div className='mt-4 bg-card border border-border rounded-xl overflow-hidden'>
                    {/* Header */}
                    <div className='flex items-center justify-between px-3 py-2 bg-accent/50 border-b border-border'>
                        <div className='flex items-center gap-2'>
                            <span className='text-primary font-semibold'>
                                {selectedElement.tagName}
                            </span>
                            {selectedElement.id && (
                                <span className='text-blue-400'>#{selectedElement.id}</span>
                            )}
                        </div>
                        <button
                            onClick={handleClearSelection}
                            className='p-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground transition-colors'
                            title="Clear selection"
                        >
                            <X size={14} />
                        </button>
                    </div>

                    {/* Content */}
                    <div className='p-3 space-y-3'>
                        {/* Selector */}
                        <div>
                            <label className='text-xs text-muted-foreground uppercase tracking-wider'>Selector</label>
                            <div className='mt-1 flex items-center gap-2'>
                                <code className='flex-1 text-xs bg-accent/50 px-2 py-1.5 rounded font-mono text-foreground truncate'>
                                    {selectedElement.selector}
                                </code>
                                <button
                                    onClick={handleCopySelector}
                                    className='p-1.5 rounded hover:bg-accent text-muted-foreground hover:text-foreground transition-colors'
                                    title="Copy selector"
                                >
                                    {copiedSelector ? <Check size={14} className='text-primary' /> : <Copy size={14} />}
                                </button>
                            </div>
                        </div>

                        {/* Text Content Preview */}
                        {selectedElement.innerText && (
                            <div>
                                <label className='text-xs text-muted-foreground uppercase tracking-wider'>Text Content</label>
                                <p className='mt-1 text-xs text-muted-foreground bg-accent/30 px-2 py-1.5 rounded line-clamp-2'>
                                    {selectedElement.innerText}
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Empty state */}
            {!selectedElement && !isInspecting && (
                <div className='mt-8 text-center text-muted-foreground'>
                    <SquareDashedMousePointer size={32} className='mx-auto mb-2 opacity-50' />
                    <p className='text-sm'>Click the inspect button to select an element</p>
                </div>
            )}


        </div>
    )
}

export default SidePanel
