import { useEffect, useRef, type ReactNode } from 'react'

/** Neve caindo (canvas). Respeita "reduzir movimento" e pausa com a aba escondida. */
export function Neve() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current
    if (!c || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const ctx = c.getContext('2d')!
    let w = 0, h = 0, raf = 0
    const flocos = Array.from({ length: 55 }, () => ({
      x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.6, v: 0.25 + Math.random() * 0.7, f: Math.random() * 6.28,
    }))
    const ajustar = () => {
      const d = window.devicePixelRatio || 1
      w = window.innerWidth; h = window.innerHeight
      c.width = w * d; c.height = h * d
      ctx.setTransform(d, 0, 0, d, 0, 0)
    }
    const quadro = () => {
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = 'rgba(255,255,255,.85)'
      for (const f of flocos) {
        f.y += (f.v * 0.9) / h * 60 * 0.6
        f.f += 0.02
        if (f.y > 1.02) { f.y = -0.02; f.x = Math.random() }
        ctx.beginPath()
        ctx.arc(f.x * w + Math.sin(f.f) * 14, f.y * h, f.r, 0, 6.28)
        ctx.fill()
      }
      raf = requestAnimationFrame(quadro)
    }
    const visib = () => { cancelAnimationFrame(raf); if (document.visibilityState === 'visible') raf = requestAnimationFrame(quadro) }
    ajustar(); visib()
    window.addEventListener('resize', ajustar)
    document.addEventListener('visibilitychange', visib)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', ajustar); document.removeEventListener('visibilitychange', visib) }
  }, [])
  return <canvas ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-50 size-full" />
}

const CORES = ['#ef4444', '#facc15', '#22c55e', '#60a5fa', '#f472b6']

/** Fio com lâmpadas piscando. */
export function Luzes() {
  return (
    <div aria-hidden className="relative h-8 w-full overflow-hidden">
      <svg className="absolute inset-x-0 top-0 h-5 w-full" preserveAspectRatio="none" viewBox="0 0 100 10">
        <path d="M0 1 Q 12.5 9 25 1 T 50 1 T 75 1 T 100 1" fill="none" stroke="#0b2a1f" strokeWidth=".6" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="absolute inset-x-0 top-0 flex justify-between px-1">
        {Array.from({ length: 16 }, (_, i) => (
          <span key={i} className="luz block h-3.5 w-2.5 rounded-b-full rounded-t-sm"
            style={{ background: CORES[i % CORES.length], boxShadow: `0 0 10px 2px ${CORES[i % CORES.length]}99`, marginTop: i % 2 ? 16 : 4 }} />
        ))}
      </div>
    </div>
  )
}

export function Titulo() {
  return (
    <div className="text-center text-white">
      <div className="text-3xl leading-none"><span className="balanca">🎄</span></div>
      <h1 className="font-natal mt-1 text-4xl font-bold leading-none tracking-wide drop-shadow">Natal dos Devesas</h1>
    </div>
  )
}

export function Pagina({ acao, children }: { acao?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col">
      <Neve />
      <header className="px-4 pt-[max(0.75rem,env(safe-area-inset-top))]">
        {acao && <div className="flex justify-end text-white [&_button]:text-white [&_a]:text-white">{acao}</div>}
        <Titulo />
      </header>
      <Luzes />
      <main className="folha relative flex flex-1 flex-col gap-4 rounded-t-[2rem] px-4 pb-10 pt-6 shadow-2xl">
        {children}
        <p className="mt-auto pt-6 text-center text-xs text-muted-foreground">Feliz Natal! 🎅❄️</p>
      </main>
    </div>
  )
}

export function Carregando() {
  return <div className="grid flex-1 place-items-center py-20 text-sm text-muted-foreground">Carregando…</div>
}
