import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Eye, EyeOff, ExternalLink, Gift, LogOut, Pencil, Plus, Trash2 } from 'lucide-react'
import { rpc, mensagemDeErro, ErroApp, normalizarLink, lerLocal, gravarLocal } from '@/lib/api'
import { Pagina, Carregando } from '@/components/Pagina'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'

type Desejo = { id: string; titulo: string; link: string | null; observacao: string | null }
type Eu = {
  nome: string; evento: string; descricao: string | null; sorteado: boolean
  tirou: { nome: string; desejos: Desejo[] } | null
  desejos: Desejo[]
}
type Info = { nome: string; evento: string; tem_senha: boolean }

const chave = (slug: string) => `natal:sessao:${slug}`

function ItemDesejo({ d, acoes }: { d: Desejo; acoes?: ReactNode }) {
  return (
    <li className="flex items-start gap-2 rounded-xl border bg-card p-3">
      <div className="min-w-0 flex-1">
        <p className="break-words font-medium">{d.titulo}</p>
        {d.observacao && <p className="mt-0.5 break-words text-sm text-muted-foreground">{d.observacao}</p>}
        {d.link && (
          <a href={d.link} target="_blank" rel="noopener noreferrer"
            className="mt-1.5 inline-flex max-w-full items-center gap-1 text-sm font-medium text-primary underline-offset-2 hover:underline">
            <ExternalLink className="size-3.5 shrink-0" /><span className="truncate">{d.link.replace(/^https?:\/\/(www\.)?/i, '')}</span>
          </a>
        )}
      </div>
      {acoes}
    </li>
  )
}

