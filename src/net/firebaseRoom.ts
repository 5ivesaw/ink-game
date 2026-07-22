import { initializeApp, getApps } from 'firebase/app';
import { getAuth, onAuthStateChanged, signInAnonymously, type User } from 'firebase/auth';
import { getDatabase, get, onDisconnect, onValue, ref, remove, runTransaction, set, update, type Unsubscribe } from 'firebase/database';
import type { GameIntent, GameState, HostMode } from '../engine';

export interface LobbyMember { uid: string; name: string; seat: number; ready: boolean; connected: boolean; joinedAt: number }
export interface RoomSnapshot {
  code: string; hostUid: string; hostSessionId: string; status: 'lobby' | 'playing' | 'paused'; maxPlayers: number;
  hostMode: HostMode; locked: boolean; createdAt: number; expiresAt: number; members: Record<string, LobbyMember>; canonical?: GameState;
}
export interface OnlineSession { code: string; uid: string; isHost: boolean; seat: number; service: FirebaseRoomService }

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const firebaseConfigured = (): boolean => Object.values(firebaseConfig).every((value) => typeof value === 'string' && value.length > 3);

const sanitizeName = (name: string) => [...name].filter((character) => character !== '<' && character !== '>' && character.charCodeAt(0) >= 32).join('').trim().slice(0, 24) || 'Unnamed Scribe';
const normalizeCode = (code: string) => code.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 6);
const makeCode = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');

export class FirebaseRoomService {
  private auth = getAuth(getApps()[0] ?? initializeApp(firebaseConfig));
  private db = getDatabase(getApps()[0]!);
  private user?: User;
  private subscriptions: Unsubscribe[] = [];

  async authenticate(): Promise<User> {
    if (this.auth.currentUser) { this.user = this.auth.currentUser; return this.user; }
    const user = await new Promise<User>((resolve, reject) => {
      const unsubscribe = onAuthStateChanged(this.auth, (next) => { if (next) { unsubscribe(); resolve(next); } }, reject);
      void signInAnonymously(this.auth).catch(reject);
    });
    this.user = user; return user;
  }

  async createRoom(name: string, maxPlayers: number, hostMode: HostMode): Promise<OnlineSession> {
    const user = await this.authenticate();
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const code = makeCode(); const roomRef = ref(this.db, `rooms/${code}`); const hostSessionId = crypto.randomUUID();
      const now = Date.now();
      const room: RoomSnapshot = { code, hostUid: user.uid, hostSessionId, status: 'lobby', maxPlayers: Math.max(2, Math.min(6, maxPlayers)), hostMode, locked: false, createdAt: now, expiresAt: now + 1000 * 60 * 60 * 12, members: { [user.uid]: { uid: user.uid, name: sanitizeName(name), seat: 0, ready: true, connected: true, joinedAt: now } } };
      const result = await runTransaction(roomRef, (current) => current == null ? room : undefined, { applyLocally: false });
      if (result.committed) { await this.setupPresence(code, user.uid); return { code, uid: user.uid, isHost: true, seat: 0, service: this }; }
    }
    throw new Error('Could not reserve a unique room code. Try again.');
  }

  async joinRoom(rawCode: string, name: string): Promise<OnlineSession> {
    const code = normalizeCode(rawCode); const user = await this.authenticate(); const roomRef = ref(this.db, `rooms/${code}`);
    const snapshot = await get(roomRef); const current = snapshot.exists() ? snapshot.val() as RoomSnapshot : undefined;
    if (!current || current.locked || current.status !== 'lobby') throw new Error('Room not found, locked, or already started.');
    const existing = current.members?.[user.uid];
    const seats = new Set(Object.values(current.members ?? {}).map((member) => member.seat));
    const assignedSeat = existing?.seat ?? Array.from({ length: current.maxPlayers }, (_, index) => index).find((seat) => !seats.has(seat)) ?? -1;
    if (assignedSeat < 0) throw new Error('Room is full.');
    await set(ref(this.db, `rooms/${code}/members/${user.uid}`), { uid: user.uid, name: sanitizeName(name), seat: assignedSeat, ready: existing?.ready ?? false, connected: true, joinedAt: existing?.joinedAt ?? Date.now() });
    await this.setupPresence(code, user.uid);
    return { code, uid: user.uid, isHost: user.uid === current.hostUid, seat: assignedSeat, service: this };
  }

  private async setupPresence(code: string, uid: string): Promise<void> {
    const connected = ref(this.db, `rooms/${code}/members/${uid}/connected`);
    await onDisconnect(connected).set(false); await set(connected, true);
  }

  listenRoom(code: string, callback: (room?: RoomSnapshot) => void): Unsubscribe {
    const unsubscribe = onValue(ref(this.db, `rooms/${normalizeCode(code)}`), (snapshot) => callback(snapshot.exists() ? snapshot.val() as RoomSnapshot : undefined));
    this.subscriptions.push(unsubscribe); return unsubscribe;
  }

  async setReady(code: string, uid: string, ready: boolean): Promise<void> { await set(ref(this.db, `rooms/${normalizeCode(code)}/members/${uid}/ready`), ready); }
  async setLocked(code: string, uid: string, locked: boolean): Promise<void> {
    const snapshot = await get(ref(this.db, `rooms/${normalizeCode(code)}/hostUid`)); if (snapshot.val() !== uid) throw new Error('Only the room owner can lock the lobby.');
    await set(ref(this.db, `rooms/${normalizeCode(code)}/locked`), locked);
  }
  async startMatch(session: OnlineSession, game: GameState): Promise<void> {
    if (!session.isHost) throw new Error('Only the host can start the match.');
    await update(ref(this.db, `rooms/${session.code}`), { status: 'playing', locked: true, canonical: game });
  }
  async commitState(session: OnlineSession, game: GameState): Promise<void> {
    if (!session.isHost) throw new Error('Only the authoritative host may write canonical state.');
    await set(ref(this.db, `rooms/${session.code}/canonical`), game);
  }
  async submitIntent(session: OnlineSession, intent: GameIntent): Promise<void> {
    await set(ref(this.db, `rooms/${session.code}/intents/${session.uid}/${intent.id}`), { ...intent, submittedAt: Date.now(), uid: session.uid });
  }
  listenIntents(session: OnlineSession, callback: (intent: GameIntent, path: string) => void): Unsubscribe {
    const seen = new Set<string>();
    const unsubscribe = onValue(ref(this.db, `rooms/${session.code}/intents`), (snapshot) => {
      const all = snapshot.val() as Record<string, Record<string, GameIntent>> | null;
      if (!all) return;
      Object.entries(all).forEach(([uid, intents]) => Object.entries(intents).forEach(([id, intent]) => {
        const path = `${uid}/${id}`; if (!seen.has(path)) { seen.add(path); callback(intent, path); }
      }));
    });
    this.subscriptions.push(unsubscribe); return unsubscribe;
  }
  async acknowledgeIntent(session: OnlineSession, path: string): Promise<void> {
    if (session.isHost) await remove(ref(this.db, `rooms/${session.code}/intents/${path}`));
  }
  async endRoom(session: OnlineSession): Promise<void> { if (session.isHost) await remove(ref(this.db, `rooms/${session.code}`)); }
  dispose(): void { this.subscriptions.forEach((unsubscribe) => unsubscribe()); this.subscriptions = []; }
}
