// In-memory workshop desk. A write tool only records a pending request.
// Seats change only when the visitor confirms that request on the site.

export type Session = {
  id: string;
  title: string;
  startsAt: string;
  seats: number;
  reserved: { id: string; name: string }[];
};

export type PendingKind = 'reserve' | 'cancel';

export type Pending = {
  id: string;
  kind: PendingKind;
  sessionId: string;
  name: string;
  status: 'pending' | 'confirmed' | 'rejected';
  createdAt: string;
  note: string;
};

export type DeskState = {
  sessions: Session[];
  pending: Pending[];
};

const SEED: Session[] = [
  {
    id: 'clay-evening',
    title: 'Evening clay wheel',
    startsAt: '2026-12-29 19:00',
    seats: 6,
    reserved: [{ id: 'r-seed-1', name: 'Lin' }],
  },
  {
    id: 'print-saturday',
    title: 'Saturday letterpress',
    startsAt: '2027-01-02 10:00',
    seats: 4,
    reserved: [],
  },
  {
    id: 'repair-cafe',
    title: 'Sunday repair cafe',
    startsAt: '2027-01-03 14:00',
    seats: 8,
    reserved: [{ id: 'r-seed-2', name: 'Chen' }],
  },
];

function cloneSessions(): Session[] {
  return SEED.map((session) => ({
    ...session,
    reserved: session.reserved.map((item) => ({ ...item })),
  }));
}

export class WorkshopDesk {
  private sessions = cloneSessions();
  private pending: Pending[] = [];
  private nextPending = 1;
  private nextReservation = 1;

  snapshot(): DeskState {
    return {
      sessions: this.sessions.map((session) => ({
        ...session,
        reserved: session.reserved.map((item) => ({ ...item })),
      })),
      pending: this.pending.map((item) => ({ ...item })),
    };
  }

  listSessions(query?: string): Array<Session & { seatsLeft: number }> {
    const needle = query?.trim().toLowerCase();
    return this.snapshot().sessions
      .filter((session) => !needle || session.title.toLowerCase().includes(needle) || session.id.includes(needle))
      .map((session) => ({ ...session, seatsLeft: session.seats - session.reserved.length }));
  }

  getSession(id: string): (Session & { seatsLeft: number }) | undefined {
    const session = this.snapshot().sessions.find((item) => item.id === id);
    if (!session) return undefined;
    return { ...session, seatsLeft: session.seats - session.reserved.length };
  }

  requestReservation(sessionId: string, name: string): Pending {
    const session = this.sessions.find((item) => item.id === sessionId);
    if (!session) throw new Error(`No workshop has the id ${sessionId}.`);
    const clean = cleanName(name);
    if (session.reserved.some((item) => item.name.toLowerCase() === clean.toLowerCase())) {
      throw new Error(`${clean} already has a seat in ${session.title}.`);
    }
    if (session.reserved.length >= session.seats) {
      throw new Error(`${session.title} has no seats left.`);
    }
    this.rejectDuplicatePending('reserve', session, clean);
    return this.addPending('reserve', session, clean, `Reserve one seat in ${session.title} for ${clean}.`);
  }

  requestCancellation(sessionId: string, name: string): Pending {
    const session = this.sessions.find((item) => item.id === sessionId);
    if (!session) throw new Error(`No workshop has the id ${sessionId}.`);
    const clean = cleanName(name);
    if (!session.reserved.some((item) => item.name.toLowerCase() === clean.toLowerCase())) {
      throw new Error(`${clean} has no seat in ${session.title}.`);
    }
    this.rejectDuplicatePending('cancel', session, clean);
    return this.addPending('cancel', session, clean, `Cancel ${clean}'s seat in ${session.title}.`);
  }

  confirm(id: string): Pending {
    const pending = this.pending.find((item) => item.id === id);
    if (!pending) throw new Error(`No pending request has the id ${id}.`);
    if (pending.status !== 'pending') throw new Error(`Request ${id} is already ${pending.status}.`);
    const session = this.sessions.find((item) => item.id === pending.sessionId);
    if (!session) throw new Error(`No workshop has the id ${pending.sessionId}.`);

    if (pending.kind === 'reserve') {
      if (session.reserved.some((item) => item.name.toLowerCase() === pending.name.toLowerCase())) {
        throw new Error(`${pending.name} already has a seat in ${session.title}.`);
      }
      if (session.reserved.length >= session.seats) {
        throw new Error(`${session.title} has no seats left.`);
      }
      session.reserved.push({ id: `r-${this.nextReservation++}`, name: pending.name });
    } else {
      const index = session.reserved.findIndex((item) => item.name.toLowerCase() === pending.name.toLowerCase());
      if (index < 0) throw new Error(`${pending.name} has no seat in ${session.title}.`);
      session.reserved.splice(index, 1);
    }
    pending.status = 'confirmed';
    return { ...pending };
  }

  reject(id: string): Pending {
    const pending = this.pending.find((item) => item.id === id);
    if (!pending) throw new Error(`No pending request has the id ${id}.`);
    if (pending.status !== 'pending') throw new Error(`Request ${id} is already ${pending.status}.`);
    pending.status = 'rejected';
    return { ...pending };
  }

  private rejectDuplicatePending(kind: PendingKind, session: Session, name: string): void {
    const duplicate = this.pending.some((item) =>
      item.status === 'pending'
      && item.kind === kind
      && item.sessionId === session.id
      && item.name.toLowerCase() === name.toLowerCase(),
    );
    if (duplicate) {
      const action = kind === 'reserve' ? 'reservation' : 'cancellation';
      throw new Error(`${name} already has a pending ${action} for ${session.title}.`);
    }
  }

  private addPending(kind: PendingKind, session: Session, name: string, note: string): Pending {
    const pending: Pending = {
      id: `p-${this.nextPending++}`,
      kind,
      sessionId: session.id,
      name,
      status: 'pending',
      createdAt: new Date().toISOString(),
      note,
    };
    this.pending.push(pending);
    return { ...pending };
  }
}

function cleanName(name: string): string {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (clean.length < 1 || clean.length > 40) {
    throw new Error('A name must be between 1 and 40 characters.');
  }
  return clean;
}

export const desk = new WorkshopDesk();
