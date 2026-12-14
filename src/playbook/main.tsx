import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// Same stylesheet as the practice plan: Inter, Whitman colors, cards and buttons.
import '../index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
