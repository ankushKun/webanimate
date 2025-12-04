import { useEffect, useState } from "react"


// Custom hook that returns the current tab id
export function useTab() {
    const [tabId, setTabId] = useState<number>()

    useEffect(() => {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            setTabId(tabs[0].id)
        })
    }, [])

    return { tabId }
}