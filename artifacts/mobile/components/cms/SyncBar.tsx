import React, { useEffect } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useCms } from '@/context/CmsContext';
import { useColors } from '@/hooks/useColors';

const HEIGHT = 52;
const GAP = 8;

function useBar(): { text: string; action: 'sync' | 'signIn' | null; error?: boolean } | null {
  const { account, pending, syncing, message } = useCms();
  if (!account) return null;
  if (syncing) return { text: 'Syncing with CMS…', action: null };
  if (account.ended) return { text: 'Sign in again to sync with CMS', action: 'signIn' };
  if (message) return { text: message.text, action: message.error ? 'sync' : null, error: message.error };
  const waiting = pending.filter(p => !p.error).length;
  if (waiting) return { text: `${waiting} ${waiting === 1 ? 'change' : 'changes'} saved on this phone, not live yet`, action: 'sync' };
  if (account.news) return { text: 'New changes in CMS', action: 'sync' };
  return null;
}

/** Extra space at the bottom of a tab, so buttons and lists stay clear of the bar. */
export function useSyncBarInset() {
  return useBar() ? HEIGHT + GAP : 0;
}

/** One quiet line above the tabs. It shows only when there is something to sync or to say. */
export function SyncBar({ bottom }: { bottom: number }) {
  const colors = useColors();
  const bar = useBar();
  const { sync, syncing, message, clearMessage } = useCms();

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(clearMessage, message.error ? 10_000 : 4_000);
    return () => clearTimeout(t);
  }, [message]);

  if (!bar) return null;
  const act = () => {
    Haptics.selectionAsync();
    if (bar.action === 'signIn') router.push('/(tabs)/settings?open=cms');
    else void sync();
  };

  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.bar, { bottom: bottom + GAP / 2, backgroundColor: colors.foreground }]}
    >
      {syncing
        ? <ActivityIndicator size="small" color={colors.background} />
        : <Feather name={bar.error ? 'alert-circle' : bar.action ? 'smartphone' : 'check-circle'} size={17} color={colors.background} />}
      <Text style={[styles.text, { color: colors.background }]} numberOfLines={2}>{bar.text}</Text>
      {bar.action && (
        <Pressable onPress={act} accessibilityRole="button" hitSlop={8} style={({ pressed }) => [styles.button, { backgroundColor: colors.background, opacity: pressed ? 0.85 : 1 }]}>
          <Text style={[styles.buttonText, { color: colors.foreground }]}>{bar.action === 'signIn' ? 'Sign in' : bar.error ? 'Try again' : 'Sync'}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute', left: 12, right: 12, height: HEIGHT, borderRadius: 26, paddingLeft: 18, paddingRight: 7,
    flexDirection: 'row', alignItems: 'center', gap: 10, elevation: 3, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 3 },
  },
  text: { flex: 1, fontSize: 13, lineHeight: 17, fontFamily: 'Inter_500Medium' },
  button: { minHeight: 38, paddingHorizontal: 18, borderRadius: 19, justifyContent: 'center' },
  buttonText: { fontSize: 13, fontFamily: 'Inter_600SemiBold' },
});
