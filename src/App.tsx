import { Route, Routes } from 'react-router-dom'
import Landing from './routes/Landing'
import PhoneAxel from './routes/PhoneAxel'
import LaptopAxel from './routes/LaptopAxel'

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/phone" element={<PhoneAxel />} />
      <Route path="/laptop" element={<LaptopAxel />} />
    </Routes>
  )
}
