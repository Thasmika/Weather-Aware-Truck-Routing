import { Component, type ReactNode } from 'react'

/**
 * Catches a crash anywhere in the app and shows a way out, instead of a blank page.
 * The link reloads the page fully, so the app starts again from a clean state.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    console.error(error)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main role="alert" className="min-h-full bg-wash px-5 py-16 sm:px-10 lg:py-24">
        <h1 className="text-3xl font-extrabold tracking-tight">Something went wrong</h1>
        <p className="mt-2 max-w-[60ch] text-pretty text-muted">
          This page hit a problem and could not be shown. Your saved trips are still in this
          browser.
        </p>
        <a
          href="/"
          className="mt-6 inline-flex h-11 items-center rounded-md bg-brand px-5 font-bold text-white hover:bg-brand-hover"
        >
          Go to the home page
        </a>
      </main>
    )
  }
}
