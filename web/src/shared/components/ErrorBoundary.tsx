import React from 'react'
import { RefreshCw } from 'lucide-react'

type Props = {
  children: React.ReactNode
  resetKey?: string
}

type State = {
  hasError: boolean
  message: string
}

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false, message: '' }

  static getDerivedStateFromError(error: unknown): State {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Something went wrong while rendering this view.',
    }
  }

  componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' })
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' })
  }

  render() {
    if (!this.state.hasError) return this.props.children

    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-5 text-center">
        <div className="rounded-2xl border border-line bg-paper p-6 shadow-xs">
          <p className="font-mono text-[10px] font-medium tracking-[0.14em] text-mute uppercase">
            Display recovery
          </p>
          <h2 className="mt-2 text-lg font-semibold tracking-tight text-ink">
            This view hit an unexpected error
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-mute">
            {this.state.message}
          </p>
          <div className="mt-5 flex items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-1.5 rounded-full bg-ink px-4 py-2 text-xs font-medium text-paper transition-opacity hover:opacity-90"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry view
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-full border border-line bg-paper px-4 py-2 text-xs font-medium text-ink transition-colors hover:border-ink"
            >
              Reload app
            </button>
          </div>
        </div>
      </div>
    )
  }
}
