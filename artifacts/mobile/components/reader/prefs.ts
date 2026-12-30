import { useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type Paper = 'auto' | 'white' | 'paper' | 'night';
export interface ReaderPrefs { size: number; sans: boolean; spacing: number; paper: Paper; focus: boolean; promptSize: number; speed: number; mirror: boolean }

export const DEFAULTS: ReaderPrefs = { size: 21, sans: false, spacing: 1, paper: 'auto', focus: false, promptSize: 38, speed: 1, mirror: false };
export const LIMITS = { size: [16, 34], promptSize: [26, 64], speed: [0.5, 2] } as const;
const KEY = '@scriptvault/reader';

export const clamp = (v: number, [min, max]: readonly [number, number]) => Math.min(max, Math.max(min, v));

/** How this person likes to read. Null until loaded, so the page never jumps from one size to another. */
export function useReaderPrefs() {
  const [prefs, setPrefs] = useState<ReaderPrefs | null>(null);
  const latest = useRef(DEFAULTS); // two quick changes must both stay
  useEffect(() => {
    AsyncStorage.getItem(KEY).then(v => { latest.current = { ...DEFAULTS, ...(v ? JSON.parse(v) : {}) }; setPrefs(latest.current); }).catch(() => setPrefs(DEFAULTS));
  }, []);
  const update = (change: Partial<ReaderPrefs>) => {
    latest.current = { ...latest.current, ...change };
    setPrefs(latest.current);
    AsyncStorage.setItem(KEY, JSON.stringify(latest.current)).catch(() => {});
  };
  return [prefs, update] as const;
}
