import { useEffect, useState } from "react"


// Custom hook that returns the current tab id
export function useTab() {
    const [tabId, setTabId] = useState<number>()
    const [tabActive, setTabActive] = useState<boolean>()
    const [tabName, setTabName] = useState<string>()

    useEffect(() => {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
            setTabId(tabs[0].id)
            setTabName(tabs[0].title)
        })
    }, [])

    useEffect(() => {
        function getActiveTabId() {
            console.log('getActiveTabId', tabId)
            chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
                console.log('getActiveTabId', tabs[0].id)
                setTabActive(tabs[0].id == tabId)
            })
        }
        getActiveTabId()
        chrome.tabs.onActivated.addListener(getActiveTabId)
        return () => chrome.tabs.onActivated.removeListener(getActiveTabId)
    }, [tabId])

    return { tabId, tabName, tabActive }
}