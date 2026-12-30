import React, { createContext, useContext, useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState as Phone } from 'react-native';
import { useStore } from './DataContext';
import { backupBeforeLinking } from '@/services/cms/backup';
import * as cms from '@/services/cms/client';
import { CmsError } from '@/services/cms/client';
import { generateId, type CmsAccount, type PendingChange } from '@/services/store/model';
import { addOlder, applyResponse, linkAccount, localOnly, markTooLong, nextBatch, queueLocalOnly, queueMissingRefs, signOutState, sleepingCounts } from '@/services/store/sync';

/**
 * The CMS account. The phone talks to the CMS only when the person signs in, taps Sync or loads older scripts, and once
 * an hour at most to ask "anything new?" when the app is opened.
 */
interface CmsContextType {
  account: CmsAccount | null;
  /** Changes that are only on this phone. */
  pending: PendingChange[];
  syncing: boolean;
  /** The last sync's outcome, until the next one or until dismissed. */
  message: { text: string; error: boolean } | null;
  clearMessage: () => void;
  /** Scripts, goals, to-dos and folders on this phone that were never sent, and are not waiting to be. */
  notUploaded: { script: number; goal: number; todo: number; folder: number };
  /** Completed over a month ago: all of them, and those only in the CMS. */
  sleeping: { total: number; missing: number };
  signIn: (username: string, password: string) => Promise<void>;
  signOut: (keepCopy: boolean) => Promise<void>;
  sync: () => Promise<void>;
  uploadLocal: () => Promise<void>;
  /** Loads the next page of sleeping scripts. Resolves to false when there are no more. */
  loadOlder: () => Promise<boolean>;
}

const CHECK_EVERY_MS = 60 * 60 * 1000;
const CmsContext = createContext<CmsContextType | null>(null);

const problem = (err: unknown) => (err instanceof CmsError ? err.message : 'Something went wrong. Everything is safe on this phone.');

export function CmsProvider({ children }: { children: React.ReactNode }) {
  const { state, getState, change } = useStore();
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState<CmsContextType['message']>(null);
  const busy = useRef(false);
  const olderFrom = useRef<string | undefined>(undefined);

  const setAccount = (update: Partial<CmsAccount>) => change(s => (s.account ? { ...s, account: { ...s.account, ...update } } : s));

  /** One conversation with the CMS at a time. */
  const alone = async (work: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setSyncing(true);
    setMessage(null);
    try {
      await work();
    } catch (err) {
      if (err instanceof CmsError && err.reason === 'ended') await setAccount({ ended: true });
      throw err;
    } finally {
      busy.current = false;
      setSyncing(false);
    }
  };

  const exchange = async () => {
    await change(s => markTooLong(queueMissingRefs(s)));
    const tried = new Set<string>();
    let copies = 0;
    let more = true;
    while (more) {
      const now = getState();
      if (!now.account) return;
      const { cursor, device } = now.account;
      const batch = nextBatch(now, tried);
      for (const id of Object.keys(batch.sent)) tried.add(id);
      const res = await cms.sync({ cursor, device }, batch.changes);
      await change(s => (s.account?.device === device ? applyResponse(s, batch.sent, res) : s));
      copies += res.conflicts.length;
      more = batch.more;
    }
    const refused = Object.values(getState().pending).filter(p => p.error).length;
    setMessage(refused
      ? { text: `${refused} ${refused === 1 ? 'change' : 'changes'} could not go live. See Settings, CMS account.`, error: true }
      : { text: copies ? `${copies === 1 ? 'A script was' : `${copies} scripts were`} also changed in CMS. Yours is kept as “(phone copy)”.` : 'Synced with CMS', error: false });
  };

  const sync = async () => {
    try {
      await alone(exchange);
    } catch (err) {
      setMessage({ text: problem(err), error: true });
    }
  };

  const signIn = (username: string, password: string) => alone(async () => {
    const known = getState().account;
    const user = await cms.signIn(username, password);
    if (known) {
      if (known.userId !== user.id) {
        await cms.signOut();
        throw new CmsError(`This phone belongs to ${known.username}. Sign out of that account first.`, 'refused');
      }
      await setAccount({ ended: false });
      return exchange();
    }
    const account: CmsAccount = {
      userId: user.id, username: user.username, device: generateId().replace(/[^\w-]/g, ''), cursor: 0, older: 0, lastSyncedAt: null, lastCheckedAt: null, news: false, ended: false,
    };
    try {
      const everything = await cms.sync({ cursor: 0, device: account.device }, []);
      await backupBeforeLinking(getState());
      await change(s => linkAccount(s, account, everything));
    } catch (err) {
      await cms.signOut(); // half signed in helps nobody
      throw err;
    }
  });

  const signOut = (keepCopy: boolean) => alone(async () => {
    await cms.signOut();
    olderFrom.current = undefined;
    await change(s => signOutState(s, keepCopy));
  });

  const uploadLocal = async () => {
    await change(queueLocalOnly);
    await sync();
  };

  const loadOlder = async () => {
    let more = true;
    await alone(async () => {
      const before = getState().scripts.length;
      // Pages this phone already has are skipped, so one tap always brings something when there is something.
      while (more && getState().scripts.length === before) {
        const page = await cms.olderScripts(olderFrom.current);
        more = page.more;
        olderFrom.current = page.scripts.length ? String(page.scripts[page.scripts.length - 1].id) : olderFrom.current;
        await change(s => addOlder(s, page.scripts));
      }
      if (!more) olderFrom.current = undefined;
    });
    return more;
  };

  // "Anything new?" on opening the app: one small call, an hour apart at least, and none when the answer is already known.
  const check = useEffectEvent(async () => {
    const { account } = getState();
    if (!account || account.ended || account.news || busy.current) return;
    if (account.lastCheckedAt && Date.now() - Date.parse(account.lastCheckedAt) < CHECK_EVERY_MS) return;
    try {
      const news = await cms.hasNews({ cursor: account.cursor, device: account.device });
      await setAccount({ news, lastCheckedAt: new Date().toISOString() });
    } catch (err) {
      if (err instanceof CmsError && err.reason === 'ended') await setAccount({ ended: true });
    }
  });
  useEffect(() => {
    void check();
    const sub = Phone.addEventListener('change', phase => { if (phase === 'active') void check(); });
    return () => sub.remove();
  }, []);

  const pending = Object.values(state.pending);
  const only = localOnly({ ...state, ...withoutWaiting(state) });

  return (
    <CmsContext.Provider
      value={{
        account: state.account, pending, syncing, message, clearMessage: () => setMessage(null),
        notUploaded: state.account ? only : { script: 0, goal: 0, todo: 0, folder: 0 },
        sleeping: sleepingCounts(state),
        signIn, signOut, sync, uploadLocal, loadOlder,
      }}
    >
      {children}
    </CmsContext.Provider>
  );
}

function withoutWaiting({ scripts, goals, todos, folders, pending }: ReturnType<typeof useStore>['state']) {
  const idle = (kind: string) => (item: { id: string }) => !pending[`${kind}:${item.id}`];
  return { scripts: scripts.filter(idle('script')), goals: goals.filter(idle('goal')), todos: todos.filter(idle('todo')), folders: folders.filter(idle('folder')) };
}

export function useCms() {
  const ctx = useContext(CmsContext);
  if (!ctx) throw new Error('useCms must be used within CmsProvider');
  return ctx;
}
