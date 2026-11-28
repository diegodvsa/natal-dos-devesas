import { createClient } from '@supabase/supabase-js'

// Mesmo projeto Supabase, mas sem login do Supabase: o app usa só as funções natal_* do banco.
const supabase = createClient(
  'https://dilgvuonqirxnwqpougv.supabase.co',
  'sb_publishable_icZ0NHWd7zrqMOCzBQKcxA_Gmtv-T_c',
  { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
)

const MENSAGENS: Record<string, string> = {
  sessao_invalida: 'Sua sessão expirou. Entre novamente.',
  evento_nao_encontrado: 'Grupo não encontrado.',
  participante_nao_encontrado: 'Participante não encontrado.',
  sorteio_ja_feito: 'O sorteio já foi realizado. Desfaça o sorteio para alterar a lista.',
  minimo_3_participantes: 'São necessários pelo menos 3 participantes.',
  limite_desejos: 'Limite de 30 itens na lista.',
  link_invalido: 'Este link não é válido.',
}

export class ErroApp extends Error {
  codigo: string
  constructor(codigo: string) {
    super(MENSAGENS[codigo] ?? 'Algo deu errado. Tente novamente.')
    this.codigo = codigo
  }
}

export async function rpc<T = void>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new ErroApp(error.message)
  return data as T
}

export function mensagemDeErro(e: unknown) {
  return e instanceof Error ? e.message : 'Algo deu errado. Tente novamente.'
}

// ---------- armazenamento local (sessões) ----------
export function lerLocal(chave: string) { try { return localStorage.getItem(chave) } catch { return null } }
export function gravarLocal(chave: string, v: string | null) {
  try { if (v) localStorage.setItem(chave, v); else localStorage.removeItem(chave) } catch { /* sem armazenamento */ }
}

// ---------- sessão do admin ----------
const CHAVE_ADMIN = 'natal:admin'
export const sessaoAdmin = () => lerLocal(CHAVE_ADMIN)
export const guardarSessaoAdmin = (v: string | null) => gravarLocal(CHAVE_ADMIN, v)

/** Chama uma função de admin já enviando a sessão. Se expirou, limpa a sessão guardada. */
export async function admin<T = void>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  try {
    return await rpc<T>(fn, { p_sessao: sessaoAdmin() ?? '', ...args })
  } catch (e) {
    if (e instanceof ErroApp && e.codigo === 'sessao_invalida') guardarSessaoAdmin(null)
    throw e
  }
}

export const linkDoParticipante = (slug: string) => `${location.origin}${import.meta.env.BASE_URL}a/${slug}`

export async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto)
    return true
  } catch {
    const t = document.createElement('textarea')
    t.value = texto
    t.style.position = 'fixed'
    t.style.opacity = '0'
    document.body.appendChild(t)
    t.select()
    const ok = document.execCommand('copy')
    t.remove()
    return ok
  }
}

// Aceita "www.loja.com/item" e completa com https://. null = não parece um endereço; undefined = vazio.
export function normalizarLink(v: string): string | null | undefined {
  const s = v.trim()
  if (!s) return undefined
  const url = /^https?:\/\//i.test(s) ? s : `https://${s}`
  try {
    const u = new URL(url)
    return u.hostname.includes('.') ? url : null
  } catch {
    return null
  }
}
