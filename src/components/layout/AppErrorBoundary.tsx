// Keeps a failure from leaving a blank page. After a new deploy, a page opened earlier can
// ask for script files that no longer exist; reloading once fetches the new build.
import { Component, type ReactNode } from 'react';

const RELOAD_KEY = 'port-nexus.reloaded-after-error';

/** True when a script file could not be loaded (usually a page from before the last deploy). */
const isLoadError = (e: unknown) =>
  /dynamically imported module|Importing a module script failed|error loading dynamically imported|Failed to fetch|ChunkLoadError|Unable to preload/i.test(
    String((e as Error)?.message ?? e),
  );

/** Reloads the page once per tab; false if it was already tried. */
export function reloadOnce() {
  try {
    if (sessionStorage.getItem(RELOAD_KEY)) return false;
    sessionStorage.setItem(RELOAD_KEY, '1');
  } catch {
    return false;
  }
  window.location.reload();
  return true;
}

/** Clears the reload marker once the app has loaded, so a later deploy can reload again. */
export function markLoaded() {
  try {
    sessionStorage.removeItem(RELOAD_KEY);
  } catch {
    /* storage unavailable */
  }
}

export class AppErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state = { error: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown) {
    console.error(error);
    if (isLoadError(error)) reloadOnce();
  }

  render() {
    if (!this.state.error) return this.props.children;
    const load = isLoadError(this.state.error);
    return (
      <div className="grid h-full place-items-center p-6">
        <div className="max-w-md rounded-[10px] border border-ink-200 bg-surface p-6 text-center">
          <h1 className="text-lg font-bold text-heading">{load ? 'Port Nexus has been updated' : 'Something went wrong'}</h1>
          <p className="mt-2 text-sm text-ink-700">
            {load
              ? 'This page was opened before the latest update. Reload to get the new version.'
              : 'Port Nexus could not open. Reload the page; if this keeps happening, reset the demo data in this browser.'}
          </p>
          <p className="mt-2 break-words font-mono text-[11px] text-ink-500">{String((this.state.error as Error)?.message ?? this.state.error)}</p>
          <div className="mt-4 flex justify-center gap-2">
            <button type="button" className="rounded-md bg-navy-800 px-4 py-2 text-sm font-semibold text-white" onClick={() => window.location.reload()}>
              Reload
            </button>
            {!load && (
              <button
                type="button"
                className="rounded-md border border-ink-200 px-4 py-2 text-sm font-semibold text-ink-700"
                onClick={() => {
                  if (!window.confirm('Reset the demo data saved in this browser? Your edits here will be lost.')) return;
                  try {
                    localStorage.removeItem('port-nexus.demo.v1');
                    sessionStorage.removeItem('port-nexus.view-as');
                  } catch {
                    /* storage unavailable */
                  }
                  window.location.reload();
                }}
              >
                Reset demo data
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }
}