function FormDesejo({ aberto, editando, sessao, onFechar, onSalvo }: {
  aberto: boolean; editando: Desejo | null; sessao: string; onFechar: () => void; onSalvo: () => void
}) {
  const [titulo, setTitulo] = useState('')
  const [link, setLink] = useState('')
  const [obs, setObs] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (aberto) { setTitulo(editando?.titulo ?? ''); setLink(editando?.link ?? ''); setObs(editando?.observacao ?? '') }
  }, [aberto, editando])

  async function salvar(e: FormEvent) {
    e.preventDefault()
    const url = normalizarLink(link)
    if (url === null) { toast.error('O link não parece válido.'); return }
    setSalvando(true)
    try {
      await rpc('natal_desejo_salvar', { p_sessao: sessao, p_id: editando?.id ?? null, p_titulo: titulo, p_link: url ?? null, p_obs: obs })
      onSalvo()
      onFechar()
    } catch (err) { toast.error(mensagemDeErro(err)) }
    setSalvando(false)
  }

  return (
    <Dialog open={aberto} onOpenChange={o => { if (!o) onFechar() }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editando ? 'Editar item' : 'Novo item'}</DialogTitle>
          <DialogDescription>Quem tirar você vai ver esta lista.</DialogDescription>
        </DialogHeader>
        <form onSubmit={salvar} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="titulo">O que você quer ganhar?</Label>
            <Input id="titulo" required maxLength={120} placeholder="Fone de ouvido, livro, camiseta M…" value={titulo} onChange={e => setTitulo(e.target.value)} className="h-11 text-base" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="link">Link (opcional)</Label>
            <Input id="link" type="text" inputMode="url" autoCapitalize="none" autoCorrect="off" maxLength={500} placeholder="loja.com.br/produto" value={link} onChange={e => setLink(e.target.value)} className="h-11 text-base" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="obs">Detalhes (opcional)</Label>
            <Textarea id="obs" maxLength={300} placeholder="Cor, tamanho, marca…" value={obs} onChange={e => setObs(e.target.value)} className="text-base" />
          </div>
          <Button type="submit" disabled={salvando} className="h-11 w-full text-base">{salvando ? 'Salvando…' : 'Salvar'}</Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function Logado({ slug, sessao, onSair }: { slug: string; sessao: string; onSair: () => void }) {
  const [eu, setEu] = useState<Eu | null>(null)
  const [oculto, setOculto] = useState(false)
  const [form, setForm] = useState<{ aberto: boolean; editando: Desejo | null }>({ aberto: false, editando: null })

  const carregar = useCallback(async () => {
    try { setEu(await rpc<Eu>('natal_eu', { p_sessao: sessao })) }
    catch (e) {
      if (e instanceof ErroApp && e.codigo === 'sessao_invalida') { gravarLocal(chave(slug), null); onSair() }
      else toast.error(mensagemDeErro(e))
    }
  }, [sessao, slug, onSair])

  useEffect(() => {
    void carregar()
    // atualiza ao voltar para a aba: o sorteio e as listas dos outros podem ter mudado
    const aoVoltar = () => { if (document.visibilityState === 'visible') void carregar() }
    document.addEventListener('visibilitychange', aoVoltar)
    return () => document.removeEventListener('visibilitychange', aoVoltar)
  }, [carregar])

  async function sair() {
    try { await rpc('natal_sair', { p_sessao: sessao }) } catch { /* segue */ }
    gravarLocal(chave(slug), null)
    onSair()
  }

  async function excluir(id: string) {
    try { await rpc('natal_desejo_excluir', { p_sessao: sessao, p_id: id }); await carregar() }
    catch (e) { toast.error(mensagemDeErro(e)) }
  }

  if (!eu) return <Pagina><Carregando /></Pagina>

  return (
    <Pagina acao={<Button variant="ghost" size="sm" onClick={sair}><LogOut /> Sair</Button>}>
      <div>
        <p className="text-sm text-muted-foreground">{eu.evento}</p>
        <h2 className="text-xl font-semibold tracking-tight">Olá, {eu.nome}! 🎅</h2>
        {eu.descricao && <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{eu.descricao}</p>}
      </div>

      {eu.tirou ? (
        <>
          <Card className="brilho border-amber-300/70 bg-gradient-to-b from-red-50 to-amber-50">
            <CardHeader>
              <CardDescription>🎁 Seu amigo secreto é</CardDescription>
              <CardTitle className="flex items-center justify-between gap-3 text-3xl">
                {oculto
                  ? <span aria-live="polite" className="min-w-0 text-muted-foreground">••••••••</span>
                  : <span key="nome" aria-live="polite" className="revela font-natal min-w-0 break-words text-red-700">{eu.tirou.nome}</span>}
                <Button variant="outline" size="icon-lg" onClick={() => setOculto(o => !o)} aria-label={oculto ? 'Mostrar nome' : 'Ocultar nome'}>
                  {oculto ? <Eye /> : <EyeOff />}
                </Button>
              </CardTitle>
            </CardHeader>
          </Card>

          <section className="space-y-2">
            <h3 className="flex items-center gap-1.5 px-1 text-sm font-medium text-muted-foreground"><Gift className="size-4" /> O que {oculto ? 'essa pessoa' : eu.tirou.nome} quer ganhar</h3>
            {eu.tirou.desejos.length === 0
              ? <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">Ainda não adicionou nada à lista. Volte mais tarde!</p>
              : <ul className="space-y-2">{eu.tirou.desejos.map(d => <ItemDesejo key={d.id} d={d} />)}</ul>}
          </section>
        </>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Aguardando o sorteio ⏳</CardTitle>
            <CardDescription>Quando o organizador sortear, o nome aparece aqui. Enquanto isso, monte a sua lista de desejos.</CardDescription>
          </CardHeader>
        </Card>
      )}

      <section className="space-y-2">
        <h3 className="px-1 text-sm font-medium text-muted-foreground">Minha lista de desejos</h3>
        {eu.desejos.length === 0 && <p className="rounded-xl border border-dashed p-4 text-center text-sm text-muted-foreground">Adicione itens ou links para quem tirar você saber o que dar.</p>}
        <ul className="space-y-2">
          {eu.desejos.map(d => (
            <ItemDesejo key={d.id} d={d} acoes={
              <div className="flex shrink-0">
                <Button variant="ghost" size="icon-lg" aria-label={`Editar ${d.titulo}`} onClick={() => setForm({ aberto: true, editando: d })}><Pencil /></Button>
                <Button variant="ghost" size="icon-lg" className="text-destructive" aria-label={`Excluir ${d.titulo}`} onClick={() => excluir(d.id)}><Trash2 /></Button>
              </div>
            } />
          ))}
        </ul>
        <Button variant="outline" className="h-11 w-full" onClick={() => setForm({ aberto: true, editando: null })}><Plus /> Adicionar item</Button>
      </section>

      <FormDesejo aberto={form.aberto} editando={form.editando} sessao={sessao}
        onFechar={() => setForm(f => ({ ...f, aberto: false }))} onSalvo={carregar} />
    </Pagina>
  )
}

function Acesso({ slug, info, onEntrou }: { slug: string; info: Info; onEntrou: (sessao: string) => void }) {
  const criar = !info.tem_senha
  const [senha, setSenha] = useState('')
  const [confirma, setConfirma] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (criar && senha !== confirma) { toast.error('As senhas não coincidem.'); return }
    setEnviando(true)
    try {
      const r = await rpc<{ ok: boolean; sessao?: string; erro?: string; restantes?: number }>(
        criar ? 'natal_registrar' : 'natal_entrar', { p_slug: slug, p_senha: senha })
      if (r.ok && r.sessao) { gravarLocal(chave(slug), r.sessao); onEntrou(r.sessao); return }
      const msgs: Record<string, string> = {
        senha_incorreta: `Senha incorreta. Restam ${r.restantes ?? 0} tentativas.`,
        bloqueado: 'Muitas tentativas. Aguarde 15 minutos e tente de novo.',
        senha_curta: 'Use pelo menos 4 caracteres.',
        ja_cadastrada: 'Este link já tem senha. Recarregue a página para entrar.',
        sem_senha: 'Este link ainda não tem senha. Recarregue a página.',
      }
      toast.error(msgs[r.erro ?? ''] ?? 'Não foi possível entrar.')
    } catch (err) { toast.error(mensagemDeErro(err)) }
    setEnviando(false)
  }

  return (
    <Pagina>
      <div>
        <p className="text-sm text-muted-foreground">{info.evento}</p>
        <h2 className="text-xl font-semibold tracking-tight">Olá, {info.nome}! 🎅</h2>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{criar ? 'Crie sua senha' : 'Digite sua senha'}</CardTitle>
          <CardDescription>
            {criar ? 'É a senha que você vai usar para voltar aqui. Guarde bem: só você vai saber.' : 'Só com ela você vê quem tirou.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={enviar} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="senha">Senha{criar && ' (mínimo 4 caracteres)'}</Label>
              <Input id="senha" type="password" required minLength={criar ? 4 : undefined} maxLength={72}
                autoComplete={criar ? 'new-password' : 'current-password'} value={senha} onChange={e => setSenha(e.target.value)} className="h-11 text-base" />
            </div>
            {criar && (
              <div className="space-y-1.5">
                <Label htmlFor="confirma">Repita a senha</Label>
                <Input id="confirma" type="password" required maxLength={72} autoComplete="new-password" value={confirma} onChange={e => setConfirma(e.target.value)} className="h-11 text-base" />
              </div>
            )}
            <Button type="submit" disabled={enviando} className="h-11 w-full text-base">
              {enviando ? 'Aguarde…' : criar ? 'Criar senha e entrar' : 'Entrar'}
            </Button>
          </form>
        </CardContent>
      </Card>
      {!criar && <p className="px-1 text-center text-xs text-muted-foreground">Esqueceu a senha? Peça ao organizador para redefinir.</p>}
    </Pagina>
  )
}

export default function Participante() {
  const { slug = '' } = useParams()
  const [info, setInfo] = useState<Info | null>(null)
  const [invalido, setInvalido] = useState(false)
  const [sessao, setSessao] = useState<string | null>(() => lerLocal(chave(slug)))

  const carregarInfo = useCallback(() => {
    rpc<Info>('natal_info', { p_slug: slug }).then(setInfo).catch(() => setInvalido(true))
  }, [slug])
  useEffect(carregarInfo, [carregarInfo])

  const sair = useCallback(() => { setSessao(null); carregarInfo() }, [carregarInfo])

  if (invalido) return <Pagina><p className="py-10 text-center text-sm text-muted-foreground">Este link não existe ou foi removido. Peça um novo ao organizador.</p></Pagina>
  if (!info) return <Pagina><Carregando /></Pagina>
  if (sessao) return <Logado slug={slug} sessao={sessao} onSair={sair} />
  return <Acesso slug={slug} info={info} onEntrou={setSessao} />
}
