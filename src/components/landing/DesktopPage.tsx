'use client'

// VortexCut Studio — dedicated /desktop page (native app promo, mirrors the landing design)
// Facts are synced with vortexcut-desktop/ (constants.py APP_VERSION, README, installer scripts).
import './landing.css'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  AudioWaveform,
  CheckCircle2,
  Crop,
  Download,
  Film,
  HardDrive,
  Keyboard,
  Layers,
  Menu,
  Monitor,
  Palette,
  Rocket,
  ScanLine,
  ShieldCheck,
  Sparkles,
  Terminal,
  Wand2,
  X,
} from 'lucide-react'
import { ThemeProvider, ThemeToggle } from './theme'
import {
  EditorMockup,
  CountUp,
  Particles,
  SpotCard,
  ScrollProgress,
  ScrambleLine,
  SplitReveal,
  TrailLayer,
  VortexWordmark,
  fadeUp,
  Magnetic,
} from './LandingPage'

const APP_VERSION = 'v3.1.0 · Edição IA'

const DESKTOP_PHRASES = [
  'FFMPEG REAL ATÉ 4K · H.264 E H.265',
  'VIDSTAB EM 2 PASSADAS · WHISPER LOCAL',
  'COMMAND PALETTE CTRL+K · UNDO 100 NÍVEIS',
  'LUTS .CUBE · CRF 14–28 · GIF 2-PASS',
] as const

/* ---------- navbar ---------- */
const DESKTOP_NAV_LINKS = [
  ['#ia', 'Edição IA'],
  ['#motor', 'Motor nativo'],
  ['#escolha', 'Navegador ou desktop'],
  ['#instalacao', 'Instalação'],
] as const

