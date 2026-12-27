import { useCallback, useEffect, useState } from 'react';
import { AiChatPanel, ConnectButton } from '@tensorpass/aiconnect-react';
import { approval, guards, SYSTEM } from './policy.ts';

type Session = {
  id: string;
  title: string;
  startsAt: string;
  seats: number;
  reserved: { id: string; name: string }[];
};

type Pending = {
  id: string;
  kind: 'reserve' | 'cancel';
  sessionId: string;
  name: string;
  status: 'pending' | 'confirmed' | 'rejected';
  note: string;
};

type DeskState = {
  sessions: Session[];
  pending: Pending[];
};

export function App() {
  const [state, setState] = useState<DeskState | null>(null);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    const response = await fetch('/api/state');
    if (!response.ok) throw new Error('The desk could not be loaded.');
    setState(await response.json() as DeskState);
  }, []);

  useEffect(() => {
    void refresh().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Load failed.'));
    const timer = window.setInterval(() => {
      void refresh().catch(() => undefined);
    }, 2000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function decide(id: string, action: 'confirm' | 'reject') {
    setError('');
    const response = await fetch(`/api/pending/${encodeURIComponent(id)}/${action}`, { method: 'POST' });
    const body = await response.json() as { error?: string; state?: DeskState };
    if (!response.ok) {
      setError(body.error ?? 'The request could not be settled.');
      return;
    }
    if (body.state) setState(body.state);
  }

  const open = state?.pending.filter((item) => item.status === 'pending') ?? [];

  return (
    <div className="page">
      <header>
        <p className="eyebrow">AI Connect demo</p>
        <h1>Workshop Desk</h1>
        <p className="lead">
          Ask the chat about the schedule. A reservation or a cancellation stays pending until you confirm it here.
          The chat runs on your own AI account through AI Connect.
        </p>
      </header>

      {error ? <p role="alert" className="error">{error}</p> : null}

      <section>
        <h2>Workshops</h2>
        <ul className="sessions">
          {state?.sessions.map((session) => (
            <li key={session.id}>
              <strong>{session.title}</strong>
              <span>{session.startsAt}</span>
              <span>{session.seats - session.reserved.length} of {session.seats} seats left</span>
              <span className="muted">
                {session.reserved.length === 0 ? 'No reservations' : session.reserved.map((item) => item.name).join(', ')}
              </span>
              <code>{session.id}</code>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Waiting for you</h2>
        {open.length === 0 ? <p className="muted">No pending reservation or cancellation.</p> : (
          <ul className="pending">
            {open.map((item) => (
              <li key={item.id}>
                <p>{item.note}</p>
                <div className="actions">
                  <button type="button" onClick={() => void decide(item.id, 'confirm')}>Confirm</button>
                  <button type="button" className="ghost" onClick={() => void decide(item.id, 'reject')}>Reject</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConnectButton />

      <AiChatPanel
        mcp="/api/mcp"
        system={SYSTEM}
        guards={guards}
        approval={approval}
        title="Workshop desk"
        suggestions={['Which workshops still have seats?', 'Reserve a seat in Saturday letterpress for Mei']}
        toolLabels={{
          list_sessions: 'Listing workshops',
          get_session: 'Reading a workshop',
          request_reservation: 'Requesting a reservation',
          request_cancellation: 'Requesting a cancellation',
        }}
      />
    </div>
  );
}
