import { useTab } from '../hooks/use-tab'
import { ArrowRight, Film } from 'lucide-react'
import { cn } from '../lib/utils'

function Popup() {
  const { tabId } = useTab()

  function openSidepanel() {
    if (!tabId) return
    chrome.sidePanel.open({ tabId: tabId })
    window.close()
  }

  function openEditor() {
    chrome.tabs.create({ url: chrome.runtime.getURL('src/editor/index.html') })
    window.close()
  }

  return (
    <div className='w-[300px] h-[350px] flex flex-col items-center justify-center p-6 bg-zinc-900 text-foreground relative overflow-hidden'>
      <div className="z-10 flex flex-col items-center gap-4 w-full">
        {/* Animate Button */}
        <button
          onClick={openSidepanel}
          disabled={!tabId}
          className={cn(
            "group w-full flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-semibold",
            "text-primary-foreground transition-all duration-200",
            "hover:bg-primary/90 hover:shadow-primary/30",
            !tabId && "opacity-50 cursor-not-allowed"
          )}
        >
          Animate this page
          <ArrowRight size={16} strokeWidth={2.5} className="transition-transform duration-200 group-hover:translate-x-1" />
        </button>

        {/* Editor Button */}
        <button
          onClick={openEditor}
          className={cn(
            "group w-full flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold",
            "bg-white/10 text-white/90 transition-all duration-200",
            "hover:bg-white/20 hover:text-white"
          )}
        >
          <Film size={16} strokeWidth={2} />
          Open Editor
        </button>

        {/* Version Footer */}
        <div className="text-[10px] text-muted-foreground/50 text-center mt-2">
          v1.0.0
        </div>
      </div>
    </div>
  )
}

export default Popup

