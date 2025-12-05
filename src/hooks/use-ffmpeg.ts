import { useRef, useState, useCallback } from 'react'
import { FFmpeg } from '@ffmpeg/ffmpeg'
import { fetchFile } from '@ffmpeg/util'
import { debug } from '../lib/debug'

export interface UseFfmpegReturn {
    loaded: boolean
    loading: boolean
    error: string | null
    progress: number
    load: () => Promise<boolean>
    trimVideo: (videoBlob: Blob, startTime: number, endTime: number, mimeType: string) => Promise<Blob | null>
    isProcessing: boolean
}

export function useFfmpeg(): UseFfmpegReturn {
    const ffmpegRef = useRef<FFmpeg | null>(null)
    const [loaded, setLoaded] = useState(false)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const [progress, setProgress] = useState(0)
    const [isProcessing, setIsProcessing] = useState(false)

    const load = useCallback(async (): Promise<boolean> => {
        if (loaded) return true
        if (loading) return false

        setLoading(true)
        setError(null)

        try {
            const ffmpeg = new FFmpeg()
            ffmpegRef.current = ffmpeg

            // Set up progress listener
            ffmpeg.on('progress', ({ progress: prog }) => {
                setProgress(Math.round(prog * 100))
            })

            // Set up log listener for debugging
            ffmpeg.on('log', ({ message }) => {
                debug.log('FFmpeg:', message)
            })

            // Load ffmpeg from local files to satisfy CSP
            await ffmpeg.load({
                coreURL: chrome.runtime.getURL('ffmpeg/ffmpeg-core.js'),
                wasmURL: chrome.runtime.getURL('ffmpeg/ffmpeg-core.wasm'),
            })

            setLoaded(true)
            setLoading(false)
            debug.log('FFmpeg loaded successfully')
            return true
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Failed to load FFmpeg'
            setError(errorMessage)
            setLoading(false)
            debug.error('FFmpeg load error:', err)
            return false
        }
    }, [loaded, loading])

    const trimVideo = useCallback(async (
        videoBlob: Blob,
        startTime: number,
        endTime: number,
        mimeType: string
    ): Promise<Blob | null> => {
        if (!loaded || !ffmpegRef.current) {
            setError('FFmpeg not loaded')
            return null
        }

        setIsProcessing(true)
        setProgress(0)

        try {
            const ffmpeg = ffmpegRef.current

            // Determine input/output format based on mime type
            const extension = mimeType.includes('mp4') ? 'mp4' : 'webm'
            const inputFileName = `input.${extension}`
            const outputFileName = `output.${extension}`

            // Write input file to FFmpeg's virtual file system
            await ffmpeg.writeFile(inputFileName, await fetchFile(videoBlob))

            // Calculate duration
            const duration = endTime - startTime

            // Run FFmpeg command to trim video
            // -i input: input file
            // -ss startTime: start time
            // -t duration: duration to capture
            // -c copy: copy codec (fast, no re-encoding)
            await ffmpeg.exec([
                '-i', inputFileName,
                '-ss', startTime.toString(),
                '-t', duration.toString(),
                '-c', 'copy',
                outputFileName
            ])

            // Read the output file
            const data = await ffmpeg.readFile(outputFileName)
            const outputBlob = new Blob([data as BlobPart], { type: mimeType })

            // Clean up files
            await ffmpeg.deleteFile(inputFileName)
            await ffmpeg.deleteFile(outputFileName)

            setIsProcessing(false)
            setProgress(100)
            debug.log('Video trimmed successfully')

            return outputBlob
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Failed to trim video'
            setError(errorMessage)
            setIsProcessing(false)
            debug.error('FFmpeg trim error:', err)
            return null
        }
    }, [loaded])

    return {
        loaded,
        loading,
        error,
        progress,
        load,
        trimVideo,
        isProcessing
    }
}
