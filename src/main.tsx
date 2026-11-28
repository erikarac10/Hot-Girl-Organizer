import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

const root = document.getElementById('root')
if (!root) throw new Error('Hot Girl Organizer could not find its root element.')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
