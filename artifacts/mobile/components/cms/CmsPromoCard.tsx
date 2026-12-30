import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useCms } from '@/context/CmsContext';
import { useColors } from '@/hooks/useColors';
import { CMS_URL } from '@/services/cms/client';

const HIDDEN_KEY = '@scriptvault/cms-card-hidden';

export const openCms = () => WebBrowser.openBrowserAsync(CMS_URL).catch(() => Linking.openURL(CMS_URL));

/** Introduces CMS Analytics Studio once. Closed, it stays closed; signed in, it isn't needed. */
export function CmsPromoCard({ dismissible = false }: { dismissible?: boolean }) {
  const colors = useColors();
  const { account } = useCms();
  const [hidden, setHidden] = useState(dismissible);

  useEffect(() => {
    if (dismissible) AsyncStorage.getItem(HIDDEN_KEY).then(v => setHidden(v === '1'), () => {});
  }, [dismissible]);

  if (account || hidden) return null;
  return (
    <Pressable
      onPress={() => void openCms()}
      accessibilityRole="link"
      style={({ pressed }) => [styles.card, dismissible && styles.onDashboard, { backgroundColor: colors.card, opacity: pressed ? 0.9 : 1 }]}
    >
      <View style={[styles.icon, { backgroundColor: colors.muted }]}>
        <Feather name="bar-chart-2" size={18} color={colors.primary} />
      </View>
      <View style={styles.body}>
        <Text style={[styles.title, { color: colors.foreground }]}>CMS Analytics Studio</Text>
        <Text style={[styles.text, { color: colors.mutedForeground }]}>See how your posts perform, and write the same scripts on the web.</Text>
        <Text style={[styles.link, { color: colors.primary }]}>Visit the website</Text>
      </View>
      {dismissible && (
        <Pressable
          onPress={() => { setHidden(true); AsyncStorage.setItem(HIDDEN_KEY, '1').catch(() => {}); }}
          hitSlop={14}
          accessibilityRole="button"
          accessibilityLabel="Hide this card"
        >
          <Feather name="x" size={16} color={colors.mutedForeground} />
        </Pressable>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderRadius: 22, padding: 18 },
  onDashboard: { marginHorizontal: 16 },
  icon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, gap: 3 },
  title: { fontSize: 16, fontFamily: 'Inter_600SemiBold' },
  text: { fontSize: 14, lineHeight: 20, fontFamily: 'Inter_400Regular' },
  link: { fontSize: 14, marginTop: 4, fontFamily: 'Inter_600SemiBold' },
});
