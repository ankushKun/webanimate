import { useEffect, useState } from "react"

/**
 * Custom hook that tracks the current tab's ID, name, and active state.
 * Used to maintain context about which tab the sidepanel is operating on.
 */
export function useTab() {
    const [tabId, setTabId] = useState<number>()
    const [tabActive, setTabActive] = useState<boolean>()
    const [tabName, setTabName] = useState<string>()

    // Get initial tab info on mount
    useEffect(() => {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            if (tabs[0]) {
                setTabId(tabs[0].id)
                setTabName(tabs[0].title)
            }
        })
    }, [])

    // Track whether the tab is still active
    useEffect(() => {
        function checkActiveTab() {
            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                setTabActive(tabs[0]?.id === tabId)
            })
        }

        checkActiveTab()
        chrome.tabs.onActivated.addListener(checkActiveTab)

        return () => chrome.tabs.onActivated.removeListener(checkActiveTab)
    }, [tabId])

    return { tabId, tabName, tabActive }
}