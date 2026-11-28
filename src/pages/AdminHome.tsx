import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { ChevronRight, LogOut, Plus } from 'lucide-react'
import { admin, rpc, mensagemDeErro, sessaoAdmin, guardarSessaoAdmin, ErroApp } from '@/lib/api'
import { Pagina, Carregando } from '@/components/Pagina'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

type Resumo = { id: string; nome: string; sorteado_em: string | null; total: number; com_senha: number }

function Login({ onEntrou }: { onEntrou: () => void }) {
  const [usuario, setUsuario] = useState('')
  const [senha, setSenha] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function entrar(e: FormEvent) {
    e.preventDefault()
    setEnviando(true)
    try {
      const r = await rpc<{ ok: boolean; sessao?: string; erro?: string }>('natal_admin_entrar', { p_usuario: usuario, p_senha: senha })
      if (r.ok && r.sessao) { guardarSessaoAdmin(r.sessao); onEntrou(); return }
      toast.error(r.erro === 'bloqueado' ? 'Muitas tentativas. Aguarde 15 minutos.' : 'Usuário ou senha incorretos.')
    } catch (err) { toast.error(mensagemDeErro(err)) }
    setEnviando(false)
  }

  return (
    <Pagina>
      <Card>
        <CardHeader>
          <CardTitle>Área do organizador</CardTitle>
          <CardDescription>Entre para criar o grupo e fazer o sorteio.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={entrar} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="usuario">Usuário</Label>
              <Input id="usuario" autoComplete="username" autoCapitalize="none" required value={usuario} onChange={e => setUsuario(e.target.value)} className="h-11 text-base" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="senha">Senha</Label>
              <Input id="senha" type="password" autoComplete="current-password" required value={senha} onChange={e => setSenha(e.target.value)} className="h-11 text-base" />
            </div>
            <Button type="submit" disabled={enviando} className="h-11 w-full text-base">{enviando ? 'Entrando…' : 'Entrar'}</Button>
          </form>
        </CardContent>
      </Card>
    </Pagina>
  )
}

function Painel({ onSair }: { onSair: () => void }) {
  const navigate = useNavigate()
  const [eventos, setEventos] = useState<Resumo[] | null>(null)
  const [aberto, setAberto] = useState(false)
  const [nome, setNome] = useState('')
  const [descricao, setDescricao] = useState('')
  const [criando, setCriando] = useState(false)

  const carregar = useCallback(async () => {
    try { setEventos(await admin<Resumo[]>('natal_admin_listar')) }
    catch (e) {
      if (e instanceof ErroApp && e.codigo === 'sessao_invalida') { onSair(); return }
      toast.error(mensagemDeErro(e)); setEventos([])
    }
  }, [onSair])
  useEffect(() => { void carregar() }, [carregar])

  async function criar(e: FormEvent) {
    e.preventDefault()
    setCriando(true)
    try {
      const id = await admin<string>('natal_admin_criar_evento', { p_nome: nome, p_descricao: descricao })
      navigate(`/admin/evento/${id}`)
    } catch (err) {
      toast.error(mensagemDeErro(err))
      setCriando(false)
    }
  }

  async function sair() {
    try { await admin('natal_admin_sair') } catch { /* segue */ }
    guardarSessaoAdmin(null)
    onSair()
  }

  return (
    <Pagina acao={<Button variant="ghost" size="sm" onClick={sair}><LogOut /> Sair</Button>}>
      <h2 className="text-xl font-semibold tracking-tight">Seus grupos</h2>
      <Button onClick={() => setAberto(true)} className="h-11 w-full text-base"><Plus /> Novo grupo</Button>

      {eventos === null ? <Carregando /> : eventos.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">Nenhum grupo ainda. Crie o primeiro!</p>
      ) : (
        <ul className="space-y-2">
          {eventos.map(ev => (
            <li key={ev.id}>
              <Link to={`/admin/evento/${ev.id}`} className="flex items-center gap-3 rounded-xl border bg-card p-4 transition-colors active:bg-muted">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{ev.nome}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{ev.total} participantes · {ev.com_senha} com senha</p>
                </div>
                <Badge variant={ev.sorteado_em ? 'default' : 'secondary'}>{ev.sorteado_em ? 'Sorteado' : 'Aberto'}</Badge>
                <ChevronRight className="size-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo grupo</DialogTitle>
            <DialogDescription>Depois você cadastra os participantes e faz o sorteio.</DialogDescription>
          </DialogHeader>
          <form onSubmit={criar} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="nome">Nome do grupo</Label>
              <Input id="nome" required maxLength={80} placeholder="Natal 2026" value={nome} onChange={e => setNome(e.target.value)} className="h-11 text-base" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="desc">Informações (opcional)</Label>
              <Textarea id="desc" maxLength={500} placeholder="Valor sugerido, data da troca…" value={descricao} onChange={e => setDescricao(e.target.value)} className="text-base" />
            </div>
            <Button type="submit" disabled={criando} className="h-11 w-full text-base">{criando ? 'Criando…' : 'Criar grupo'}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </Pagina>
  )
}

export default function AdminHome() {
  const [logado, setLogado] = useState(() => !!sessaoAdmin())
  const sair = useCallback(() => setLogado(false), [])
  return logado ? <Painel onSair={sair} /> : <Login onEntrou={() => setLogado(true)} />
}
