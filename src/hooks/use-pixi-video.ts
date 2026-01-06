import { useRef, useCallback, useEffect, useState } from 'react'
// Import unsafe-eval polyfill FIRST - patches PixiJS for CSP-restricted environments
import 'pixi.js/unsafe-eval'
import { Application, Container, Sprite, Texture, Graphics, Assets } from 'pixi.js'
import { debug } from '../lib/debug'

export interface VideoCompositionConfig {
    backgroundUrl: string | null
    videoUrl: string | null
    padding: number
    cornerRadius: number
}

export interface UsePixiVideoReturn {
    canvasRef: React.RefObject<HTMLDivElement>
    isReady: boolean
    updateConfig: (config: Partial<VideoCompositionConfig>) => void
    play: () => void
    pause: () => void
    seek: (time: number) => void
    getCurrentTime: () => number
    getDuration: () => number
    extractFrame: () => Promise<Uint8Array | null>
    exportFrames: (fps: number, onProgress?: (progress: number) => void) => Promise<Uint8Array[]>
    getVideoDimensions: () => { width: number; height: number } | null
    getOutputDimensions: () => { width: number; height: number } | null
}

export function usePixiVideo(): UsePixiVideoReturn {
    const containerRef = useRef<HTMLDivElement>(null)
    const appRef = useRef<Application | null>(null)
    const videoElementRef = useRef<HTMLVideoElement | null>(null)
    const backgroundSpriteRef = useRef<Sprite | null>(null)
    const videoSpriteRef = useRef<Sprite | null>(null)
    const maskGraphicsRef = useRef<Graphics | null>(null)
    const configRef = useRef<VideoCompositionConfig>({
        backgroundUrl: null,
        videoUrl: null,
        padding: 26,
        cornerRadius: 16
    })
    const [isReady, setIsReady] = useState(false)

    // Initialize PixiJS Application
    useEffect(() => {
        const initApp = async () => {
            if (!containerRef.current || appRef.current) return

            const app = new Application()
            await app.init({
                background: '#1a1a1a',
                resizeTo: containerRef.current,
                antialias: true,
                resolution: window.devicePixelRatio || 1,
                autoDensity: true,
            })

            containerRef.current.appendChild(app.canvas)
            appRef.current = app

            debug.log('PixiJS Application initialized')
            setIsReady(true)
        }

        initApp()

        return () => {
            if (appRef.current) {
                appRef.current.destroy(true, { children: true })
                appRef.current = null
            }
            if (videoElementRef.current) {
                videoElementRef.current.pause()
                videoElementRef.current.src = ''
                videoElementRef.current = null
            }
        }
    }, [])

    // Update the composition based on config
    const updateComposition = useCallback(async () => {
        const app = appRef.current
        if (!app) return

        const config = configRef.current
        const { backgroundUrl, videoUrl, padding, cornerRadius } = config

        // Clear existing stage
        app.stage.removeChildren()

        // Get canvas dimensions
        const canvasWidth = app.screen.width
        const canvasHeight = app.screen.height

        // Add background if available
        if (backgroundUrl) {
            try {
                const bgTexture = await Assets.load(backgroundUrl)
                const bgSprite = new Sprite(bgTexture)

                // Scale background to fill canvas
                bgSprite.width = canvasWidth
                bgSprite.height = canvasHeight

                app.stage.addChild(bgSprite)
                backgroundSpriteRef.current = bgSprite
            } catch (err) {
                debug.error('Failed to load background:', err)
            }
        }

        // Add video if available
        if (videoUrl) {
            try {
                // Create video element
                if (!videoElementRef.current) {
                    const video = document.createElement('video')
                    video.crossOrigin = 'anonymous'
                    video.muted = true
                    video.loop = false
                    video.playsInline = true
                    videoElementRef.current = video
                }

                const video = videoElementRef.current

                // Only reload if URL changed
                if (video.src !== videoUrl) {
                    video.src = videoUrl
                    await new Promise<void>((resolve, reject) => {
                        video.onloadedmetadata = () => resolve()
                        video.onerror = () => reject(new Error('Failed to load video'))
                    })
                }

                // Calculate scaled video size
                const videoWidth = video.videoWidth
                const videoHeight = video.videoHeight
                const videoAspect = videoWidth / videoHeight

                const availableWidth = canvasWidth - padding * 2
                const availableHeight = canvasHeight - padding * 2

                let scaledWidth: number, scaledHeight: number
                if (availableWidth / availableHeight > videoAspect) {
                    scaledHeight = availableHeight
                    scaledWidth = availableHeight * videoAspect
                } else {
                    scaledWidth = availableWidth
                    scaledHeight = availableWidth / videoAspect
                }

                // Create video texture and sprite
                const videoTexture = Texture.from(video)
                const videoSprite = new Sprite(videoTexture)

                // Position and scale video
                videoSprite.width = scaledWidth
                videoSprite.height = scaledHeight
                videoSprite.x = (canvasWidth - scaledWidth) / 2
                videoSprite.y = (canvasHeight - scaledHeight) / 2

                // Create rounded corner mask
                const mask = new Graphics()
                mask.roundRect(
                    videoSprite.x,
                    videoSprite.y,
                    scaledWidth,
                    scaledHeight,
                    cornerRadius
                )
                mask.fill({ color: 0xffffff })

                // Apply mask to video
                videoSprite.mask = mask

                app.stage.addChild(mask)
                app.stage.addChild(videoSprite)

                videoSpriteRef.current = videoSprite
                maskGraphicsRef.current = mask

                // Update texture on each frame
                app.ticker.add(() => {
                    if (videoTexture && !video.paused) {
                        videoTexture.update()
                    }
                })

                debug.log(`Video loaded: ${videoWidth}x${videoHeight} -> ${scaledWidth.toFixed(0)}x${scaledHeight.toFixed(0)}`)
            } catch (err) {
                debug.error('Failed to load video:', err)
            }
        }
    }, [])

    const updateConfig = useCallback((newConfig: Partial<VideoCompositionConfig>) => {
        configRef.current = { ...configRef.current, ...newConfig }
        updateComposition()
    }, [updateComposition])

    const play = useCallback(() => {
        videoElementRef.current?.play()
    }, [])

    const pause = useCallback(() => {
        videoElementRef.current?.pause()
    }, [])

    const seek = useCallback((time: number) => {
        if (videoElementRef.current) {
            videoElementRef.current.currentTime = time
        }
    }, [])

    const getCurrentTime = useCallback(() => {
        return videoElementRef.current?.currentTime || 0
    }, [])

    const getDuration = useCallback(() => {
        return videoElementRef.current?.duration || 0
    }, [])

    const getVideoDimensions = useCallback(() => {
        const video = videoElementRef.current
        if (!video) return null
        return { width: video.videoWidth, height: video.videoHeight }
    }, [])

    const getOutputDimensions = useCallback(() => {
        const app = appRef.current
        if (!app) return null
        return { width: app.screen.width, height: app.screen.height }
    }, [])

    // Extract a single frame as raw pixels
    const extractFrame = useCallback(async (): Promise<Uint8Array | null> => {
        const app = appRef.current
        if (!app) return null

        try {
            // Force render
            app.renderer.render(app.stage)

            // Extract pixels
            const pixels = app.renderer.extract.pixels(app.stage)
            return new Uint8Array(pixels.pixels)
        } catch (err) {
            debug.error('Failed to extract frame:', err)
            return null
        }
    }, [])

    // Export all frames for video encoding
    const exportFrames = useCallback(async (
        fps: number,
        onProgress?: (progress: number) => void
    ): Promise<Uint8Array[]> => {
        const app = appRef.current
        const video = videoElementRef.current

        if (!app || !video) {
            debug.error('App or video not ready for export')
            return []
        }

        const duration = video.duration
        if (!isFinite(duration) || duration <= 0) {
            debug.error('Invalid video duration')
            return []
        }

        const totalFrames = Math.ceil(duration * fps)
        const frames: Uint8Array[] = []

        debug.log(`Exporting ${totalFrames} frames at ${fps}fps...`)

        // Pause video for frame-by-frame extraction
        video.pause()

        for (let i = 0; i < totalFrames; i++) {
            const time = i / fps

            // Seek to exact time
            video.currentTime = time

            // Wait for seek to complete
            await new Promise<void>(resolve => {
                const onSeeked = () => {
                    video.removeEventListener('seeked', onSeeked)
                    resolve()
                }
                video.addEventListener('seeked', onSeeked)

                // Timeout fallback
                setTimeout(resolve, 100)
            })

            // Update video texture
            if (videoSpriteRef.current?.texture) {
                videoSpriteRef.current.texture.update()
            }

            // Render and extract
            app.renderer.render(app.stage)
            const pixels = app.renderer.extract.pixels(app.stage)
            frames.push(new Uint8Array(pixels.pixels))

            // Report progress
            if (onProgress) {
                onProgress((i + 1) / totalFrames)
            }
        }

        debug.log(`Exported ${frames.length} frames`)
        return frames
    }, [])

    return {
        canvasRef: containerRef,
        isReady,
        updateConfig,
        play,
        pause,
        seek,
        getCurrentTime,
        getDuration,
        extractFrame,
        exportFrames,
        getVideoDimensions,
        getOutputDimensions,
    }
}
