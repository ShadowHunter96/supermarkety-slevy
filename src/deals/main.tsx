import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { DealsApp } from './DealsApp'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DealsApp />
  </StrictMode>,
)
