import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ArrowLeft, Check, Copy, KeyRound, MessageCircle, Shuffle, Trash2, Undo2, UserPlus } from 'lucide-react'
import { admin, mensagemDeErro, linkDoParticipante, copiar, sessaoAdmin } from '@/lib/api'
import { Pagina, Carregando } from '@/components/Pagina'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'

type Part = { id: string; nome: string; slug: string; tem_senha: boolean }
type Evento = { id: string; nome: string; descricao: string | null; sorteado_em: string | null; participantes: Part[] }
type Confirmacao = { titulo: string; texto: string; rotulo: string; semRecarga?: boolean; acao: () => Promise<void> } | null

function Confirmar({ c, onClose }: { c: Confirmacao; onClose: () => void }) {
  return (
    <AlertDialog open={!!c} onOpenChange={o => { if (!o) onClose() }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{c?.titulo}</AlertDialogTitle>
          <AlertDialogDescription>{c?.texto}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={() => { const a = c?.acao; onClose(); void a?.() }}>{c?.rotulo}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

function LinhaParticipante({ p, sorteado, onAcao }: { p: Part; sorteado: boolean; onAcao: (c: Confirmacao) => void }) {
  const [copiado, setCopiado] = useState(false)
  const link = linkDoParticipante(p.slug)
  async function copiarLink() {
    if (await copiar(link)) { setCopiado(true); setTimeout(() => setCopiado(false), 1800) }
    else toast.error('Não foi possível copiar.')
  }
  const zap = `https://wa.me/?text=${encodeURIComponent(`Oi, ${p.nome}! 🎄 Este é o seu link do Natal dos Devesas: ${link}`)}`
  return (
    <li className="space-y-3 rounded-xl border bg-card p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-medium">{p.nome}</p>
          <p className="truncate text-xs text-muted-foreground">/natal/a/{p.slug}</p>
        </div>
        <Badge variant={p.tem_senha ? 'default' : 'secondary'}>{p.tem_senha ? 'Senha criada' : 'Aguardando'}</Badge>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" className="h-9 flex-1" onClick={copiarLink}>
          {copiado ? <Check /> : <Copy />} {copiado ? 'Copiado' : 'Copiar link'}
        </Button>
        <a href={zap} target="_blank" rel="noopener noreferrer"
          className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border bg-background px-2.5 text-[0.8rem] font-medium active:bg-muted">
          <MessageCircle className="size-3.5" /> WhatsApp
        </a>
        {p.tem_senha && (
          <Button variant="ghost" size="sm" className="h-9" aria-label={`Redefinir senha de ${p.nome}`}
            onClick={() => onAcao({
              titulo: `Redefinir a senha de ${p.nome}?`,
              texto: 'A senha atual é apagada e a pessoa cria uma nova pelo mesmo link. Use se ela esqueceu.',
              rotulo: 'Redefinir',
              acao: async () => { await admin('natal_admin_resetar_senha', { p_participante: p.id }); toast.success('Senha redefinida.') },
            })}><KeyRound /></Button>
        )}
        {!sorteado && (
          <Button variant="ghost" size="sm" className="h-9 text-destructive" aria-label={`Remover ${p.nome}`}
            onClick={() => onAcao({
              titulo: `Remover ${p.nome}?`,
              texto: 'A pessoa sai do grupo e o link dela deixa de funcionar.',
              rotulo: 'Remover',
              acao: async () => { await admin('natal_admin_remover', { p_participante: p.id }) },
            })}><Trash2 /></Button>
        )}
      </div>
    </li>
  )
}

export default function AdminEvento() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [ev, setEv] = useState<Evento | null>(null)
  const [nomes, setNomes] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [conf, setConf] = useState<Confirmacao>(null)

  const carregar = useCallback(async () => {
    if (!sessaoAdmin()) { navigate('/admin', { replace: true }); return }
    try { setEv(await admin<Evento>('natal_admin_evento', { p_evento: id })) }
    catch (e) { toast.error(mensagemDeErro(e)); navigate('/admin', { replace: true }) }
  }, [id, navigate])
  useEffect(() => { void carregar() }, [carregar])

  const pedir = (c: Confirmacao) => setConf(c && {
    ...c,
    acao: async () => {
      try { await c.acao() } catch (e) { toast.error(mensagemDeErro(e)) }
      if (!c.semRecarga) await carregar()
    },
  })

  async function adicionar(e: FormEvent) {
    e.preventDefault()
    const lista = nomes.split(/[\n,;]+/).map(n => n.trim()).filter(Boolean)
    if (!lista.length) return
    setSalvando(true)
    try {
      const n = await admin<number>('natal_admin_adicionar', { p_evento: id, p_nomes: lista })
      toast.success(n === lista.length ? `${n} adicionado(s).` : `${n} adicionado(s). Nomes repetidos foram ignorados.`)
      setNomes('')
    } catch (err) { toast.error(mensagemDeErro(err)) }
    setSalvando(false)
    await carregar()
  }

  if (!ev) return <Pagina><Carregando /></Pagina>
  const sorteado = !!ev.sorteado_em
  const total = ev.participantes.length
  const comSenha = ev.participantes.filter(p => p.tem_senha).length

  const acaoSorteio: ReactNode = sorteado ? (
    <Button variant="outline" className="h-11 w-full" onClick={() => pedir({
      titulo: 'Desfazer o sorteio?',
      texto: 'Todos os resultados são apagados e você poderá sortear de novo. Quem já viu o seu amigo secreto verá que mudou.',
      rotulo: 'Desfazer',
      acao: async () => { await admin('natal_admin_desfazer_sorteio', { p_evento: id }) },
    })}><Undo2 /> Desfazer sorteio</Button>
  ) : (
    <Button className="h-11 w-full text-base" disabled={total < 3} onClick={() => pedir({
      titulo: 'Realizar o sorteio?',
      texto: `${total} participantes entram. Depois do sorteio não dá para adicionar nem remover ninguém. Nem você consegue ver quem tirou quem.`,
      rotulo: 'Sortear',
      acao: async () => { await admin('natal_admin_sortear', { p_evento: id }); toast.success('Sorteio realizado! 🎁') },
    })}><Shuffle /> {total < 3 ? 'Mínimo de 3 participantes' : 'Sortear'}</Button>
  )

  return (
    <Pagina acao={<Link to="/admin" className="inline-flex h-7 items-center gap-1 rounded-lg px-2.5 text-[0.8rem] font-medium"><ArrowLeft className="size-3.5" /> Grupos</Link>}>
      <div>
        <h2 className="text-xl font-semibold tracking-tight">{ev.nome}</h2>
        {ev.descricao && <p className="mt-1 text-sm text-muted-foreground">{ev.descricao}</p>}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{sorteado ? 'Sorteio realizado 🎁' : 'Sorteio'}</CardTitle>
          <CardDescription>
            {sorteado
              ? 'Cada participante já pode ver quem tirou usando seu link e senha.'
              : 'Envie os links e sorteie quando a lista estiver completa.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">{total} participantes · {comSenha} já criaram a senha</p>
          {acaoSorteio}
        </CardContent>
      </Card>

      {!sorteado && (
        <Card>
          <CardHeader>
            <CardTitle>Adicionar participantes</CardTitle>
            <CardDescription>Um nome por linha. Cada um recebe um link com o nome e 3 números.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={adicionar} className="space-y-3">
              <Label htmlFor="nomes" className="sr-only">Nomes</Label>
              <Textarea id="nomes" rows={4} placeholder={'Ana\nBruno\nCarla'} value={nomes} onChange={e => setNomes(e.target.value)} className="text-base" />
              <Button type="submit" disabled={salvando || !nomes.trim()} className="h-11 w-full text-base"><UserPlus /> Adicionar</Button>
            </form>
          </CardContent>
        </Card>
      )}

      <section className="space-y-2">
        <h3 className="px-1 text-sm font-medium text-muted-foreground">Participantes e links de acesso</h3>
        {total === 0
          ? <p className="py-6 text-center text-sm text-muted-foreground">Ninguém adicionado ainda.</p>
          : <ul className="space-y-2">{ev.participantes.map(p => <LinhaParticipante key={p.id} p={p} sorteado={sorteado} onAcao={pedir} />)}</ul>}
      </section>

      <Button variant="ghost" className="mt-4 h-10 text-destructive" onClick={() => pedir({
        titulo: 'Excluir este grupo?',
        texto: 'O grupo, os participantes e as listas de desejos são apagados de vez.',
        rotulo: 'Excluir',
        semRecarga: true,
        acao: async () => { await admin('natal_admin_excluir_evento', { p_evento: id }); navigate('/admin', { replace: true }) },
      })}><Trash2 /> Excluir grupo</Button>

      <Confirmar c={conf} onClose={() => setConf(null)} />
    </Pagina>
  )
}
