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
    exportWithBackground: (
        videoBlob: Blob,
        backgroundBlob: Blob,
        padding: number,
        mimeType: string,
        duration: number
    ) => Promise<Blob | null>
    isProcessing: boolean
}

export function useFfmpeg(): UseFfmpegReturn {
    const ffmpegRef = useRef<FFmpeg | null>(null)
    const currentStepRef = useRef<number>(0)  // Track which step we're on for progress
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
                // Clamp progress between 0 and 1
                const clampedProg = Math.max(0, Math.min(1, prog))
                // Calculate step-aware progress
                // Step 0 = single step mode (0-100%)
                // Step 1 = first of two steps (0-50%)
                // Step 2 = second of two steps (50-100%)
                let stepProgress: number
                if (currentStepRef.current === 0) {
                    // Single step mode - full 0-100%
                    stepProgress = Math.round(clampedProg * 100)
                } else if (currentStepRef.current === 1) {
                    // Step 1 of 2 - 0-50%
                    stepProgress = Math.round(clampedProg * 50)
                } else {
                    // Step 2 of 2 - 50-100%
                    stepProgress = 50 + Math.round(clampedProg * 50)
                }
                setProgress(Math.min(100, stepProgress))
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

    const exportWithBackground = useCallback(async (
        videoBlob: Blob,
        backgroundBlob: Blob,
        padding: number,
        mimeType: string,
        duration: number
    ): Promise<Blob | null> => {
        if (!loaded || !ffmpegRef.current) {
            setError('FFmpeg not loaded')
            return null
        }

        setIsProcessing(true)
        setProgress(0)

        try {
            const ffmpeg = ffmpegRef.current

            // Get background image dimensions
            const bgBitmap = await createImageBitmap(backgroundBlob)
            const bgWidth = bgBitmap.width
            const bgHeight = bgBitmap.height
            bgBitmap.close()

            // Calculate available area for video (background minus padding on each side)
            const availableWidth = Math.max(16, bgWidth - padding * 2)
            const availableHeight = Math.max(16, bgHeight - padding * 2)

            debug.log(`Background: ${bgWidth}x${bgHeight}, Available: ${availableWidth}x${availableHeight}`)

            // Determine format based on mime type
            const extension = mimeType.includes('mp4') ? 'mp4' : 'webm'
            const videoFileName = `video.${extension}`
            const scaledVideoFileName = `scaled.${extension}`
            const bgFileName = 'background.png'
            const outputFileName = `output.${extension}`

            // Write input files to FFmpeg's virtual file system
            await ffmpeg.writeFile(videoFileName, await fetchFile(videoBlob))
            await ffmpeg.writeFile(bgFileName, await fetchFile(backgroundBlob))

            // Always scale the video to fit within the available area
            // This ensures the video fits properly on the background with padding
            currentStepRef.current = 1
            debug.log(`Step 1: Scaling video to fit ${availableWidth}x${availableHeight}...`)
            const step1Result = await ffmpeg.exec([
                '-i', videoFileName,
                '-vf', `scale=${availableWidth}:${availableHeight}:force_original_aspect_ratio=decrease,format=yuv420p`,
                '-c:v', 'libvpx',
                '-crf', '10',
                '-b:v', '10M',
                '-auto-alt-ref', '0',
                '-deadline', 'good',
                '-cpu-used', '4',
                '-c:a', 'copy',
                scaledVideoFileName
            ])

            if (step1Result !== 0) {
                throw new Error('Failed to scale video')
            }

            // Clean up original video to free memory
            await ffmpeg.deleteFile(videoFileName)

            // Step 2: Overlay scaled video on background
            currentStepRef.current = 2
            debug.log(`Step 2: Overlaying on background... (duration: ${duration}s)`)

            // Filter: scale background to output size, then overlay the video centered
            // Use fps filter to ensure consistent frame rate
            const filterComplex = [
                `[1:v]scale=${bgWidth}:${bgHeight},format=yuv420p,fps=60[bg]`,
                `[0:v]fps=60,format=yuv420p[video]`,
                `[bg][video]overlay=(main_w-overlay_w)/2:(main_h-overlay_h)/2`
            ].join(';')

            const step2Result = await ffmpeg.exec([
                '-i', scaledVideoFileName,
                '-loop', '1',
                '-framerate', '60',
                '-i', bgFileName,
                '-filter_complex', filterComplex,
                '-t', duration.toString(),
                '-r', '60',
                '-c:v', 'libvpx',
                '-pix_fmt', 'yuv420p',
                '-crf', '10',
                '-b:v', '10M',
                '-auto-alt-ref', '0',
                '-deadline', 'good',
                '-cpu-used', '2',
                '-c:a', 'copy',
                outputFileName
            ])

            if (step2Result !== 0) {
                throw new Error('Failed to overlay video on background')
            }

            // Read the output file
            const data = await ffmpeg.readFile(outputFileName)
            const outputBlob = new Blob([data as BlobPart], { type: mimeType })

            // Clean up files
            await ffmpeg.deleteFile(scaledVideoFileName)
            await ffmpeg.deleteFile(bgFileName)
            await ffmpeg.deleteFile(outputFileName)

            currentStepRef.current = 0
            setIsProcessing(false)
            setProgress(100)
            debug.log('Video exported with background successfully')

            return outputBlob
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Failed to export video with background'
            setError(errorMessage)
            currentStepRef.current = 0
            setIsProcessing(false)
            debug.error('FFmpeg export error:', err)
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
        exportWithBackground,
        isProcessing
    }
}

