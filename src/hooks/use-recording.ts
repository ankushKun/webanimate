import { useRef, useState, useCallback } from 'react'
import { debug } from '../lib/debug'
import {
    VIDEO_BITRATE,
    RECORDING_CHUNK_INTERVAL_MS,
    RECORDING_STARTUP_DELAY_MS,
    MIN_FRAME_RATE,
    MAX_FRAME_RATE
} from '../lib/constants'
import { MessageType } from '../types'

export interface UseRecordingOptions {
    tabId: number | undefined
    onRecordingComplete?: (videoUrl: string, mimeType: string) => void
}

export interface UseRecordingReturn {
    isRecording: boolean
    recordedVideoUrl: string | null
    recordedMimeType: string
    startRecording: () => Promise<boolean>
    stopRecording: () => void
    clearRecording: () => void
}

export function useRecording({ tabId, onRecordingComplete }: UseRecordingOptions): UseRecordingReturn {
    const [isRecording, setIsRecording] = useState(false)
    const [recordedVideoUrl, setRecordedVideoUrl] = useState<string | null>(null)
    const [recordedMimeType, setRecordedMimeType] = useState<string>('video/webm')

    const mediaRecorderRef = useRef<MediaRecorder | null>(null)
    const recordedChunksRef = useRef<Blob[]>([])

    const startRecording = useCallback((): Promise<boolean> => {
        return new Promise(async (resolve) => {
            if (!tabId) {
                resolve(false)
                return
            }

            try {
                // Get the tab's viewport size from the content script
                let tabWidth = 1920
                let tabHeight = 1080

                try {
                    const response = await chrome.tabs.sendMessage(tabId, {
                        message: { type: MessageType.GET_VIEWPORT_SIZE }
                    })
                    if (response?.width && response?.height) {
                        tabWidth = response.width
                        tabHeight = response.height
                        debug.log('Got viewport size:', tabWidth, 'x', tabHeight)
                    }
                } catch (e) {
                    debug.log('Could not get viewport size, using defaults')
                }

                chrome.tabCapture.capture(
                    {
                        audio: false,
                        video: true,
                        videoConstraints: {
                            mandatory: {
                                minWidth: tabWidth * 2,
                                maxWidth: tabWidth * 4,
                                minHeight: tabHeight * 2,
                                maxHeight: tabHeight * 4,
                                minFrameRate: MIN_FRAME_RATE,
                                maxFrameRate: MAX_FRAME_RATE
                            }
                        }
                    },
                    (stream) => {
                        if (!stream) {
                            debug.error('Failed to capture tab stream')
                            setIsRecording(false)
                            resolve(false)
                            return
                        }

                        // Log video track settings for debugging
                        const videoTrack = stream.getVideoTracks()[0]
                        if (videoTrack) {
                            const settings = videoTrack.getSettings()
                            debug.log('Video track settings:', {
                                width: settings.width,
                                height: settings.height,
                                frameRate: settings.frameRate,
                                aspectRatio: settings.aspectRatio
                            })
                        }

                        // Initialize MediaRecorder with WebM VP9
                        recordedChunksRef.current = []

                        let options: MediaRecorderOptions
                        let mimeType = 'video/webm'

                        // Use VP9 codec for best quality-to-size ratio
                        if (MediaRecorder.isTypeSupported('video/webm;codecs=vp9')) {
                            mimeType = 'video/webm'
                            options = {
                                mimeType: 'video/webm;codecs=vp9',
                                videoBitsPerSecond: VIDEO_BITRATE
                            }
                        } else {
                            // Fallback to default WebM
                            mimeType = 'video/webm'
                            options = { videoBitsPerSecond: VIDEO_BITRATE }
                        }

                        debug.log('Recording with WebM VP9 at', VIDEO_BITRATE / 1_000_000, 'Mbps')
                        const mediaRecorder = new MediaRecorder(stream, options)

                        setRecordedMimeType(mimeType)

                        mediaRecorder.ondataavailable = (event) => {
                            if (event.data.size > 0) {
                                recordedChunksRef.current.push(event.data)
                            }
                        }

                        mediaRecorder.onstop = () => {
                            const blob = new Blob(recordedChunksRef.current, { type: mimeType })
                            const url = URL.createObjectURL(blob)
                            setRecordedVideoUrl(url)
                            onRecordingComplete?.(url, mimeType)

                            // Stop all tracks
                            stream.getTracks().forEach(track => track.stop())
                        }

                        mediaRecorder.start(RECORDING_CHUNK_INTERVAL_MS)
                        mediaRecorderRef.current = mediaRecorder
                        setIsRecording(true)

                        // Wait for recording to stabilize
                        setTimeout(() => {
                            resolve(true)
                        }, RECORDING_STARTUP_DELAY_MS)
                    }
                )
            } catch (error) {
                debug.error('Error starting recording:', error)
                setIsRecording(false)
                resolve(false)
            }
        })
    }, [tabId, onRecordingComplete])

    const stopRecording = useCallback(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop()
            mediaRecorderRef.current = null
            setIsRecording(false)
        }
    }, [])

    const clearRecording = useCallback(() => {
        if (recordedVideoUrl) {
            URL.revokeObjectURL(recordedVideoUrl)
            setRecordedVideoUrl(null)
        }
    }, [recordedVideoUrl])

    return {
        isRecording,
        recordedVideoUrl,
        recordedMimeType,
        startRecording,
        stopRecording,
        clearRecording
    }
}
