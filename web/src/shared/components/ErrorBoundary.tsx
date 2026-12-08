import React from 'react'
import { RefreshCw } from 'lucide-react'

import { TrenchMark } from './Logos'

type Props = {
  children: React.ReactNode
  resetKey?: string
  dark?: boolean
}

type State = {
  hasError: boolean
}

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false })
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false })
  }

  render() {
    if (!this.state.hasError) return this.props.children

    const dark = Boolean(this.props.dark)

    return (
      <div
        className={`flex min-h-[calc(100dvh-56px)] w-full flex-col items-center justify-center px-6 py-12 text-center ${
          dark ? 'bg-[#07080c] text-[#f2f4f8]' : 'bg-paper text-ink'
        }`}
      >
        <div className="flex w-full max-w-[320px] flex-col items-center">
          <div
            className={`grid h-12 w-12 place-items-center rounded-2xl border ${
              dark
                ? 'border-white/[0.1] bg-[#12151e] text-[#f2f4f8]'
                : 'border-line bg-wash/70 text-ink'
            }`}
          >
            <TrenchMark className="h-6 w-6" />
          </div>

          <h2
            className={`mt-5 text-[19px] leading-snug font-semibold tracking-[-0.02em] ${
              dark ? 'text-[#f2f4f8]' : 'text-ink'
            }`}
          >
            Problem reaching TrenchFun
          </h2>

          <p
            className={`mt-2 text-[13.5px] leading-relaxed ${
              dark ? 'text-[#8a93a6]' : 'text-mute'
            }`}
          >
            Connection was interrupted. Refresh to try again.
          </p>

          <div className="mt-6 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-full px-5 text-[13px] font-semibold transition-all active:scale-[0.98] ${
                dark
                  ? 'bg-[#2fe3a0] text-[#0a0a0a] hover:bg-[#24d492]'
                  : 'bg-ink text-paper hover:opacity-90'
              }`}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={this.handleReset}
              className={`inline-flex h-9 items-center justify-center rounded-full border px-4 text-[13px] font-medium transition-colors ${
                dark
                  ? 'border-white/[0.12] bg-[#12151e] text-[#d5dce8] hover:border-white/25 hover:text-white'
                  : 'border-line bg-paper text-mute hover:border-ink/40 hover:text-ink'
              }`}
            >
              Try again
            </button>
          </div>
        </div>
      </div>
    )
  }
}
