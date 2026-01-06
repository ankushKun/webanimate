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
        cornerRadius: number,
        previewVideoWidth: number,
        mimeType: string,
        duration: number
    ) => Promise<Blob | null>
    encodeFrames: (
        frames: ImageData[],
        fps: number,
        width: number,
        height: number,
        audioBlob?: Blob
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
        cornerRadius: number,
        previewVideoWidth: number,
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

            // Get background dimensions
            const bgBitmap = await createImageBitmap(backgroundBlob)
            const bgWidth = bgBitmap.width - (bgBitmap.width % 2) // Ensure even
            const bgHeight = bgBitmap.height - (bgBitmap.height % 2)
            bgBitmap.close()

            // Calculate available area and scaled video size
            const availableWidth = Math.max(16, bgWidth - padding * 2)
            const availableHeight = Math.max(16, bgHeight - padding * 2)

            // Get video dimensions to calculate aspect ratio
            const videoEl = document.createElement('video')
            videoEl.src = URL.createObjectURL(videoBlob)
            videoEl.muted = true
            await new Promise<void>((resolve, reject) => {
                videoEl.onloadedmetadata = () => resolve()
                videoEl.onerror = () => reject(new Error('Failed to load video'))
            })
            const videoAspect = videoEl.videoWidth / videoEl.videoHeight
            URL.revokeObjectURL(videoEl.src)

            let scaledWidth: number, scaledHeight: number
            if (availableWidth / availableHeight > videoAspect) {
                scaledHeight = availableHeight
                scaledWidth = Math.round(availableHeight * videoAspect)
            } else {
                scaledWidth = availableWidth
                scaledHeight = Math.round(availableWidth / videoAspect)
            }
            // Ensure even dimensions
            scaledWidth = scaledWidth - (scaledWidth % 2)
            scaledHeight = scaledHeight - (scaledHeight % 2)

            debug.log(`Background: ${bgWidth}x${bgHeight}, Video scaled: ${scaledWidth}x${scaledHeight}, Padding: ${padding}px, Corner Radius: ${cornerRadius}px`)

            // Calculate overlay position (centered)
            const overlayX = Math.round((bgWidth - scaledWidth) / 2)
            const overlayY = Math.round((bgHeight - scaledHeight) / 2)

            // Write input files
            await ffmpeg.writeFile('input.webm', await fetchFile(videoBlob))
            await ffmpeg.writeFile('background.png', await fetchFile(backgroundBlob))

            // Create rounded corner mask using Canvas (much more efficient than FFmpeg filters)
            // Scale the corner radius to match the preview appearance
            const radiusScale = previewVideoWidth > 0 ? scaledWidth / previewVideoWidth : 1
            const scaledCornerRadius = Math.round(cornerRadius * radiusScale)

            debug.log(`Corner radius: ${cornerRadius}px (preview) -> ${scaledCornerRadius}px (export, scale: ${radiusScale.toFixed(2)}x)`)

            const maskCanvas = document.createElement('canvas')
            maskCanvas.width = scaledWidth
            maskCanvas.height = scaledHeight
            const ctx = maskCanvas.getContext('2d')!
            ctx.fillStyle = 'black'
            ctx.fillRect(0, 0, scaledWidth, scaledHeight)
            ctx.fillStyle = 'white'
            ctx.beginPath()
            ctx.roundRect(0, 0, scaledWidth, scaledHeight, scaledCornerRadius)
            ctx.fill()

            const maskBlob = await new Promise<Blob>((resolve) => {
                maskCanvas.toBlob((blob) => resolve(blob!), 'image/png')
            })
            await ffmpeg.writeFile('mask.png', await fetchFile(maskBlob))

            // Step 1: Scale video and apply rounded corners mask
            currentStepRef.current = 1
            setProgress(10)
            debug.log('Step 1: Scaling video and applying rounded corners...')

            // Use a filter complex that:
            // 1. Scales the video to target size
            // 2. Applies the mask for rounded corners (alphamerge uses grayscale luminance as alpha)
            // 3. Overlays on the background
            // 4. Converts to yuv420p to remove alpha (final output doesn't need transparency)
            const filterComplex = [
                // Scale video to target size with alpha channel
                `[0:v]scale=${scaledWidth}:${scaledHeight},format=yuva420p[scaled]`,
                // Convert mask to grayscale (luminance becomes alpha: white=opaque, black=transparent)
                `[1:v]format=gray[mask]`,
                // Merge scaled video with mask as alpha
                `[scaled][mask]alphamerge[rounded]`,
                // Scale background to output size and overlay the rounded video, then strip alpha
                `[2:v]scale=${bgWidth}:${bgHeight}[bg]`,
                `[bg][rounded]overlay=${overlayX}:${overlayY},format=yuv420p[out]`
            ].join(';')

            const result = await ffmpeg.exec([
                '-i', 'input.webm',
                '-i', 'mask.png',
                '-loop', '1',
                '-i', 'background.png',
                '-filter_complex', filterComplex,
                '-map', '[out]',
                '-map', '0:a?',
                '-c:v', 'libvpx',
                '-pix_fmt', 'yuv420p',
                '-b:v', '8M',
                '-crf', '15',
                '-auto-alt-ref', '0',
                '-deadline', 'good',
                '-cpu-used', '4',
                '-c:a', 'libopus',
                '-t', duration.toString(),
                '-y',
                'output.webm'
            ])

            if (result !== 0) {
                throw new Error('FFmpeg processing failed')
            }

            setProgress(90)
            debug.log('Step 2: Reading output file...')

            // Read and return the output
            const data = await ffmpeg.readFile('output.webm')
            const outputBlob = new Blob([data as BlobPart], { type: 'video/webm' })

            // Clean up
            await ffmpeg.deleteFile('input.webm')
            await ffmpeg.deleteFile('background.png')
            await ffmpeg.deleteFile('mask.png')
            await ffmpeg.deleteFile('output.webm')

            currentStepRef.current = 0
            setIsProcessing(false)
            setProgress(100)
            debug.log(`Video exported successfully: ${(outputBlob.size / 1024 / 1024).toFixed(2)}MB`)

            return outputBlob
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Failed to export video'
            setError(errorMessage)
            currentStepRef.current = 0
            setIsProcessing(false)
            debug.error('FFmpeg export error:', err)
            return null
        }
    }, [loaded])

    // Encode frames from PixiJS into video
    const encodeFrames = useCallback(async (
        frames: ImageData[],
        fps: number,
        width: number,
        height: number,
        audioBlob?: Blob
    ): Promise<Blob | null> => {
        if (!loaded || !ffmpegRef.current) {
            setError('FFmpeg not loaded')
            return null
        }

        if (frames.length === 0) {
            setError('No frames to encode')
            return null
        }

        setIsProcessing(true)
        setProgress(0)

        try {
            const ffmpeg = ffmpegRef.current
            debug.log(`Encoding ${frames.length} frames at ${width}x${height} @ ${fps}fps`)

            // Write frames as raw RGBA data
            // FFmpeg can read raw video with -f rawvideo
            const frameSize = width * height * 4 // RGBA
            const totalSize = frames.length * frameSize
            const rawData = new Uint8Array(totalSize)

            for (let i = 0; i < frames.length; i++) {
                const frame = frames[i]
                rawData.set(new Uint8Array(frame.data.buffer), i * frameSize)

                if (i % 10 === 0) {
                    setProgress(Math.round((i / frames.length) * 50))
                }
            }

            await ffmpeg.writeFile('frames.raw', rawData)
            debug.log(`Written ${(totalSize / 1024 / 1024).toFixed(2)}MB of raw frame data`)

            setProgress(50)

            // Write audio if provided
            if (audioBlob) {
                await ffmpeg.writeFile('audio.webm', await fetchFile(audioBlob))
            }

            // Encode raw frames to video
            const encodeArgs = [
                '-f', 'rawvideo',
                '-pix_fmt', 'rgba',
                '-s', `${width}x${height}`,
                '-r', fps.toString(),
                '-i', 'frames.raw',
            ]

            // Add audio input if available
            if (audioBlob) {
                encodeArgs.push('-i', 'audio.webm')
            }

            encodeArgs.push(
                '-c:v', 'libvpx',
                '-pix_fmt', 'yuva420p',
                '-b:v', '8M',
                '-crf', '15',
                '-auto-alt-ref', '0',
                '-deadline', 'good',
                '-cpu-used', '4',
            )

            // Add audio codec if audio is present
            if (audioBlob) {
                encodeArgs.push(
                    '-c:a', 'libopus',
                    '-map', '0:v',
                    '-map', '1:a?',
                    '-shortest'
                )
            }

            encodeArgs.push('-y', 'output.webm')

            debug.log('Encoding with FFmpeg...')
            const result = await ffmpeg.exec(encodeArgs)

            if (result !== 0) {
                throw new Error('FFmpeg encoding failed')
            }

            setProgress(90)

            // Read output
            const data = await ffmpeg.readFile('output.webm')
            const outputBlob = new Blob([data as BlobPart], { type: 'video/webm' })

            // Clean up
            await ffmpeg.deleteFile('frames.raw')
            await ffmpeg.deleteFile('output.webm')
            if (audioBlob) {
                await ffmpeg.deleteFile('audio.webm')
            }

            setProgress(100)
            setIsProcessing(false)
            debug.log(`Encoded video: ${(outputBlob.size / 1024 / 1024).toFixed(2)}MB`)

            return outputBlob
        } catch (err) {
            const errorMessage = err instanceof Error ? err.message : 'Failed to encode frames'
            setError(errorMessage)
            setIsProcessing(false)
            debug.error('FFmpeg encode error:', err)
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
        encodeFrames,
        isProcessing
    }
}

