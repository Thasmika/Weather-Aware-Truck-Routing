import { ArrowRight, Truck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { PageLink, usePath } from '../../lib/PageLink'

const SECTIONS = [
  { to: '/#steps', name: 'Steps' },
  { to: '/#how-it-works', name: 'How it works' },
]

/** True once the page has scrolled away from the top. */
function useScrolled() {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8)
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])
  return scrolled
}

/**
 * The bar at the top of every page. `sticky` pins it to the window; the page then needs `pt-14`.
 * `wide` spans the whole window, to line up with a full-width layout such as the planner.
 */
export function NavBar({ sticky = false, wide = false }: { sticky?: boolean; wide?: boolean }) {
  const home = usePath().replace(/\/$/, '') === ''
  const scrolled = useScrolled()

  return (
    <header
      className={`z-30 bg-brand text-white transition-shadow duration-300 ${
        sticky ? 'fixed inset-x-0 top-0' : ''
      } ${sticky && scrolled ? 'shadow-[0_6px_20px_rgb(6_63_76/0.35)]' : ''}`}
    >
      <nav
        aria-label="Main"
        className={`mx-auto flex h-14 items-center gap-6 px-5 ${wide ? '' : 'max-w-[80rem] sm:px-10'}`}
      >
        <PageLink
          to="/"
          aria-label="Weather-Aware Truck Routing"
          aria-current={home ? 'page' : undefined}
          className="group mr-auto flex items-center gap-2.5 font-extrabold tracking-tight focus-visible:outline-white"
        >
          <span className="grid size-8 place-items-center rounded-md bg-white text-brand transition-transform duration-300 group-hover:-rotate-6">
            <Truck size={18} strokeWidth={2.5} aria-hidden />
          </span>
          {/* The full name is the link's name; phones show it shorter to fit the button. */}
          <span className="text-lg sm:hidden" aria-hidden>
            Truck Routing
          </span>
          <span className="hidden text-lg sm:inline">Weather-Aware Truck Routing</span>
        </PageLink>

        {SECTIONS.map(({ to, name }) => (
          <PageLink
            key={to}
            to={to}
            className="relative hidden py-1 font-semibold text-[#d3e5e9] transition-colors after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:bg-white after:transition-transform hover:text-white hover:after:scale-x-100 focus-visible:outline-white md:block"
          >
            {name}
          </PageLink>
        ))}

        <PageLink
          to="/plan"
          aria-current={home ? undefined : 'page'}
          className="group inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-white px-4 font-bold text-brand transition-colors hover:bg-[#d9ecef] focus-visible:outline-white aria-[current=page]:bg-white/15 aria-[current=page]:text-white"
        >
          Start planning
          <ArrowRight
            size={18}
            strokeWidth={2.5}
            className="transition-transform group-hover:translate-x-0.5"
            aria-hidden
          />
        </PageLink>
      </nav>
    </header>
  )
}
