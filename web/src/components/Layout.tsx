import { useEffect, useRef, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import { BrandMark } from './BrandMark'
import { buttonClass } from './buttonClass'
import './Layout.css'

export const MAIN_ID = 'main'
export const HONESTY_NOTE = 'These results describe the negotiations that were run. They do not say which AI is stronger.'

const NAV_ITEMS = [
  { to: '/', label: 'Home', end: true },
  { to: '/experiments', label: 'Experiments', end: false },
  { to: '/settings', label: 'Settings', end: false },
] as const

/** Moves focus to the main region after client-side navigation (not on first load). */
function useFocusMainOnRouteChange() {
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const isFirstRender = useRef(true)
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    mainRef.current?.focus()
  }, [pathname])
  return mainRef
}

export function Layout({ children }: { children: ReactNode }) {
  const mainRef = useFocusMainOnRouteChange()
  return (
    <div className="shell">
      <a className="skip-link" href={`#${MAIN_ID}`}>Skip to content</a>
      <header className="shell__header">
        <div className="shell__bar">
          <Link to="/" className="brand">
            <BrandMark />
            <span className="brand__name">Handshake</span>
          </Link>
          <nav className="shell__nav" aria-label="Main">
            <ul className="nav-list">
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink to={item.to} end={item.end} className="nav-link">
                    <span className="nav-link__text">{item.label}</span>
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <NavLink to="/new" className={buttonClass('primary', 'sm', 'shell__cta')}>New experiment</NavLink>
        </div>
      </header>
      <main id={MAIN_ID} ref={mainRef} tabIndex={-1} className="shell__main">
        {children}
      </main>
      <footer className="shell__footer">
        <div className="shell__footer-inner">
          <p>{HONESTY_NOTE}</p>
          <p className="shell__footer-quiet">Runs on this computer only. Your API key stays in the .env file.</p>
        </div>
      </footer>
    </div>
  )
}
