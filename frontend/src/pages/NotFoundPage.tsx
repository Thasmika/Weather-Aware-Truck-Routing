import { ArrowRight } from 'lucide-react'
import { NavBar } from '../features/nav/NavBar'
import { PageLink } from '../lib/PageLink'

/** Shown for any address the app does not have, such as a mistyped link. */
export default function NotFoundPage() {
  return (
    <div className="min-h-full bg-wash">
      <NavBar />
      <main className="px-5 py-16 sm:px-10 lg:py-24">
        <p className="font-bold text-brand">404</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Page not found</h1>
        <p className="mt-2 max-w-[60ch] text-pretty text-muted">
          There is no page at this address. Check the link, or start again from the home page.
        </p>
        <PageLink
          to="/"
          className="mt-6 inline-flex h-11 items-center gap-2 rounded-md bg-brand px-5 font-bold text-white hover:bg-brand-hover"
        >
          Go to the home page
          <ArrowRight size={18} strokeWidth={2.5} aria-hidden />
        </PageLink>
      </main>
    </div>
  )
}
