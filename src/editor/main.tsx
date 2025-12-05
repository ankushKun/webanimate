import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../common.css'
import VideoEditor from './video-editor'

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <VideoEditor />
    </StrictMode>,
)
