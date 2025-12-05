// Debug logging utility
// Set to false to disable debug logs in production builds
const DEBUG = true

const PREFIX = '[WebAnimate]'

export const debug = {
    log: (...args: unknown[]) => {
        if (DEBUG) console.log(PREFIX, ...args)
    },
    warn: (...args: unknown[]) => {
        if (DEBUG) console.warn(PREFIX, ...args)
    },
    error: (...args: unknown[]) => {
        // Always log errors
        console.error(PREFIX, ...args)
    },
    info: (...args: unknown[]) => {
        if (DEBUG) console.info(PREFIX, ...args)
    }
}
