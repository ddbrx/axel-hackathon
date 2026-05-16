import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './index.css'

// StrictMode intentionally disabled: double-mount in dev causes WebSocket
// reconnect noise that's hard to debug at hackathon pace. Re-enable later.
ReactDOM.createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
