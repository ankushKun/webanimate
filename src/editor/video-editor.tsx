import { useState, useEffect, useRef } from 'react'
import { Play, Pause, Download, Scissors, AlertCircle, Loader2, Image as ImageIcon, Trash2 } from 'lucide-react'
import { cn } from '../lib/utils'
import { useFfmpeg } from '../hooks/use-ffmpeg'
import { saveVideo, getVideo } from '../lib/video-storage'
import { PixiVideoPreview, PixiVideoPreviewRef } from '../components/pixi-video-preview'

function VideoEditor() {
    const [videoUrl, setVideoUrl] = useState<string | null>(null)
    const [videoBlob, setVideoBlob] = useState<Blob | null>(null)
    const [videoMimeType, setVideoMimeType] = useState<string>('video/webm')
    const [isPlaying, setIsPlaying] = useState(false)
    const [currentTime, setCurrentTime] = useState(0)
    const [duration, setDuration] = useState(0)
    const [error, setError] = useState<string | null>(null)
    const [trimStart, setTrimStart] = useState(0)
    const [trimEnd, setTrimEnd] = useState(0)
    const [backgroundImage, setBackgroundImage] = useState<string | null>(null)
    const [backgroundBlob, setBackgroundBlob] = useState<Blob | null>(null)
    const [padding, setPadding] = useState(26)
    const [cornerRadius, setCornerRadius] = useState(16)
    const [usePixiExport, setUsePixiExport] = useState(true) // Use PixiJS for 1:1 export
    const videoRef = useRef<HTMLVideoElement>(null)
    const pixiPreviewRef = useRef<PixiVideoPreviewRef>(null)
    const fileInputRef = useRef<HTMLInputElement>(null)

    // FFmpeg hook
    const { loaded: ffmpegLoaded, loading: ffmpegLoading, load: loadFfmpeg, trimVideo, exportWithBackground, encodeFrames, isProcessing, progress } = useFfmpeg()

    // Get video URL from chrome.storage.session on mount or load from IndexedDB
    useEffect(() => {
        const loadVideo = async () => {
            try {
                // Check for new video handoff from sidepanel
                const result = await chrome.storage.session.get(['editorVideoUrl', 'editorVideoMimeType'])

                if (result.editorVideoUrl) {
                    const mimeType = result.editorVideoMimeType || 'video/webm'
                    setVideoMimeType(mimeType)

                    // Fetch the blob
                    const response = await fetch(result.editorVideoUrl)
                    const blob = await response.blob()

                    // Persist the blob immediately
                    await saveVideo(blob, mimeType)

                    setVideoUrl(result.editorVideoUrl)
                    setVideoBlob(blob)

                    // Load FFmpeg
                    loadFfmpeg()

                    // Clear the stored video URL
                    await chrome.storage.session.remove(['editorVideoUrl', 'editorVideoMimeType'])
                } else {
                    // No new video from sidepanel, try to load from IndexedDB persistence
                    const stored = await getVideo()
                    if (stored) {
                        const newUrl = URL.createObjectURL(stored.blob)
                        setVideoUrl(newUrl)
                        setVideoMimeType(stored.mimeType)
                        setVideoBlob(stored.blob)

                        // Load FFmpeg
                        loadFfmpeg()
                    } else {
                        setError('No video provided')
                    }
                }

                // Load persisted padding setting
                const storedBg = await chrome.storage.local.get(['editorPadding'])
                if (storedBg.editorPadding !== undefined) {
                    setPadding(storedBg.editorPadding)
                }
            } catch (e) {
                console.error(e)
                setError('Failed to load video')
            }
        }

        loadVideo()
    }, [loadFfmpeg])

    // Handle video events
    useEffect(() => {
        const video = videoRef.current
        if (!video) return

        let detectingDuration = false

        const handleTimeUpdate = () => setCurrentTime(video.currentTime)

        const handleLoadedMetadata = () => {
            // WebM videos often report Infinity duration initially
            // Force the browser to calculate the real duration by seeking
            if (!isFinite(video.duration)) {
                detectingDuration = true
                // Seek to a very large time to force duration calculation
                video.currentTime = Number.MAX_SAFE_INTEGER
            } else {
                setDuration(video.duration)
                setTrimEnd(video.duration)
            }
        }

        const handleDurationChange = () => {
            // This fires when the actual duration becomes available
            if (isFinite(video.duration) && video.duration > 0) {
                setDuration(video.duration)
                setTrimEnd(video.duration)
            }
        }

        const handleSeeked = () => {
            // Only reset to 0 if we were doing the duration detection seek
            if (detectingDuration && isFinite(video.duration) && video.duration > 0) {
                detectingDuration = false
                setDuration(video.duration)
                setTrimEnd(video.duration)
                // Reset to the beginning
                video.currentTime = 0
            }
        }

        const handlePlay = () => setIsPlaying(true)
        const handlePause = () => setIsPlaying(false)
        const handleEnded = () => setIsPlaying(false)

        video.addEventListener('timeupdate', handleTimeUpdate)
        video.addEventListener('loadedmetadata', handleLoadedMetadata)
        video.addEventListener('durationchange', handleDurationChange)
        video.addEventListener('seeked', handleSeeked)
        video.addEventListener('play', handlePlay)
        video.addEventListener('pause', handlePause)
        video.addEventListener('ended', handleEnded)

        return () => {
            video.removeEventListener('timeupdate', handleTimeUpdate)
            video.removeEventListener('loadedmetadata', handleLoadedMetadata)
            video.removeEventListener('durationchange', handleDurationChange)
            video.removeEventListener('seeked', handleSeeked)
            video.removeEventListener('play', handlePlay)
            video.removeEventListener('pause', handlePause)
            video.removeEventListener('ended', handleEnded)
        }
    }, [videoUrl])

    const handlePlayPause = () => {
        const video = videoRef.current
        if (!video) return

        if (isPlaying) {
            video.pause()
        } else {
            video.play()
        }
    }

    const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
        const video = videoRef.current
        if (!video) return

        const time = parseFloat(e.target.value)
        video.currentTime = time
        setCurrentTime(time)
    }

    const handleDownload = async () => {
        if (!videoUrl || !videoBlob) return

        // If we have a background image, export with background
        if (backgroundBlob && ffmpegLoaded && duration > 0) {

            // Use PixiJS frame-by-frame export for exact 1:1 matching
            if (usePixiExport && pixiPreviewRef.current) {
                const fps = 60 // Use 60fps for smooth video playback
                const dimensions = pixiPreviewRef.current.getOutputDimensions()

                if (dimensions) {
                    // Extract frames from PixiJS
                    const frames = await pixiPreviewRef.current.exportFrames(fps)

                    if (frames.length > 0) {
                        // Encode frames with FFmpeg
                        const exportedBlob = await encodeFrames(
                            frames,
                            fps,
                            dimensions.width,
                            dimensions.height,
                            videoBlob // Pass original video for audio
                        )

                        if (exportedBlob) {
                            const exportedUrl = URL.createObjectURL(exportedBlob)
                            const a = document.createElement('a')
                            a.href = exportedUrl
                            a.download = `webanimate-${Date.now()}.webm`
                            a.click()
                            URL.revokeObjectURL(exportedUrl)
                        }
                        return
                    }
                }
            }

            // Fallback to FFmpeg-based export (may have slight visual differences)
            const previewVideoWidth = videoRef.current?.clientWidth || 800

            const exportedBlob = await exportWithBackground(
                videoBlob,
                backgroundBlob,
                padding,
                cornerRadius,
                previewVideoWidth,
                videoMimeType,
                duration
            )

            if (exportedBlob) {
                const exportedUrl = URL.createObjectURL(exportedBlob)
                const a = document.createElement('a')
                a.href = exportedUrl
                a.download = `webanimate-${Date.now()}.webm`
                a.click()
                URL.revokeObjectURL(exportedUrl)
            }
            return
        }

        // No background, download original video
        const a = document.createElement('a')
        a.href = videoUrl
        a.download = `webanimate-${Date.now()}.webm`
        a.click()
    }

    const handleSetTrimStart = () => {
        setTrimStart(currentTime)
    }

    const handleSetTrimEnd = () => {
        setTrimEnd(currentTime)
    }

    const handleApplyTrim = async () => {
        if (!videoBlob || !ffmpegLoaded || trimStart >= trimEnd) return

        const trimmedBlob = await trimVideo(videoBlob, trimStart, trimEnd, videoMimeType)

        if (trimmedBlob) {
            // Revoke old URL and create new one
            if (videoUrl) {
                URL.revokeObjectURL(videoUrl)
            }

            // Save to persistence
            await saveVideo(trimmedBlob, videoMimeType)

            const newUrl = URL.createObjectURL(trimmedBlob)
            setVideoUrl(newUrl)
            setVideoBlob(trimmedBlob)

            // Reset trim markers
            setTrimStart(0)
            setCurrentTime(0)

            // Wait for video to load new duration
            if (videoRef.current) {
                videoRef.current.load()
            }
        }
    }

    const formatTime = (seconds: number) => {
        // Handle edge cases
        if (!isFinite(seconds) || isNaN(seconds) || seconds < 0) {
            return '00:00.00'
        }
        const mins = Math.floor(seconds / 60)
        const secs = Math.floor(seconds % 60)
        const ms = Math.floor((seconds % 1) * 100)
        return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(ms).padStart(2, '0')}`
    }

    if (error) {
        return (
            <div className="min-h-screen bg-zinc-950 flex items-center justify-center p-8">
                <div className="max-w-md w-full bg-zinc-900 rounded-2xl border border-white/10 p-8 text-center">
                    <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/20 flex items-center justify-center mx-auto mb-4">
                        <AlertCircle size={28} className="text-red-400" />
                    </div>
                    <h1 className="text-xl font-semibold text-white mb-2">Unable to Load Video</h1>
                    <p className="text-sm text-white/50 mb-6">{error}</p>
                    <button
                        onClick={() => window.close()}
                        className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white/80 text-sm transition-colors"
                    >
                        Close Tab
                    </button>
                </div>
            </div>
        )
    }

    return (
        <div className="min-h-screen bg-zinc-950 flex flex-col">
            {/* Header */}
            <header className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-zinc-900/50">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary/30 to-primary/10 border border-primary/20 flex items-center justify-center">
                        <Scissors size={16} className="text-primary" />
                    </div>
                    <div>
                        <h1 className="text-sm font-semibold text-white">WebAnimate Editor</h1>
                        <p className="text-xs text-white/40">
                            {ffmpegLoading ? 'Loading FFmpeg...' : ffmpegLoaded ? 'FFmpeg ready' : 'Powered by FFmpeg.wasm'}
                        </p>
                    </div>
                </div>
                <button
                    onClick={handleDownload}
                    disabled={!videoUrl || isProcessing}
                    className={cn(
                        'flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
                        'bg-primary/90 text-primary-foreground hover:bg-primary',
                        'hover:shadow-[0_0_20px_rgba(147,255,100,0.2)]',
                        (!videoUrl || isProcessing) && 'opacity-50 cursor-not-allowed'
                    )}
                >
                    <Download size={16} />
                    Download
                </button>
            </header>

            {/* Main Content */}
            <div className="flex-1 flex overflow-hidden">
                {/* Sidebar Controls */}
                <aside className="w-80 bg-zinc-900 border-r border-white/10 p-6 flex flex-col gap-6 overflow-y-auto">
                    <div>
                        <h2 className="text-xs font-semibold text-white/40 uppercase tracking-wider mb-4">Background</h2>

                        {!backgroundImage ? (
                            <button
                                onClick={() => fileInputRef.current?.click()}
                                className="w-full aspect-video rounded-xl border-2 border-dashed border-white/10 bg-white/5 hover:bg-white/10 hover:border-white/20 transition-all flex flex-col items-center justify-center gap-2 group"
                            >
                                <div className="w-10 h-10 rounded-full bg-white/5 flex items-center justify-center group-hover:scale-110 transition-transform">
                                    <ImageIcon size={20} className="text-white/40 group-hover:text-white/60" />
                                </div>
                                <span className="text-sm text-white/40 group-hover:text-white/60">Upload Image</span>
                            </button>
                        ) : (
                            <div className="space-y-4">
                                <div className="relative aspect-video rounded-xl overflow-hidden border border-white/10 group">
                                    <img src={backgroundImage} alt="Background" className="w-full h-full object-cover" />
                                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                                        <button
                                            onClick={() => fileInputRef.current?.click()}
                                            className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
                                        >
                                            <ImageIcon size={16} />
                                        </button>
                                        <button
                                            onClick={() => {
                                                setBackgroundImage(null)
                                                setBackgroundBlob(null)
                                            }}
                                            className="p-2 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 transition-colors"
                                        >
                                            <Trash2 size={16} />
                                        </button>
                                    </div>
                                </div>

                                <div>
                                    <div className="flex items-center justify-between mb-2">
                                        <label className="text-xs text-white/60">Padding</label>
                                        <span className="text-xs font-mono text-white/40">{padding}px</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={0}
                                        max={200}
                                        value={padding}
                                        onChange={(e) => setPadding(parseInt(e.target.value))}
                                        className="w-full h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer
                                            [&::-webkit-slider-thumb]:appearance-none
                                            [&::-webkit-slider-thumb]:w-3
                                            [&::-webkit-slider-thumb]:h-3
                                            [&::-webkit-slider-thumb]:rounded-full
                                            [&::-webkit-slider-thumb]:bg-white/80
                                            [&::-webkit-slider-thumb]:hover:bg-white"
                                    />
                                </div>

                                <div>
                                    <div className="flex items-center justify-between mb-2">
                                        <label className="text-xs text-white/60">Corner Radius</label>
                                        <span className="text-xs font-mono text-white/40">{cornerRadius}px</span>
                                    </div>
                                    <input
                                        type="range"
                                        min={0}
                                        max={64}
                                        value={cornerRadius}
                                        onChange={(e) => setCornerRadius(parseInt(e.target.value))}
                                        className="w-full h-1.5 bg-white/10 rounded-full appearance-none cursor-pointer
                                            [&::-webkit-slider-thumb]:appearance-none
                                            [&::-webkit-slider-thumb]:w-3
                                            [&::-webkit-slider-thumb]:h-3
                                            [&::-webkit-slider-thumb]:rounded-full
                                            [&::-webkit-slider-thumb]:bg-white/80
                                            [&::-webkit-slider-thumb]:hover:bg-white"
                                    />
                                </div>
                            </div>
                        )}
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                                const file = e.target.files?.[0]
                                if (file) {
                                    const url = URL.createObjectURL(file)
                                    setBackgroundImage(url)
                                    setBackgroundBlob(file)
                                }
                            }}
                        />
                    </div>
                </aside>

                <main className="flex-1 flex flex-col p-6 bg-zinc-950/50">
                    {/* Video Player */}
                    <div className="flex-1 flex items-center justify-center">
                        <div
                            className="relative rounded-xl overflow-hidden shadow-2xl transition-all duration-300"
                            style={{
                                width: '100%',
                                maxWidth: '56rem', // max-w-4xl equiv
                                aspectRatio: '16/9',
                            }}
                        >
                            {/* PixiJS Preview - used when background is enabled for 1:1 export matching */}
                            {backgroundImage && videoUrl && usePixiExport ? (
                                <PixiVideoPreview
                                    ref={pixiPreviewRef}
                                    videoUrl={videoUrl}
                                    backgroundUrl={backgroundImage}
                                    padding={padding}
                                    cornerRadius={cornerRadius}
                                    isPlaying={isPlaying}
                                    onTimeUpdate={(time) => setCurrentTime(time)}
                                    onDurationChange={(dur) => setDuration(dur)}
                                    onEnded={() => setIsPlaying(false)}
                                    className="absolute inset-0"
                                />
                            ) : (
                                <>
                                    {/* Background Layer (fallback mode) */}
                                    {backgroundImage && (
                                        <img
                                            src={backgroundImage}
                                            className="absolute inset-0 w-full h-full object-cover"
                                            alt=""
                                        />
                                    )}

                                    {/* Video Layer (fallback mode) */}
                                    {videoUrl && (
                                        <div
                                            className="absolute inset-0 flex items-center justify-center"
                                            style={{
                                                padding: backgroundImage ? `${padding}px` : 0
                                            }}
                                        >
                                            <video
                                                ref={videoRef}
                                                src={videoUrl}
                                                className="max-w-full max-h-full object-contain shadow-2xl"
                                                style={{ borderRadius: backgroundImage ? `${cornerRadius}px` : undefined }}
                                                playsInline
                                            />
                                        </div>
                                    )}
                                </>
                            )}

                            {/* Processing overlay */}
                            {isProcessing && (
                                <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 backdrop-blur-sm">
                                    <Loader2 size={48} className="text-primary animate-spin mb-4" />
                                    <div className="text-white font-medium mb-2">Processing video...</div>
                                    <div className="text-white/60 text-sm">{progress}%</div>
                                </div>
                            )}

                        </div>
                    </div>

                    {/* Timeline Controls */}
                    <div className="mt-6 max-w-4xl mx-auto w-full">
                        <div className="bg-zinc-900/80 rounded-xl border border-white/10 p-4">
                            {/* Progress Bar with Trim Markers */}
                            <div className="mb-4">
                                <div className="relative">
                                    <input
                                        type="range"
                                        min={0}
                                        max={duration || 100}
                                        step={0.01}
                                        value={currentTime}
                                        onChange={handleSeek}
                                        className="w-full h-2 bg-white/10 rounded-full appearance-none cursor-pointer
                                        [&::-webkit-slider-thumb]:appearance-none
                                        [&::-webkit-slider-thumb]:w-4
                                        [&::-webkit-slider-thumb]:h-4
                                        [&::-webkit-slider-thumb]:rounded-full
                                        [&::-webkit-slider-thumb]:bg-primary
                                        [&::-webkit-slider-thumb]:shadow-[0_0_10px_rgba(147,255,100,0.4)]
                                        [&::-webkit-slider-thumb]:cursor-pointer
                                        [&::-webkit-slider-thumb]:transition-transform
                                        [&::-webkit-slider-thumb]:hover:scale-125"
                                    />
                                    {/* Trim markers */}
                                    {duration > 0 && ffmpegLoaded && (
                                        <>
                                            {/* Start marker */}
                                            {trimStart > 0 && (
                                                <div
                                                    className="absolute top-0 h-8 w-0.5 bg-blue-400 pointer-events-none"
                                                    style={{ left: `${(trimStart / duration) * 100}%`, transform: 'translateY(-50%)' }}
                                                >
                                                    <div className="absolute -left-6 -top-5 text-[10px] text-blue-400 font-mono whitespace-nowrap">
                                                        {formatTime(trimStart)}
                                                    </div>
                                                </div>
                                            )}
                                            {/* End marker */}
                                            {trimEnd < duration && (
                                                <div
                                                    className="absolute top-0 h-8 w-0.5 bg-orange-400 pointer-events-none"
                                                    style={{ left: `${(trimEnd / duration) * 100}%`, transform: 'translateY(-50%)' }}
                                                >
                                                    <div className="absolute -left-6 -top-5 text-[10px] text-orange-400 font-mono whitespace-nowrap">
                                                        {formatTime(trimEnd)}
                                                    </div>
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>
                            </div>

                            {/* Controls Row */}
                            <div className="flex items-center justify-between">
                                {/* Play/Pause */}
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={handlePlayPause}
                                        className={cn(
                                            'w-10 h-10 rounded-full flex items-center justify-center transition-all',
                                            'bg-white/10 hover:bg-white/15 border border-white/10'
                                        )}
                                    >
                                        {isPlaying ? (
                                            <Pause size={18} className="text-white" />
                                        ) : (
                                            <Play size={18} className="text-white ml-0.5" />
                                        )}
                                    </button>
                                </div>

                                {/* Time Display */}
                                <div className="flex items-center gap-2 text-sm font-mono">
                                    <span className="text-white/70">{formatTime(currentTime)}</span>
                                    <span className="text-white/30">/</span>
                                    <span className="text-white/40">{formatTime(duration)}</span>
                                </div>

                                {/* Trim Controls */}
                                <div className="flex items-center gap-2">
                                    {!ffmpegLoaded ? (
                                        <div className="flex items-center gap-2 text-xs text-white/40 px-3 py-1.5 rounded-lg bg-white/5 border border-white/5">
                                            {ffmpegLoading ? (
                                                <>
                                                    <Loader2 size={12} className="animate-spin" />
                                                    <span>Loading FFmpeg...</span>
                                                </>
                                            ) : (
                                                <span>Initializing...</span>
                                            )}
                                        </div>
                                    ) : (
                                        <>
                                            <button
                                                onClick={handleSetTrimStart}
                                                disabled={isProcessing}
                                                className={cn(
                                                    'text-xs px-3 py-1.5 rounded-lg transition-all border',
                                                    'bg-white/5 hover:bg-white/10 text-white/70 hover:text-white/90',
                                                    'border-white/10 hover:border-white/20',
                                                    isProcessing && 'opacity-50 cursor-not-allowed'
                                                )}
                                            >
                                                Set Start
                                            </button>
                                            <button
                                                onClick={handleSetTrimEnd}
                                                disabled={isProcessing}
                                                className={cn(
                                                    'text-xs px-3 py-1.5 rounded-lg transition-all border',
                                                    'bg-white/5 hover:bg-white/10 text-white/70 hover:text-white/90',
                                                    'border-white/10 hover:border-white/20',
                                                    isProcessing && 'opacity-50 cursor-not-allowed'
                                                )}
                                            >
                                                Set End
                                            </button>
                                            <button
                                                onClick={handleApplyTrim}
                                                disabled={isProcessing || trimStart >= trimEnd || trimStart === 0 && trimEnd === duration}
                                                className={cn(
                                                    'flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg transition-all border font-medium',
                                                    'bg-primary/20 hover:bg-primary/30 text-primary hover:text-primary',
                                                    'border-primary/30 hover:border-primary/50',
                                                    (isProcessing || trimStart >= trimEnd || trimStart === 0 && trimEnd === duration) && 'opacity-50 cursor-not-allowed'
                                                )}
                                            >
                                                {isProcessing ? (
                                                    <>
                                                        <Loader2 size={12} className="animate-spin" />
                                                        <span>{progress}%</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Scissors size={12} />
                                                        <span>Apply Trim</span>
                                                    </>
                                                )}
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                </main>
            </div>
        </div>
    )
}

export default VideoEditor
