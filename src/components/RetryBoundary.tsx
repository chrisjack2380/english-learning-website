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

// Some engines keep a failed module URL in the document's module map.
// Use a fresh URL only on a later attempt. Reuse the successful module
// when the learner closes the dialog or navigates away and back.
export function retryableImport<T>(path: string, load: () => Promise<T>) {
  let cached: Promise<T> | undefined;
  let failures = 0;
  async function retry() {
    const name = path.split('/').at(-1)!;
    const file = import.meta.env.DEV
      ? 'src/' + path + '.tsx'
      : document.querySelector<HTMLMetaElement>('meta[name="chunk-' + name + '"]')?.content;
    if (
      !file ||
      (import.meta.env.PROD && !new RegExp('^assets/' + name + '-[\\w-]+\\.js$').test(file))
    )
      return load();
    const url = new URL(import.meta.env.BASE_URL + file, location.origin);
    url.searchParams.set('retry', String(failures));
    return import(/* @vite-ignore */ url.href) as Promise<T>;
  }
  return () => {
    cached ??= (failures ? retry() : load()).catch((error) => {
      cached = undefined;
      // Vite handles failed CSS preloads itself on the next normal import.
      if (!String(error).includes('Unable to preload CSS')) failures++;
      throw error;
    });
    return cached;
  };
}

// Keep the lazy component identity stable across progress saves.
export function deferredPage<K extends string, M extends Record<K, ComponentType<any>>>(
  label: string,
  path: string,
  load: () => Promise<M>,
  key: K,
) {
  type T = M[K];
  const get = retryableImport(path, load);
  function Content({ attempt, page }: { attempt: number; page: ComponentProps<T> }) {
    const View = useMemo(() => lazy(async () => ({ default: (await get())[key] })), [attempt]);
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
