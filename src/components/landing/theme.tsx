'use client'

// VortexCut Studio — landing theme system (day / night mode)
// Uses useSyncExternalStore with localStorage as the external store,
// so any tab change and the persisted preference stay in sync.
import { useEffect, useSyncExternalStore } from 'react'
import { Moon, Sun } from 'lucide-react'

export type Theme = 'dark' | 'light'

const EVENT = 'vc-theme-change'
const STORAGE_KEY = 'vc-theme'

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange)
  window.addEventListener('storage', onChange)
  return () => {
    window.removeEventListener(EVENT, onChange)
    window.removeEventListener('storage', onChange)
  }
}

function readTheme(): Theme {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

function getServerTheme(): Theme {
  return 'dark'
}

function persistTheme(theme: Theme) {
  try {
    localStorage.setItem(STORAGE_KEY, theme)
  } catch {}
  document.documentElement.classList.toggle('dark', theme === 'dark')
  window.dispatchEvent(new Event(EVENT))
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, readTheme, getServerTheme)
}

/** Keeps the `.dark` class on <html> in sync (backup for cross-tab changes). */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useTheme()
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])
  return <>{children}</>
}

/** Animated pill toggle between night and day mode. */
export function ThemeToggle() {
  const theme = useTheme()
  const dark = theme === 'dark'

  return (
    <button
      onClick={() => persistTheme(dark ? 'light' : 'dark')}
      aria-label={dark ? 'Ativar modo diurno' : 'Ativar modo noturno'}
      title={dark ? 'Modo diurno' : 'Modo noturno'}
      className="vc-theme-toggle group relative flex h-9 w-[68px] shrink-0 items-center rounded-full transition-colors"
    >
      <span
        aria-hidden
        className="vc-theme-thumb absolute top-1 flex h-7 w-7 items-center justify-center rounded-full shadow-md transition-all duration-500 ease-[cubic-bezier(.6,1.6,.4,1)]"
        style={{ left: dark ? 4 : 34 }}
      >
        <Sun
          size={15}
          className={`absolute transition-all duration-300 ${dark ? 'rotate-90 scale-0 opacity-0' : 'rotate-0 scale-100 opacity-100'}`}
        />
        <Moon
          size={15}
          className={`absolute transition-all duration-300 ${dark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-0 opacity-0'}`}
        />
      </span>
      <span className="pointer-events-none absolute inset-0 flex items-center justify-between px-2">
        <Sun size={13} className={`ml-[3px] transition-opacity ${dark ? 'opacity-40' : 'opacity-0'}`} />
        <Moon size={13} className={`mr-[3px] transition-opacity ${dark ? 'opacity-0' : 'opacity-40'}`} />
      </span>
    </button>
  )
}
