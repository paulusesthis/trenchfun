import React from 'react'
import { AlertCircle, ChevronDown, RefreshCw } from 'lucide-react'

type Props = {
  children: React.ReactNode
  resetKey?: string
  dark?: boolean
}

type State = {
  hasError: boolean
  message: string
  isChunkError: boolean
}

function detectChunkError(msg: string): boolean {
  return /dynamically imported module|chunk|loading css|failed to fetch/i.test(msg)
}

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false, message: '', isChunkError: false }

  static getDerivedStateFromError(error: unknown): State {
    const raw = error instanceof Error ? error.message : ''
    return {
      hasError: true,
      message: raw,
      isChunkError: detectChunkError(raw),
    }
  }

  componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '', isChunkError: false })
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '', isChunkError: false })
  }

  render() {
    if (!this.state.hasError) return this.props.children

    const dark = Boolean(this.props.dark)
    const description = this.state.isChunkError
      ? 'A newer version of TrenchFun was deployed or part of the app failed to load. Refresh the page to continue.'
      : 'Part of TrenchFun could not be loaded right now. Your paper balance and positions are safe. Refresh the page to try again.'

    return (
      <div
        className={`flex min-h-[calc(100dvh-56px)] w-full flex-col items-center justify-center px-5 py-10 text-center ${
          dark ? 'bg-[#07080c] text-[#f2f4f8]' : 'bg-paper text-ink'
        }`}
      >
        <div
          className={`w-full max-w-[380px] rounded-2xl border px-7 py-9 ${
            dark
              ? 'border-white/[0.08] bg-[#0e1016] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.75)]'
              : 'border-line bg-paper shadow-[0_20px_50px_-24px_rgba(0,0,0,0.14)]'
          }`}
        >
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#f24957]/12 text-[#f24957]">
            <AlertCircle className="h-6 w-6" strokeWidth={2} />
          </div>

          <h2
            className={`mt-5 text-[22px] leading-snug font-semibold tracking-[-0.02em] ${
              dark ? 'text-[#f2f4f8]' : 'text-ink'
            }`}
          >
            Uh-oh, something went wrong
          </h2>

          <p
            className={`mt-2.5 text-[13.5px] leading-relaxed ${
              dark ? 'text-[#8a93a6]' : 'text-mute'
            }`}
          >
            {description}
          </p>

          <button
            type="button"
            onClick={() => window.location.reload()}
            className={`mt-6 flex h-11 w-full items-center justify-center gap-2 rounded-full text-[14px] font-semibold transition-all active:scale-[0.985] ${
              dark
                ? 'bg-[#2fe3a0] text-[#0a0a0a] hover:bg-[#24d492]'
                : 'bg-ink text-paper hover:opacity-92'
            }`}
          >
            <RefreshCw className="h-4 w-4" />
            Refresh Page
          </button>

          <button
            type="button"
            onClick={this.handleReset}
            className={`mt-2.5 inline-flex items-center justify-center rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              dark ? 'text-[#8a93a6] hover:text-[#f2f4f8]' : 'text-mute hover:text-ink'
            }`}
          >
            Try again without reloading
          </button>

          {this.state.message && (
            <details className="mt-5 text-left">
              <summary
                className={`flex cursor-pointer list-none items-center justify-center gap-1 text-[11px] font-medium select-none ${
                  dark ? 'text-[#636c7e] hover:text-[#8a93a6]' : 'text-faint hover:text-mute'
                }`}
              >
                <span>Technical details</span>
                <ChevronDown className="h-3 w-3" />
              </summary>
              <pre
                className={`mt-2 overflow-x-auto rounded-lg border px-3 py-2 font-mono text-[10.5px] leading-relaxed whitespace-pre-wrap break-words ${
                  dark
                    ? 'border-white/[0.06] bg-[#141821] text-[#8a93a6]'
                    : 'border-line bg-wash text-mute'
                }`}
              >
                {this.state.message}
              </pre>
            </details>
          )}
        </div>
      </div>
    )
  }
}
