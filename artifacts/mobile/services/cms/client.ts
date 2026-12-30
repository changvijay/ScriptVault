import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type { Change, RemoteScript, SyncResponse } from '@/services/store/sync';

/** All calls to CMS Analytics Studio. Nothing here runs unless somebody signed in or is signing in. */

export const CMS_URL = process.env.EXPO_PUBLIC_CMS_URL ?? 'https://cms.changtechs.com';

/** `ended`: sign in again. `offline`: nothing reached the CMS, try later. */
export class CmsError extends Error {
  constructor(message: string, readonly reason: 'ended' | 'offline' | 'refused') {
    super(message);
  }
}

const TIMEOUT_MS = 45_000;
const TOKEN_KEY = 'scriptvault.cms.refresh';

// The refresh token stays in the phone's keystore. The short-lived access token is only in memory.
const token = Platform.OS === 'web'
  ? { get: () => AsyncStorage.getItem(TOKEN_KEY), set: (v: string) => AsyncStorage.setItem(TOKEN_KEY, v), clear: () => AsyncStorage.removeItem(TOKEN_KEY) }
  : { get: () => SecureStore.getItemAsync(TOKEN_KEY), set: (v: string) => SecureStore.setItemAsync(TOKEN_KEY, v), clear: () => SecureStore.deleteItemAsync(TOKEN_KEY) };

let access: string | null = null;

async function call<T>(path: string, body?: unknown, bearer?: string): Promise<{ status: number; data: T & { error?: string } }> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${CMS_URL}/api${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...(bearer && { Authorization: `Bearer ${bearer}` }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: abort.signal,
    });
    const data = await res.json().catch(() => null);
    // A page instead of an answer: this CMS version doesn't have the sync part yet. Trying again won't help.
    if (res.status === 404 && (!data || typeof data !== 'object')) throw new CmsError('Your CMS needs an update before it can sync with ScriptVault. Everything is safe on this phone.', 'refused');
    if (!data || typeof data !== 'object') throw new CmsError('The CMS is unavailable right now. Please try again.', 'offline');
    return { status: res.status, data };
  } catch (err) {
    if (err instanceof CmsError) throw err;
    throw new CmsError('No connection to the CMS. Everything is safe on this phone.', 'offline');
  } finally {
    clearTimeout(timer);
  }
}

const fail = (status: number, message: string | undefined): never => {
  throw new CmsError(message ?? 'The CMS could not do that. Please try again.', status >= 500 ? 'offline' : 'refused');
};

export interface CmsUser { id: string; username: string }

export async function signIn(username: string, password: string): Promise<CmsUser> {
  const { status, data } = await call<{ token: string; refreshToken: string; user: { id: string | number; username: string } }>('/auth/login', { username, password });
  if (status !== 200) return fail(status, data.error);
  await token.set(data.refreshToken);
  access = data.token;
  return { id: String(data.user.id), username: data.user.username };
}

export async function signOut() {
  const refreshToken = await token.get();
  access = null;
  await token.clear();
  if (refreshToken) await call('/auth/logout', { refreshToken }).catch(() => {}); // offline: the phone has forgotten it anyway
}

type Position = { cursor: number; device: string };
let refreshing: Promise<{ newScripts?: boolean }> | null = null;

/** A new access token. With a position, the same call also answers whether the CMS has something new. */
function refresh(scripts?: Position) {
  refreshing ??= (async () => {
    const refreshToken = await token.get();
    if (!refreshToken) throw new CmsError('Please sign in again.', 'ended');
    const { status, data } = await call<{ token: string; refreshToken: string; newScripts?: boolean }>('/auth/refresh', { refreshToken, scripts });
    if (status === 401) {
      access = null;
      await token.clear();
      throw new CmsError('Please sign in again.', 'ended');
    }
    if (status !== 200) return fail(status, data.error);
    await token.set(data.refreshToken);
    access = data.token;
    return { newScripts: data.newScripts };
  })().finally(() => { refreshing = null; });
  return refreshing;
}

export const hasNews = async (position: Position) => (await refresh(position)).newScripts === true;

async function authed<T>(path: string, body?: unknown): Promise<T> {
  if (!access) await refresh();
  let res = await call<T>(path, body, access!);
  if (res.status === 401 || res.status === 403) { // the access token lasts an hour
    await refresh();
    res = await call<T>(path, body, access!);
  }
  if (res.status !== 200) return fail(res.status, res.data.error);
  return res.data;
}

export const sync = (position: Position, changes: Change[]) => authed<SyncResponse>('/scripts/sync', { ...position, changes });

export const olderScripts = (before?: string) =>
  authed<{ scripts: RemoteScript[]; more: boolean }>(`/scripts/sync/older${before ? `?before=${encodeURIComponent(before)}` : ''}`);