function DesktopNav() {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 transition-all duration-500 ${
        scrolled ? 'py-2.5' : 'py-4'
      }`}
    >
      <div className="px-4">
        <nav
          className={`mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-2xl px-4 py-2.5 transition-all duration-500 sm:px-5 ${
            scrolled || open ? 'vc-nav-glass shadow-lg' : 'border border-transparent bg-transparent'
          }`}
        >
          <Link href="/" className="flex items-center gap-2.5 group">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-indigo-500 to-cyan-400 shadow-md transition-transform group-hover:scale-110 group-hover:rotate-6">
              <span className="ml-0.5 block h-0 w-0 border-y-[7px] border-y-transparent border-l-[11px] border-l-white" />
            </span>
            <span className="hidden shrink-0 whitespace-nowrap sm:block">
              <VortexWordmark name="VortexCut Studio" className="text-[15px]" />
            </span>
            <span className="hidden shrink-0 rounded-md border border-[var(--vc-card-border)] bg-[var(--vc-card-bg)] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-muted-foreground md:block">
              desktop
            </span>
          </Link>
          <div className="hidden items-center gap-1 lg:flex">
            {DESKTOP_NAV_LINKS.map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="rounded-lg px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground hover:bg-foreground/5"
              >
                {label}
              </a>
            ))}
          </div>
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            <Link
              href="/editor"
              className="vc-btn-primary hidden h-9 items-center gap-1.5 whitespace-nowrap rounded-xl px-4 text-sm font-semibold sm:flex"
            >
              <Rocket size={15} />
              Abrir Editor
            </Link>
            <button
              type="button"
              onClick={() => setOpen(v => !v)}
              aria-expanded={open}
              aria-label={open ? 'Fechar menu' : 'Abrir menu'}
              className="vc-theme-toggle flex h-9 w-9 items-center justify-center rounded-xl lg:hidden"
            >
              {open ? <X size={17} /> : <Menu size={17} />}
            </button>
          </div>
        </nav>

        {/* mobile menu panel */}
        {open && (
          <motion.nav
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
            className="vc-nav-glass mx-auto mt-2 flex max-w-6xl flex-col gap-1 rounded-2xl p-3 shadow-xl lg:hidden"
          >
            {DESKTOP_NAV_LINKS.map(([href, label]) => (
              <a
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                className="rounded-xl px-4 py-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
              >
                {label}
              </a>
            ))}
            <Link
              href="/editor"
              onClick={() => setOpen(false)}
              className="vc-btn-primary mt-1 flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold"
            >
              <Rocket size={16} />
              Abrir Editor Agora
            </Link>
          </motion.nav>
        )}
      </div>
    </header>
  )
}

/* ---------- hero ---------- */
function DesktopHero() {
  return (
    <section className="relative overflow-hidden px-4 pb-14 pt-28 sm:pt-32">
      <div className="vc-aurora vc-aurora-parallax">
        <span className="blob b1" />
        <span className="blob b2" />
        <span className="blob b3" />
      </div>
      <div className="vc-grid-overlay" />
      <Particles />
      <div className="relative z-10 mx-auto max-w-6xl">
        <motion.div {...fadeUp} className="mx-auto flex w-fit items-center gap-2.5 rounded-full vc-badge px-4 py-1.5">
          <span className="dot" />
          <span className="text-xs font-semibold tracking-wide">
            Versão nativa · {APP_VERSION} · offline e sem nuvem obrigatória
          </span>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.9, filter: 'blur(14px)' }}
          animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
          transition={{ duration: 0.9, delay: 0.12, ease: [0.2, 0.8, 0.2, 1] }}
          className="relative mt-6 text-center"
        >
          <span className="vc-hero-vortex" aria-hidden>
            <span className="vr-glow" />
            <span className="vr-arc" />
            <span className="vr-dash" />
          </span>
          <VortexWordmark
            name="VORTEXCUT DESKTOP"
            beam
            className="text-[clamp(1.6rem,4.6vw,2.9rem)]"
          />
        </motion.div>

        <motion.h1
          {...fadeUp}
          transition={{ ...fadeUp.transition, delay: 0.3 }}
          className="mx-auto mt-4 max-w-4xl text-center text-[2rem] font-extrabold leading-[1.07] tracking-tight sm:text-5xl sm:leading-[1.08] lg:text-[3.2rem]"
        >
          O mesmo estúdio, agora na sua máquina.{' '}
          <span className="vc-gradient-text">Offline, privado e até 4K.</span>
        </motion.h1>

        <motion.p
          {...fadeUp}
          transition={{ ...fadeUp.transition, delay: 0.44 }}
          className="mx-auto mt-4 max-w-2xl text-center text-base leading-relaxed text-muted-foreground sm:text-lg"
        >
          A Edição IA do VortexCut Studio roda nativamente em Python + PySide6 com FFmpeg real:
          projetos longos sem depender de nuvem, exportação em H.264/H.265 até 4K e seus vídeos
          sempre no seu computador — sem marca d&apos;água e sem assinatura.
        </motion.p>

        <motion.div
          {...fadeUp}
          transition={{ ...fadeUp.transition, delay: 0.52 }}
          className="mt-3.5 text-center"
        >
          <ScrambleLine
            phrases={DESKTOP_PHRASES}
            className="text-[11px] font-bold uppercase text-muted-foreground/80"
          />
        </motion.div>

        <motion.div
          {...fadeUp}
          transition={{ ...fadeUp.transition, delay: 0.6 }}
          className="mt-7 flex flex-wrap items-center justify-center gap-3.5"
        >
          <Magnetic>
            <a
              href="#instalacao"
              className="vc-btn-primary flex h-12 items-center gap-2 rounded-xl px-7 text-[15px] font-bold"
            >
              <Terminal size={18} />
              Ver instalação
              <ArrowRight size={17} className="ml-1" />
            </a>
          </Magnetic>
          <Magnetic>
            <Link
              href="/editor"
              className="vc-btn-ghost flex h-12 items-center gap-2 rounded-xl px-7 text-[15px] font-semibold"
            >
              <Monitor size={18} className="text-violet-500 dark:text-violet-400" />
              Abrir no navegador
            </Link>
          </Magnetic>
        </motion.div>

        <motion.p
          {...fadeUp}
          transition={{ ...fadeUp.transition, delay: 0.66 }}
          className="mt-5 text-center text-[11px] font-medium text-muted-foreground/70"
        >
          O código-fonte acompanha o projeto — nenhum download externo, nenhuma conta.
        </motion.p>

        <motion.div {...fadeUp} transition={{ ...fadeUp.transition, delay: 0.72 }} className="mt-12">
          <EditorMockup />
        </motion.div>
      </div>
    </section>
  )
}

/* ---------- stats ---------- */
function DesktopStats() {
  const stats = [
    { to: 30, suffix: '', label: 'filtros visuais (VHS, Cyberpunk, Holográfico…)' },
    { to: 25, suffix: '', label: 'transições — incluindo a Vortex Warp exclusiva' },
    { to: 14, suffix: '', label: 'presets de texto (Karaokê, Glitch Tech…)' },
    { to: 13, suffix: '', label: 'animações de texto (pop, onda, zoom punch…)' },
    { to: 22, suffix: '', label: 'stickers procedurais animados' },
    { to: 8, suffix: '', label: 'fundos animados 100% procedurais' },
  ]
  return (
    <section className="relative z-10 mx-auto max-w-6xl px-4 py-10">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {stats.map((s, i) => (
          <motion.div
            key={i}
            {...fadeUp}
            transition={{ ...fadeUp.transition, delay: i * 0.06 }}
            className="vc-glass rounded-2xl px-4 py-5 text-center"
          >
            <div className="text-3xl font-extrabold tracking-tight">
              <span className="vc-gradient-text">
                <CountUp to={s.to} suffix={s.suffix} />
              </span>
            </div>
            <div className="mt-1 text-xs font-medium leading-snug text-muted-foreground">{s.label}</div>
          </motion.div>
        ))}
      </div>
    </section>
  )
}

/* ---------- AI Edition (9 features = 3×3, no orphans) ---------- */
const AI_FEATURES = [
  { icon: Wand2, title: 'Montagem automática', desc: 'Edição completa com um clique: detecta cenas, corta no ritmo da música e aplica transições e legendas (Ctrl+G).' },
  { icon: Film, title: 'Legendas automáticas', desc: 'Detecta a fala e cria clipes de texto sincronizados — transcrição real com faster-whisper.' },
  { icon: ScanLine, title: 'Cortes inteligentes', desc: 'Divide o vídeo automaticamente em cada mudança de cena, com OpenCV, sem você tocar na tesoura.' },
  { icon: Monitor, title: 'Reframe por rosto', desc: 'Detecta rostos e gera keyframes que os seguem — 9:16 perfeito para Reels, Shorts e TikTok.' },
  { icon: AudioWaveform, title: 'Remover silêncios', desc: 'Corta todas as pausas mortas do áudio em um passe — estilo Jump Cutter para cortes de podcast.' },
  { icon: ShieldCheck, title: 'Estabilização real', desc: 'ffmpeg vidstab em duas passadas — análise + render — para fixar filmagens tremidas.' },
  { icon: Sparkles, title: 'Chroma automático', desc: 'Detecta a cor do fundo e remove com um clique — green screen sem configurar nada.' },
  { icon: Layers, title: 'Remover fundo (imagem)', desc: 'Segmentação GrabCut: a imagem vira overlay transparente, pronta para compor.' },
  { icon: Terminal, title: 'Texto → Voz', desc: 'Narração offline dentro do app — pyttsx3 no Windows ou vozes neurais com edge-tts.' },
] as const

function DesktopAI() {
  return (
    <section id="ia" className="relative z-10 mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
      <motion.div {...fadeUp} className="text-center">
        <p className="vc-kicker text-xs font-bold uppercase">Edição IA 3.1.0</p>
        <SplitReveal
          className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl"
          parts={[['Nove superpoderes de IA '], ['no painel do estúdio', true]]}
        />
        <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
          O painel IA do app roda localmente: análise de cenas, fala, rostos e fundos acontecem
          na sua máquina — os pesados, sem fila e sem upload.
        </p>
      </motion.div>

      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {AI_FEATURES.map((f, i) => (
          <motion.div
            key={f.title}
            {...fadeUp}
            transition={{ ...fadeUp.transition, delay: (i % 3) * 0.07 }}
          >
            <SpotCard className="h-full p-5">
              <span className="vc-chip">
                <f.icon size={20} />
              </span>
              <h3 className="mt-4 text-base font-bold">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
            </SpotCard>
          </motion.div>
        ))}
      </div>

      <motion.p {...fadeUp} className="mx-auto mt-6 max-w-2xl text-center text-sm text-muted-foreground">
        Além do painel: a Edição IA traz o assistente <b className="font-bold text-foreground">VortexAI</b> integrado
        ao app — chat com raciocínio profundo, direção de cenas e ferramentas, sem sair do estúdio.
      </motion.p>
    </section>
  )
}

/* ---------- native engine (6 cards = 3×2) ---------- */
const MOTOR_FEATURES = [
  { icon: Palette, title: 'Cor profissional', desc: '6 LUTs internos, importação .cube de DaVinci e Premiere e 11 controles de cor — brilho, temperatura, sombras e nitidez.' },
  { icon: AudioWaveform, title: 'Áudio de estúdio', desc: 'EQ de 3 bandas, ducking automático, redutor de ruído, mudador de voz e visualizadores reativos ao áudio.' },
  { icon: Download, title: 'Exportação real', desc: 'H.264 e H.265 até 4K, WebM VP9, GIF com paleta otimizada e MP3/WAV/M4A — CRF 14–28 e export por trecho In/Out.' },
  { icon: Layers, title: 'Timeline profissional', desc: 'Waveforms reais, filmstrip de miniaturas, marcadores coloridos, loop In/Out, exclusão em cascata e undo de 100 níveis.' },
  { icon: Keyboard, title: 'Feito para teclado', desc: 'Command Palette com Ctrl+K, atalhos completos em F1, projetos recentes, autosave e recuperação de crash.' },
  { icon: Crop, title: 'Formatos de plataforma', desc: '9:16, 16:9, 1:1, 4:5, 21:9 e 4:3 — com Image Studio integrado para editar fotos usando os mesmos filtros.' },
] as const

function DesktopMotor() {
  return (
    <section id="motor" className="relative z-10 mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
      <motion.div {...fadeUp} className="text-center">
        <p className="vc-kicker text-xs font-bold uppercase">Motor nativo</p>
        <SplitReveal
          className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl"
          parts={[['FFmpeg, OpenCV e LUTs '], ['de verdade', true]]}
        />
        <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
          Nada de “renderizar na nuvem”: o motor de composição roda no seu hardware, com o
          FFmpeg que você já conhece fazendo o trabalho sujo de encode.
        </p>
      </motion.div>

      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {MOTOR_FEATURES.map((f, i) => (
          <motion.div
            key={f.title}
            {...fadeUp}
            transition={{ ...fadeUp.transition, delay: (i % 3) * 0.07 }}
          >
            <SpotCard className="h-full p-5">
              <span className="vc-chip">
                <f.icon size={20} />
              </span>
              <h3 className="mt-4 text-base font-bold">{f.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
            </SpotCard>
          </motion.div>
        ))}
      </div>
    </section>
  )
}

/* ---------- browser vs desktop ---------- */
function BrowserVsDesktop() {
  const web = [
    'Zero instalação — abre em qualquer navegador moderno',
    'IA generativa de imagens, música e dublagem em 9 idiomas',
    'Keyframes ◆, filtros, templates e bancos de mídia integrados',
    'Sempre atualizado — é só recarregar a página',
    'Ideal para cortes rápidos e publicação social',
  ]
  const desktop = [
    'Nativo — seus arquivos nunca saem da máquina',
    'FFmpeg real até 4K H.265 e GIF com paleta 2-pass',
    'Vidstab, GrabCut, whisper e TTS rodando localmente',
    'Command Palette Ctrl+K e atalhos completos de estúdio',
    'Ideal para projetos longos e pesados',
  ]
  return (
    <section id="escolha" className="relative z-10 mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
      <motion.div {...fadeUp} className="text-center">
        <p className="vc-kicker text-xs font-bold uppercase">Navegador ou desktop?</p>
        <SplitReveal
          className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl"
          parts={[['Os dois estúdios, '], ['lado a lado', true]]}
        />
        <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
          Mesma interface, mesma filosofia — a diferença é onde o motor roda. Use os dois: comece
          no navegador e termine no desktop quando o projeto crescer.
        </p>
      </motion.div>

      <div className="mt-10 grid gap-4 md:grid-cols-2">
        <motion.div {...fadeUp}>
          <SpotCard className="flex h-full flex-col p-6">
            <div className="flex items-center justify-between">
              <span className="vc-chip">
                <Monitor size={20} />
              </span>
              <span className="rounded-full border border-[var(--vc-card-border)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                Navegador
              </span>
            </div>
            <h3 className="mt-4 text-lg font-bold">Editor web</h3>
            <ul className="mt-3 flex-1 space-y-2.5">
              {web.map(item => (
                <li key={item} className="flex items-start gap-2 text-sm leading-snug text-muted-foreground">
                  <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-500 dark:text-emerald-400" />
                  {item}
                </li>
              ))}
            </ul>
            <Link
              href="/editor"
              className="vc-btn-ghost mt-5 flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold"
            >
              Abrir no navegador
              <ArrowRight size={15} />
            </Link>
          </SpotCard>
        </motion.div>

        <motion.div {...fadeUp} transition={{ ...fadeUp.transition, delay: 0.08 }}>
          <SpotCard className="relative flex h-full flex-col overflow-hidden p-6">
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_80%_0%,rgba(139,92,246,0.14),transparent_50%)]"
            />
            <div className="relative flex items-center justify-between">
              <span className="vc-chip">
                <HardDrive size={20} />
              </span>
              <span className="rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-600 ring-1 ring-violet-500/30 dark:text-violet-300">
                {APP_VERSION}
              </span>
            </div>
            <h3 className="relative mt-4 text-lg font-bold">Editor desktop</h3>
            <ul className="relative mt-3 flex-1 space-y-2.5">
              {desktop.map(item => (
                <li key={item} className="flex items-start gap-2 text-sm leading-snug text-muted-foreground">
                  <CheckCircle2 size={15} className="mt-0.5 shrink-0 text-emerald-500 dark:text-emerald-400" />
                  {item}
                </li>
              ))}
            </ul>
            <a
              href="#instalacao"
              className="vc-btn-primary relative mt-5 flex h-11 items-center justify-center gap-2 rounded-xl text-sm font-bold"
            >
              Ver instalação
              <ArrowRight size={15} />
            </a>
          </SpotCard>
        </motion.div>
      </div>
    </section>
  )
}

/* ---------- installation ---------- */
const INSTALL_STEPS = [
  {
    icon: Terminal,
    title: 'Direto do código — qualquer sistema',
    desc: 'Com Python e FFmpeg instalados, dois comandos sobem o estúdio completo.',
    code: ['pip install -r requirements.txt', 'python main.py'],
  },
  {
    icon: Rocket,
    title: 'Windows — abrir sem compilar',
    desc: 'Duplo clique no script abaixo: ele prepara o ambiente (inclusive baixa o Python se faltar) e abre o editor na hora.',
    code: ['installer\\ABRIR_AGORA.bat'],
  },
  {
    icon: HardDrive,
    title: 'Windows — instalador ou portátil',
    desc: 'Gera o instalador clássico ou uma pasta portátil para levar no pendrive.',
    code: ['installer\\CRIAR_INSTALADOR.bat  →  VortexCutStudio_Setup.exe', 'installer\\CRIAR_PORTAVEL.bat  →  VortexCutStudio-Portatil\\'],
  },
  {
    icon: Monitor,
    title: 'macOS — .app e .dmg',
    desc: 'Um script constrói o ambiente virtual, compila com PyInstaller e empacota o app.',
    code: ['bash installer/build_macos.sh  →  VortexCutStudio.app + .dmg'],
  },
] as const

function DesktopInstall() {
  return (
    <section id="instalacao" className="relative z-10 mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
      <motion.div {...fadeUp} className="text-center">
        <p className="vc-kicker text-xs font-bold uppercase">Instalação</p>
        <SplitReveal
          className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl"
          parts={[['Do código ao .exe '], ['em três comandos', true]]}
        />
        <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
          Sem loja de aplicativos, sem cadastro: escolha o caminho do seu sistema abaixo.
        </p>
      </motion.div>

      <div className="mt-10 grid gap-4 md:grid-cols-2">
        {INSTALL_STEPS.map((s, i) => (
          <motion.div
            key={s.title}
            {...fadeUp}
            transition={{ ...fadeUp.transition, delay: (i % 2) * 0.07 }}
          >
            <SpotCard className="flex h-full flex-col p-5">
              <div className="flex items-center gap-3">
                <span className="vc-chip">
                  <s.icon size={20} />
                </span>
                <h3 className="text-base font-bold">{s.title}</h3>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{s.desc}</p>
              <pre className="mt-4 flex-1 space-y-1 overflow-x-auto rounded-xl border border-[var(--vc-card-border)] bg-black/25 p-3.5 font-mono text-[12px] leading-relaxed text-cyan-200 dark:bg-black/40">
                {s.code.map(line => (
                  <code key={line} className="block whitespace-pre">{line}</code>
                ))}
              </pre>
            </SpotCard>
          </motion.div>
        ))}
      </div>

      <motion.p {...fadeUp} className="mx-auto mt-6 max-w-2xl text-center text-sm text-muted-foreground">
        Antes de tudo, rode <code className="rounded-md bg-foreground/5 px-1.5 py-0.5 font-mono text-[12px] text-foreground">python verificar_ambiente.py</code> — ele
        confere Python, FFmpeg e dependências e aponta exatamente o que falta.
      </motion.p>
    </section>
  )
}

/* ---------- final CTA ---------- */
function DesktopCTA() {
  return (
    <section className="relative z-10 mx-auto max-w-6xl px-4 py-16">
      <motion.div
        {...fadeUp}
        className="relative overflow-hidden rounded-3xl border border-[var(--vc-card-border-strong)] bg-gradient-to-br from-violet-600 via-indigo-600 to-cyan-500 px-6 py-14 text-center text-white shadow-[0_30px_80px_-30px_rgba(139,92,246,0.6)] sm:px-12"
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.2),transparent_45%)]" />
        <SplitReveal
          className="relative text-3xl font-extrabold tracking-tight text-white sm:text-4xl"
          parts={[['Sem nuvem. Sem marca d\u2019água. Para sempre.']]}
        />
        <p className="relative mx-auto mt-3 max-w-xl text-white/85">
          Comece agora no navegador ou prepare a versão desktop — o estúdio é o mesmo, e a sua
          timeline também.
        </p>
        <div className="relative mt-7 flex flex-wrap items-center justify-center gap-3.5">
          <Link
            href="/editor"
            className="flex h-12 items-center gap-2 rounded-xl bg-white px-7 text-[15px] font-bold text-violet-700 shadow-xl transition-transform hover:scale-[1.03] hover:-translate-y-0.5"
          >
            <Rocket size={18} />
            Abrir Editor Agora
            <ArrowRight size={17} className="ml-1" />
          </Link>
          <Link
            href="/"
            className="flex h-12 items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-7 text-[15px] font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20"
          >
            Voltar à página inicial
          </Link>
        </div>
        <div className="relative mt-7 flex flex-wrap items-center justify-center gap-2">
          {['Até 4K no desktop', 'IA VortexAI inclusa', 'Sem assinatura', 'Seus arquivos ficam com você'].map(t => (
            <span
              key={t}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-sm ring-1 ring-white/25"
            >
              <CheckCircle2 size={13} />
              {t}
            </span>
          ))}
        </div>
      </motion.div>
    </section>
  )
}

/* ---------- footer ---------- */
function DesktopFooter() {
  return (
    <footer className="vc-footer relative z-10 mt-auto px-4 pb-8 pt-2">
      <div className="mx-auto max-w-6xl">
        <div className="vc-glass rounded-3xl px-6 py-8 sm:px-10">
          <div className="grid gap-8 md:grid-cols-[1.5fr_1fr_1fr]">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 via-indigo-500 to-cyan-400 shadow-md">
                  <span className="ml-0.5 block h-0 w-0 border-y-[7px] border-y-transparent border-l-[11px] border-l-white" />
                </span>
                <VortexWordmark name="VortexCut Studio" className="text-[15px]" />
                <span className="rounded-md border border-[var(--vc-card-border)] bg-[var(--vc-card-bg)] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-muted-foreground">
                  desktop
                </span>
              </div>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
                A versão nativa do estúdio: Python + PySide6 + FFmpeg real, com o painel de IA
                rodando na sua máquina — offline, privado e sem marca d&apos;água.
              </p>
              <p className="mt-3 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--vc-live)]">
                <CheckCircle2 size={12} /> {APP_VERSION} · offline e privado
              </p>
            </div>
            <nav aria-label="Estúdio">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Estúdio</p>
              <ul className="mt-3 space-y-2.5 text-sm">
                <li><Link className="vc-footer-link" href="/">Página inicial</Link></li>
                <li><Link className="vc-footer-link" href="/editor">Abrir o editor</Link></li>
                <li><Link className="vc-footer-link" href="/#comparativo">Comparativo com CapCut</Link></li>
                <li><Link className="vc-footer-link" href="/#faq">Perguntas frequentes</Link></li>
              </ul>
            </nav>
            <nav aria-label="Desktop">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Desktop</p>
              <ul className="mt-3 space-y-2.5 text-sm">
                <li><a className="vc-footer-link" href="#ia">Edição IA</a></li>
                <li><a className="vc-footer-link" href="#motor">Motor nativo</a></li>
                <li><a className="vc-footer-link" href="#escolha">Navegador ou desktop</a></li>
                <li><a className="vc-footer-link" href="#instalacao">Instalação</a></li>
              </ul>
            </nav>
          </div>
          <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-[var(--vc-card-border)] pt-5 text-xs text-muted-foreground sm:flex-row">
            <p>© 2026 VortexCut Studio · IA VortexAI</p>
            <p className="flex items-center gap-1.5">
              Feito para criadores <Sparkles size={12} className="text-violet-500 dark:text-violet-400" /> roda na sua máquina
            </p>
          </div>
        </div>
      </div>
    </footer>
  )
}

/* ---------- page ---------- */
export default function DesktopPage() {
  // smooth in-page scrolling while this page is mounted (restored on unmount)
  useEffect(() => {
    const root = document.documentElement
    root.style.scrollBehavior = 'smooth'
    return () => { root.style.scrollBehavior = '' }
  }, [])

  return (
    <ThemeProvider>
      <ScrollProgress />
      <div className="vc-noise" aria-hidden />
      <TrailLayer />
      <div className="vc-landing flex flex-col">
        <DesktopNav />
        <main>
          <DesktopHero />
          <DesktopStats />
          <DesktopAI />
          <DesktopMotor />
          <BrowserVsDesktop />
          <DesktopInstall />
          <DesktopCTA />
        </main>
        <DesktopFooter />
      </div>
    </ThemeProvider>
  )
}
