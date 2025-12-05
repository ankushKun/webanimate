// Animation and timing constants
export const ANIMATION_TRIGGER_THRESHOLD_S = 0.15 // Time window (seconds) to detect animation start

// Recording settings
export const VIDEO_BITRATE = 100_000_000 // 100 Mbps for near-lossless quality
export const RECORDING_CHUNK_INTERVAL_MS = 50 // Collect data every 50ms
export const RECORDING_STARTUP_DELAY_MS = 200 // Wait for recording to stabilize
export const RECORDING_END_BUFFER_MS = 100 // Buffer after timeline ends
export const RESET_DELAY_BUFFER_MS = 200 // Extra buffer for element reset after out animations

// Video capture settings
export const MIN_FRAME_RATE = 60
export const MAX_FRAME_RATE = 120

// Timeline settings
export const DEFAULT_ANIMATION_DURATION = 0.5 // seconds
export const DEFAULT_ACTION_DURATION = 1 // seconds
export const ACTION_GAP = 0.01 // Gap between consecutive actions

// UI timing
export const HIGHLIGHT_RESET_DELAY_MS = 100

// Auto-scroll settings
export const TIMELINE_SCALE = 1
export const TIMELINE_SCALE_WIDTH = 160
export const TIMELINE_START_LEFT = 20
export const AUTO_SCROLL_MAX_OFFSET = 500
export const AUTO_SCROLL_VIEWPORT_RATIO = 0.6
