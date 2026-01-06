import { useEffect, useRef, forwardRef, useImperativeHandle, useState, useCallback } from 'react'
// Import unsafe-eval polyfill FIRST - patches PixiJS for CSP-restricted environments
import 'pixi.js/unsafe-eval'
import { Application, Container, Sprite, Texture, Graphics } from 'pixi.js'
import { debug } from '../lib/debug'

export interface PixiVideoPreviewProps {
    videoUrl: string | null
    backgroundUrl: string | null
    padding: number
    cornerRadius: number
    isPlaying: boolean
    onTimeUpdate?: (time: number) => void
    onDurationChange?: (duration: number) => void
    onEnded?: () => void
    className?: string
}

export interface PixiVideoPreviewRef {
    play: () => void
    pause: () => void
    seek: (time: number) => void
    getCurrentTime: () => number
    getDuration: () => number
    exportFrames: (fps: number, onProgress?: (progress: number) => void) => Promise<ImageData[]>
    getOutputDimensions: () => { width: number; height: number } | null
}

export const PixiVideoPreview = forwardRef<PixiVideoPreviewRef, PixiVideoPreviewProps>(({
    videoUrl,
    backgroundUrl,
    padding,
    cornerRadius,
    isPlaying,
    onTimeUpdate,
    onDurationChange,
    onEnded,
    className
}, ref) => {
    const containerRef = useRef<HTMLDivElement>(null)
    const appRef = useRef<Application | null>(null)
    const videoRef = useRef<HTMLVideoElement | null>(null)
    const videoSpriteRef = useRef<Sprite | null>(null)
    const maskRef = useRef<Graphics | null>(null)
    const backgroundSpriteRef = useRef<Sprite | null>(null)
    const videoContainerRef = useRef<Container | null>(null)
    const animationFrameRef = useRef<number | null>(null)
    const videoTextureRef = useRef<Texture | null>(null)
    const [appReady, setAppReady] = useState(false)

    // Store current URLs to detect changes
    const lastVideoUrlRef = useRef<string | null>(null)
    const lastBackgroundUrlRef = useRef<string | null>(null)

    // Initialize PixiJS
    useEffect(() => {
        let mounted = true

        const initPixi = async () => {
            if (!containerRef.current || appRef.current) return

            debug.log('Initializing PixiJS...')

            const app = new Application()

            // Get container dimensions
            const rect = containerRef.current.getBoundingClientRect()
            const width = rect.width || 800
            const height = rect.height || 450

            debug.log(`Container size: ${width}x${height}`)

            await app.init({
                background: '#18181b',
                width,
                height,
                antialias: true,
                resolution: 1,
                autoDensity: true,
            })

            if (!mounted) {
                app.destroy()
                return
            }

            containerRef.current.appendChild(app.canvas)
            appRef.current = app

            // Create video container
            const videoContainer = new Container()
            app.stage.addChild(videoContainer)
            videoContainerRef.current = videoContainer

            debug.log('PixiJS initialized successfully')
            setAppReady(true)
        }

        initPixi().catch(err => {
            debug.error('PixiJS init failed:', err)
        })

        return () => {
            mounted = false
            if (animationFrameRef.current) {
                cancelAnimationFrame(animationFrameRef.current)
            }
            if (appRef.current) {
                appRef.current.destroy(true, { children: true })
                appRef.current = null
            }
            if (videoRef.current) {
                videoRef.current.pause()
                videoRef.current.src = ''
                videoRef.current = null
            }
            setAppReady(false)
        }
    }, [])

    // Handle resize
    useEffect(() => {
        if (!appReady) return

        const handleResize = () => {
            if (!containerRef.current || !appRef.current) return

            const rect = containerRef.current.getBoundingClientRect()
            if (rect.width > 0 && rect.height > 0) {
                appRef.current.renderer.resize(rect.width, rect.height)
            }
        }

        const observer = new ResizeObserver(handleResize)
        if (containerRef.current) {
            observer.observe(containerRef.current)
        }

        return () => observer.disconnect()
    }, [appReady])

    // Update video/background sprites only when URLs change
    useEffect(() => {
        if (!appReady) return

        const app = appRef.current
        const container = videoContainerRef.current
        if (!app || !container) return

        // Check if URLs actually changed
        const videoChanged = videoUrl !== lastVideoUrlRef.current
        const backgroundChanged = backgroundUrl !== lastBackgroundUrlRef.current

        if (!videoChanged && !backgroundChanged) return

        const updateAssets = async () => {
            const canvasWidth = app.screen.width
            const canvasHeight = app.screen.height

            // Update background only if changed
            if (backgroundChanged) {
                lastBackgroundUrlRef.current = backgroundUrl

                // Remove old background
                if (backgroundSpriteRef.current) {
                    container.removeChild(backgroundSpriteRef.current)
                    backgroundSpriteRef.current.destroy()
                    backgroundSpriteRef.current = null
                }

                if (backgroundUrl) {
                    try {
                        const bgImg = new Image()
                        bgImg.crossOrigin = 'anonymous'
                        await new Promise<void>((resolve, reject) => {
                            bgImg.onload = () => resolve()
                            bgImg.onerror = () => reject(new Error('Failed to load background'))
                            bgImg.src = backgroundUrl
                        })

                        const bgTexture = Texture.from(bgImg)
                        const bgSprite = new Sprite(bgTexture)
                        bgSprite.width = canvasWidth
                        bgSprite.height = canvasHeight
                        container.addChildAt(bgSprite, 0) // Add at bottom
                        backgroundSpriteRef.current = bgSprite
                        debug.log(`Background loaded: ${bgImg.width}x${bgImg.height}`)
                    } catch (err) {
                        debug.error('Failed to load background:', err)
                    }
                }
            }

            // Update video only if changed
            if (videoChanged) {
                lastVideoUrlRef.current = videoUrl

                // Clean up old video elements
                if (animationFrameRef.current) {
                    cancelAnimationFrame(animationFrameRef.current)
                    animationFrameRef.current = null
                }
                if (videoSpriteRef.current) {
                    container.removeChild(videoSpriteRef.current)
                    videoSpriteRef.current.destroy()
                    videoSpriteRef.current = null
                }
                if (maskRef.current) {
                    container.removeChild(maskRef.current)
                    maskRef.current.destroy()
                    maskRef.current = null
                }
                if (videoRef.current) {
                    videoRef.current.pause()
                    videoRef.current.src = ''
                }
                videoTextureRef.current = null

                if (videoUrl) {
                    try {
                        const video = document.createElement('video')
                        video.crossOrigin = 'anonymous'
                        video.muted = true
                        video.playsInline = true
                        video.preload = 'auto'
                        video.src = videoUrl
                        videoRef.current = video

                        await new Promise<void>((resolve, reject) => {
                            const timeout = setTimeout(() => reject(new Error('Video load timeout')), 10000)
                            video.onloadedmetadata = () => {
                                clearTimeout(timeout)
                                onDurationChange?.(video.duration)
                                resolve()
                            }
                            video.onerror = () => {
                                clearTimeout(timeout)
                                reject(new Error('Video load failed'))
                            }
                        })

                        video.ontimeupdate = () => onTimeUpdate?.(video.currentTime)
                        video.onended = () => onEnded?.()

                        // Create texture and sprite
                        const videoTexture = Texture.from(video)
                        videoTextureRef.current = videoTexture
                        const videoSprite = new Sprite(videoTexture)
                        videoSpriteRef.current = videoSprite

                        // Create mask
                        const mask = new Graphics()
                        maskRef.current = mask
                        videoSprite.mask = mask

                        container.addChild(mask)
                        container.addChild(videoSprite)

                        // Start texture update loop
                        const updateTexture = () => {
                            if (videoTexture && video.readyState >= 2 && !video.paused) {
                                videoTexture.update()
                            }
                            animationFrameRef.current = requestAnimationFrame(updateTexture)
                        }
                        animationFrameRef.current = requestAnimationFrame(updateTexture)

                        debug.log(`Video loaded: ${video.videoWidth}x${video.videoHeight}`)
                    } catch (err) {
                        debug.error('Failed to load video:', err)
                    }
                }
            }
        }

        updateAssets()
    }, [appReady, videoUrl, backgroundUrl, onTimeUpdate, onDurationChange, onEnded])

    // Update layout (position, size, mask) when padding/cornerRadius change - NO asset reloading
    useEffect(() => {
        if (!appReady) return

        const app = appRef.current
        const video = videoRef.current
        const videoSprite = videoSpriteRef.current
        const mask = maskRef.current
        const bgSprite = backgroundSpriteRef.current

        if (!app) return

        const canvasWidth = app.screen.width
        const canvasHeight = app.screen.height

        // Update background size
        if (bgSprite) {
            bgSprite.width = canvasWidth
            bgSprite.height = canvasHeight
        }

        // Update video position and mask
        if (video && videoSprite && mask) {
            const videoWidth = video.videoWidth
            const videoHeight = video.videoHeight
            if (videoWidth === 0 || videoHeight === 0) return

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

            // Update sprite
            videoSprite.width = scaledWidth
            videoSprite.height = scaledHeight
            videoSprite.x = (canvasWidth - scaledWidth) / 2
            videoSprite.y = (canvasHeight - scaledHeight) / 2

            // Update mask
            mask.clear()
            mask.roundRect(videoSprite.x, videoSprite.y, scaledWidth, scaledHeight, cornerRadius)
            mask.fill({ color: 0xffffff })
        }
    }, [appReady, padding, cornerRadius])

    // Handle play/pause
    useEffect(() => {
        const video = videoRef.current
        if (!video) return

        if (isPlaying) {
            video.play().catch(() => { })
        } else {
            video.pause()
        }
    }, [isPlaying])

    // Expose methods via ref
    useImperativeHandle(ref, () => ({
        play: () => {
            const video = videoRef.current
            if (video) {
                video.play().catch(() => { })
            }
        },
        pause: () => {
            const video = videoRef.current
            if (video) {
                video.pause()
            }
        },
        seek: (time: number) => {
            if (videoRef.current) {
                videoRef.current.currentTime = time
            }
        },
        getCurrentTime: () => {
            return videoRef.current?.currentTime || 0
        },
        getDuration: () => {
            return videoRef.current?.duration || 0
        },
        getOutputDimensions: () => {
            // Return 1080p dimensions for export
            return { width: 1920, height: 1080 }
        },
        exportFrames: async (fps: number, onProgress?: (progress: number) => void): Promise<ImageData[]> => {
            const video = videoRef.current

            if (!video) {
                debug.error('Video not ready for export')
                return []
            }

            const duration = video.duration
            if (!isFinite(duration) || duration <= 0) {
                debug.error('Invalid duration for export')
                return []
            }

            // Export at 1080p resolution
            const exportWidth = 1920
            const exportHeight = 1080

            debug.log(`Creating 1080p export renderer (${exportWidth}x${exportHeight})...`)

            // Create a separate offscreen PixiJS app for high-res export
            const exportApp = new Application()
            await exportApp.init({
                width: exportWidth,
                height: exportHeight,
                antialias: true,
                resolution: 1,
                autoDensity: false,
                background: '#18181b',
            })

            try {
                // Create export container
                const exportContainer = new Container()
                exportApp.stage.addChild(exportContainer)

                // Load and add background for export
                if (backgroundUrl) {
                    const bgImg = new Image()
                    bgImg.crossOrigin = 'anonymous'
                    await new Promise<void>((resolve, reject) => {
                        bgImg.onload = () => resolve()
                        bgImg.onerror = () => reject(new Error('Failed to load background for export'))
                        bgImg.src = backgroundUrl
                    })
                    const bgTexture = Texture.from(bgImg)
                    const bgSprite = new Sprite(bgTexture)
                    bgSprite.width = exportWidth
                    bgSprite.height = exportHeight
                    exportContainer.addChild(bgSprite)
                }

                // Calculate video size for export resolution
                const videoWidth = video.videoWidth
                const videoHeight = video.videoHeight
                const videoAspect = videoWidth / videoHeight

                // Scale padding proportionally to export resolution
                const scaleFactor = exportWidth / 896 // Based on typical preview width
                const exportPadding = padding * scaleFactor
                const exportCornerRadius = cornerRadius * scaleFactor

                const availableWidth = exportWidth - exportPadding * 2
                const availableHeight = exportHeight - exportPadding * 2

                let scaledWidth: number, scaledHeight: number
                if (availableWidth / availableHeight > videoAspect) {
                    scaledHeight = availableHeight
                    scaledWidth = availableHeight * videoAspect
                } else {
                    scaledWidth = availableWidth
                    scaledHeight = availableWidth / videoAspect
                }

                // Create video texture for export
                const exportVideoTexture = Texture.from(video)
                const exportVideoSprite = new Sprite(exportVideoTexture)
                exportVideoSprite.width = scaledWidth
                exportVideoSprite.height = scaledHeight
                exportVideoSprite.x = (exportWidth - scaledWidth) / 2
                exportVideoSprite.y = (exportHeight - scaledHeight) / 2

                // Create rounded corner mask
                const exportMask = new Graphics()
                exportMask.roundRect(
                    exportVideoSprite.x,
                    exportVideoSprite.y,
                    scaledWidth,
                    scaledHeight,
                    exportCornerRadius
                )
                exportMask.fill({ color: 0xffffff })

                exportVideoSprite.mask = exportMask

                exportContainer.addChild(exportMask)
                exportContainer.addChild(exportVideoSprite)

                debug.log(`Export video: ${scaledWidth.toFixed(0)}x${scaledHeight.toFixed(0)}, padding: ${exportPadding.toFixed(0)}, radius: ${exportCornerRadius.toFixed(0)}`)

                const totalFrames = Math.ceil(duration * fps)
                const frames: ImageData[] = []

                debug.log(`Exporting ${totalFrames} frames at ${fps}fps (${exportWidth}x${exportHeight})...`)

                // Pause video for frame extraction
                video.pause()

                for (let i = 0; i < totalFrames; i++) {
                    const time = i / fps

                    // Seek to target time
                    video.currentTime = time

                    // Wait for seek
                    await new Promise<void>(resolve => {
                        const onSeeked = () => {
                            video.removeEventListener('seeked', onSeeked)
                            resolve()
                        }
                        video.addEventListener('seeked', onSeeked)
                        setTimeout(resolve, 100) // Fallback timeout
                    })

                    // Update video texture
                    exportVideoTexture.update()

                    // Render frame
                    exportApp.renderer.render(exportApp.stage)

                    // Extract pixels
                    const extract = exportApp.renderer.extract
                    const pixels = extract.pixels(exportApp.stage)

                    // Get actual dimensions from the pixel data
                    const actualWidth = pixels.width
                    const actualHeight = pixels.height

                    // Create ImageData from pixels
                    const pixelData = new Uint8ClampedArray(pixels.pixels.length)
                    pixelData.set(pixels.pixels)
                    const imageData = new ImageData(pixelData, actualWidth, actualHeight)
                    frames.push(imageData)

                    // Progress callback
                    onProgress?.((i + 1) / totalFrames)
                }

                debug.log(`Export complete: ${frames.length} frames at ${exportWidth}x${exportHeight}`)
                return frames

            } finally {
                // Clean up export app
                exportApp.destroy(true, { children: true })
            }
        }
    }), [backgroundUrl, padding, cornerRadius])

    return (
        <div
            ref={containerRef}
            className={className}
            style={{ width: '100%', height: '100%' }}
        />
    )
})

PixiVideoPreview.displayName = 'PixiVideoPreview'
