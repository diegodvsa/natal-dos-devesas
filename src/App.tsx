import { Link, Route, Routes } from 'react-router-dom'
import AdminHome from '@/pages/AdminHome'
import AdminEvento from '@/pages/AdminEvento'
import Participante from '@/pages/Participante'
import { Pagina } from '@/components/Pagina'

function Inicio() {
  return (
    <Pagina>
      <div className="space-y-2 py-6 text-center">
        <p className="text-lg font-medium">Bem-vindo(a) à nossa troca de presentes!</p>
        <p className="text-sm text-muted-foreground">Para ver quem você tirou, abra o link pessoal que foi enviado para você.</p>
      </div>
      <Link to="/admin" className="mx-auto text-xs text-muted-foreground underline-offset-4 hover:underline">Organizador</Link>
    </Pagina>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Inicio />} />
      <Route path="/admin" element={<AdminHome />} />
      <Route path="/admin/evento/:id" element={<AdminEvento />} />
      <Route path="/a/:slug" element={<Participante />} />
      <Route path="*" element={<Pagina><p className="py-10 text-center text-sm text-muted-foreground">Página não encontrada. Confira o link que você recebeu.</p></Pagina>} />
    </Routes>
  )
}
