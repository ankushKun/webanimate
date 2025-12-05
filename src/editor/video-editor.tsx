import { useState, useEffect, useRef } from 'react'
import { Play, Pause, Download, Scissors, AlertCircle, Loader2 } from 'lucide-react'
import { cn } from '../lib/utils'
import { useFfmpeg } from '../hooks/use-ffmpeg'
import { saveVideo, getVideo } from '../lib/video-storage'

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
    const videoRef = useRef<HTMLVideoElement>(null)

    // FFmpeg hook
    const { loaded: ffmpegLoaded, loading: ffmpegLoading, load: loadFfmpeg, trimVideo, isProcessing, progress } = useFfmpeg()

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
                    // Try to load from persistence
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

        const handleTimeUpdate = () => setCurrentTime(video.currentTime)
        const handleLoadedMetadata = () => {
            setDuration(video.duration)
            setTrimEnd(video.duration)
        }
        const handlePlay = () => setIsPlaying(true)
        const handlePause = () => setIsPlaying(false)
        const handleEnded = () => setIsPlaying(false)

        video.addEventListener('timeupdate', handleTimeUpdate)
        video.addEventListener('loadedmetadata', handleLoadedMetadata)
        video.addEventListener('play', handlePlay)
        video.addEventListener('pause', handlePause)
        video.addEventListener('ended', handleEnded)

        return () => {
            video.removeEventListener('timeupdate', handleTimeUpdate)
            video.removeEventListener('loadedmetadata', handleLoadedMetadata)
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

    const handleDownload = () => {
        if (!videoUrl) return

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
            <main className="flex-1 flex flex-col p-6">
                {/* Video Player */}
                <div className="flex-1 flex items-center justify-center">
                    <div className="relative w-full max-w-4xl aspect-video rounded-xl overflow-hidden bg-black border border-white/10 shadow-2xl">
                        {videoUrl && (
                            <video
                                ref={videoRef}
                                src={videoUrl}
                                className="w-full h-full object-contain"
                                playsInline
                            />
                        )}

                        {/* Processing overlay */}
                        {isProcessing && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 backdrop-blur-sm">
                                <Loader2 size={48} className="text-primary animate-spin mb-4" />
                                <div className="text-white font-medium mb-2">Processing video...</div>
                                <div className="text-white/60 text-sm">{progress}%</div>
                            </div>
                        )}

                        {/* Play button overlay */}
                        {!isProcessing && (
                            <button
                                onClick={handlePlayPause}
                                className={cn(
                                    'absolute inset-0 flex items-center justify-center',
                                    'bg-black/30 backdrop-blur-[2px] transition-opacity duration-200',
                                    isPlaying ? 'opacity-0 hover:opacity-100' : 'opacity-100'
                                )}
                            >
                                <div className={cn(
                                    'w-20 h-20 rounded-full flex items-center justify-center',
                                    'bg-white/10 backdrop-blur-md border border-white/20',
                                    'transition-transform duration-200',
                                    'hover:scale-110 hover:bg-white/20'
                                )}>
                                    {isPlaying ? (
                                        <Pause size={32} className="text-white" />
                                    ) : (
                                        <Play size={32} className="text-white ml-1" />
                                    )}
                                </div>
                            </button>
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
    )
}

export default VideoEditor
