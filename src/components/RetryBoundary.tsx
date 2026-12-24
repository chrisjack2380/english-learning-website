import {
  Component,
  lazy,
  Suspense,
  useMemo,
  type ReactNode,
  type ComponentType,
  type ComponentProps,
} from 'react';

type Props = {
  label: string;
  onExit: () => void;
  fallback?: ReactNode;
  children: (attempt: number) => ReactNode;
};

// Keep the rest of the app mounted if a lazy route or renderer fails. Each
// attempt creates a fresh lazy component instead of reusing a rejected promise.
export class RetryBoundary extends Component<Props, { failed: boolean; attempt: number }> {
  state = { failed: false, attempt: 0 };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    const { label, onExit, fallback, children } = this.props;
    if (!this.state.failed) return children(this.state.attempt);
    return (
      <section className="card">
        <p role="alert">{label}暂时无法加载。请检查网络后重试，或返回继续其他学习。</p>
        <div className="row wrap">
          <button
            className="button primary"
            onClick={() => this.setState((s) => ({ failed: false, attempt: s.attempt + 1 }))}
          >
            重试加载{label}
          </button>
          <button className="button ghost" onClick={onExit}>
            返回学习空间
          </button>
        </div>
        {fallback}
      </section>
    );
  }
}

// Keep the lazy component identity stable across progress saves. A failed
// import gets a new promise only when the learner explicitly retries.
export function deferredPage<T extends ComponentType<any>>(
  label: string,
  load: () => Promise<{ default: T }>,
) {
  function Content({ attempt, page }: { attempt: number; page: ComponentProps<T> }) {
    const View = useMemo(() => lazy(load), [attempt]);
    return (
      <Suspense fallback={<p role="status">正在加载{label}…</p>}>
        <View {...page} />
      </Suspense>
    );
  }
  return function DeferredPage({
    returnHome,
    ...props
  }: ComponentProps<T> & { returnHome: () => void }) {
    return (
      <RetryBoundary label={label} onExit={returnHome}>
        {(attempt) => <Content attempt={attempt} page={props as ComponentProps<T>} />}
      </RetryBoundary>
    );
  };
}
