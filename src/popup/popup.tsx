import { useTab } from '../hooks/use-tab'

function Popup() {
  const { tabId } = useTab()

  function openSidepanel() {
    if (!tabId) return
    chrome.sidePanel.open({ tabId: tabId })
    window.close()
  }

  return (
    <div className='w-[269px] h-[269px] flex items-center justify-center'>
      <button onClick={openSidepanel}>animate this page</button>
    </div>
  )
}

export default Popup
