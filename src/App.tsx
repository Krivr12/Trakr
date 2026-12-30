import React, { useCallback, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { countDirty, db, newId, saveLocal } from './lib/db';
import { syncNow, SyncError, type CloudConfig } from './lib/sync';

/** Catches render errors so a bad component never blanks the whole app. */
export class TrakrErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return <pre style={{ padding: 16 }}>Trakr crashed: {this.state.error.message}</pre>;
    }
    return this.props.children;
  }
}

// TODO: replace this placeholder shell with the real UI ported from the prototype
// (see Design.md). The data + sync layer below is the real foundation.
export default function App(props: CloudConfig) {
  const [status, setStatus] = useState('Local only');
  const [busy, setBusy] = useState(false);
  const [sql, setSql] = useState<string | null>(null);
  const [dirty, setDirty] = useState(0);

  const txs = useLiveQuery(() => db.transactions.filter((t) => !t.deleted_at).toArray(), []);

  const refreshDirty = useCallback(() => void countDirty().then(setDirty), []);
  useEffect(refreshDirty, [txs, refreshDirty]);

  async function addTestExpense() {
    let source = await db.sources.filter((s) => !s.deleted_at).first();
    if (!source) {
      source = await saveLocal('sources', { id: newId(), name: 'Cash', balance: 0 });
    }
    await saveLocal('transactions', {
      id: newId(),
      source_id: source.id,
      label: 'Test expense',
      amount: -50,
    });
  }

  async function onSync() {
    setBusy(true);
    setSql(null);
    try {
      const r = await syncNow(props);
      setStatus(
        `Synced: ${r.pushed} pushed, ${r.pulled} pulled${r.createdSchema ? ' (tables created)' : ''}`,
      );
    } catch (e) {
      if (e instanceof SyncError) {
        setStatus(`${e.code}: ${e.message}`);
        if (e.sql) setSql(e.sql);
      } else {
        setStatus(`Error: ${String(e)}`);
      }
    } finally {
      setBusy(false);
      refreshDirty();
    }
  }

  return (
    <main style={{ maxWidth: 430, margin: '0 auto', padding: 16, fontFamily: 'Inter, sans-serif' }}>
      <h1>Trakr</h1>
      <p>
        {txs?.length ?? 0} transactions stored locally · {dirty} unsynced
      </p>
      <button onClick={() => void addTestExpense()}>Add test expense</button>{' '}
      <button onClick={() => void onSync()} disabled={busy}>
        {busy ? 'Syncing…' : 'Sync'}
      </button>
      <p role="status">{status}</p>
      {sql && (
        <section>
          <p>
            Open the Supabase SQL editor, paste this, run it, then press Sync again.{' '}
            <button onClick={() => void navigator.clipboard.writeText(sql)}>Copy SQL</button>
          </p>
          <textarea readOnly value={sql} style={{ width: '100%', height: 160 }} />
        </section>
      )}
    </main>
  );
}
