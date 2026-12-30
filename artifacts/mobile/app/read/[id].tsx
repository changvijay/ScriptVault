import React, { useRef, useState } from 'react';
import { Animated, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Segmented, Sheet, type IconName } from '@/components/ui';
import { Prompter } from '@/components/reader/Prompter';
import { ScriptText } from '@/components/reader/ScriptText';
import { LIMITS, clamp, useReaderPrefs, type Paper } from '@/components/reader/prefs';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { countWords, durationLabel, parseScript, plainText, readingType, spokenSeconds } from '@/services/reading';

const PAPERS: Record<Exclude<Paper, 'auto'>, { bg: string; text: string; quiet: string; bar: string; dark: boolean }> = {
  white: { bg: '#FFFFFF', text: '#0C1C26', quiet: '#55646D', bar: '#E9EDEF', dark: false },
  paper: { bg: '#EFE6D3', text: '#2A2317', quiet: '#6A5E48', bar: '#E0D5BD', dark: false },
  night: { bg: '#000000', text: '#C6CFD3', quiet: '#8A979E', bar: '#20272B', dark: true },
};

/** The script and nothing else. A tap hides even the buttons. */
export default function ReaderScreen() {
  const { id, from } = useLocalSearchParams<{ id: string; from?: string }>();
  const { scripts, updateScript } = useData();
  const { isDark, colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [prefs, update] = useReaderPrefs();
  const [chrome, setChrome] = useState(true);
  const [look, setLook] = useState(false);
  const [prompting, setPrompting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [active, setActive] = useState(0);
  const [size, setSize] = useState({ view: 1, content: 1 });
  const [scrollY] = useState(() => new Animated.Value(0));
  const tops = useRef<number[]>([]);
  const bodyTop = useRef(0);
  useKeepAwake();

  const script = scripts.find(s => s.id === id);
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/scripts'));

  if (!prefs) return <View style={{ flex: 1, backgroundColor: colors.background }} />;
  if (!script) {
    return (
      <View style={[styles.gone, { backgroundColor: colors.background }]}>
        <Text style={[styles.goneText, { color: colors.foreground }]}>This script is no longer on this phone.</Text>
        <Button label="Go back" onPress={leave} />
      </View>
    );
  }

  const theme = prefs.paper === 'auto' ? { bg: colors.background, text: colors.foreground, quiet: colors.mutedForeground, bar: colors.muted, dark: isDark } : PAPERS[prefs.paper];
  const accent = theme.dark ? '#64C3CC' : '#0E6670';
  const blocks = parseScript(script.notes);
  const seconds = spokenSeconds(script.notes);
  const done = script.status === 'completed';
  const link = script.reference.trim();

  if (prompting) return <Prompter blocks={blocks.filter(b => b.kind !== 'rule')} seconds={seconds} prefs={prefs} update={update} onClose={() => setPrompting(false)} />;

  const track = (y: number) => {
    if (!prefs.focus) return;
    const line = y + size.view * 0.36 - bodyTop.current;
    let found = 0;
    tops.current.forEach((top, i) => { if (top <= line) found = i; });
    if (found !== active) setActive(found);
  };
  const edit = () => (from === 'editor' ? router.back() : router.replace(`/script/${script.id}`));
  const copy = async () => {
    await Clipboard.setStringAsync(plainText(blocks));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const max = Math.max(1, size.content - size.view);
  const titleSize = Math.round(prefs.size * 1.45);
  const head = insets.top + 60;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <StatusBar hidden={!chrome} style={theme.dark ? 'light' : 'dark'} />
      <Animated.ScrollView
        onLayout={e => { const view = e.nativeEvent.layout.height; setSize(s => ({ ...s, view })); }}
        onContentSizeChange={(_, content) => setSize(s => ({ ...s, content }))}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true, listener: (e: any) => track(e.nativeEvent.contentOffset.y) })}
        scrollEventThrottle={32}
        showsVerticalScrollIndicator={false}
      >
        <Pressable onPress={() => setChrome(!chrome)} accessible={false} style={[styles.page, { paddingTop: head + 20, paddingBottom: insets.bottom + 132 }]}>
          <Text accessibilityRole="header" style={[readingType(script.title, titleSize, { bold: true, sans: prefs.sans }), { color: theme.text }]}>{script.title}</Text>
          <Text style={[styles.meta, { color: theme.quiet }]}>{blocks.length ? `${durationLabel(seconds)} to say, ${countWords(plainText(blocks))} words` : 'Nothing written yet'}</Text>
          <View onLayout={e => { bodyTop.current = e.nativeEvent.layout.y; }}>
            <ScriptText
              blocks={blocks} size={prefs.size} color={theme.text} quiet={theme.quiet} sans={prefs.sans} spacing={prefs.spacing}
              active={prefs.focus ? active : null}
              onBlockLayout={(i, y) => { tops.current[i] = y; }}
            />
          </View>

          <View style={styles.end}>
            {!!link && (
              <Pressable onPress={() => void Linking.openURL(/^https?:\/\//.test(link) ? link : `https://${link}`).catch(() => {})} accessibilityRole="link" style={styles.link}>
                <Feather name="link-2" size={16} color={accent} />
                <Text numberOfLines={1} style={[styles.linkText, { color: accent }]}>{link.replace(/^https?:\/\//, '')}</Text>
              </Pressable>
            )}
            <Pressable
              onPress={() => { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); void updateScript(script.id, { status: done ? 'in_progress' : 'completed' }); }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.done, { backgroundColor: theme.bar, opacity: pressed ? 0.7 : 1 }]}
            >
              <Feather name={done ? 'check-circle' : 'circle'} size={18} color={accent} />
              <Text style={[styles.doneText, { color: theme.text }]}>{done ? 'Completed' : 'Mark as completed'}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Animated.ScrollView>

      {chrome && (
        <>
          <View style={[styles.top, { paddingTop: insets.top + 6, backgroundColor: theme.bg }]}>
            <Tool icon="chevron-left" label="Back" color={theme.text} onPress={leave} />
            <View style={{ flex: 1 }} />
            <Tool icon={copied ? 'check' : 'copy'} label={copied ? 'Copied' : 'Copy the script'} color={theme.text} onPress={() => void copy()} />
            <Tool icon="edit-3" label="Edit" color={theme.text} onPress={edit} />
          </View>
          <View pointerEvents="box-none" style={[styles.bottom, { bottom: insets.bottom + 20 }]}>
            <View style={[styles.dock, { backgroundColor: theme.bar }]}>
              <Pressable onPress={() => setLook(true)} accessibilityRole="button" accessibilityLabel="Text size and look" style={({ pressed }) => [styles.dockItem, { opacity: pressed ? 0.5 : 1 }]}>
                <Text style={{ color: theme.text, fontFamily: 'Literata_600SemiBold', fontSize: 21 }}>Aa</Text>
              </Pressable>
              <Pressable onPress={() => setPrompting(true)} disabled={!blocks.length} accessibilityRole="button" style={({ pressed }) => [styles.dockMain, { backgroundColor: accent, opacity: !blocks.length ? 0.4 : pressed ? 0.8 : 1 }]}>
                <Feather name="play" size={16} color={theme.dark ? '#04191C' : '#FFFFFF'} />
                <Text style={[styles.dockText, { color: theme.dark ? '#04191C' : '#FFFFFF' }]}>Teleprompter</Text>
              </Pressable>
            </View>
          </View>
        </>
      )}
      <Animated.View pointerEvents="none" style={[styles.progress, { backgroundColor: accent, transform: [{ scaleX: scrollY.interpolate({ inputRange: [0, max], outputRange: [0, 1], extrapolate: 'clamp' }) }] }]} />

      {look && (
        <Sheet title="Reading" onClose={() => setLook(false)}>
          <View style={styles.sizes}>
            <SizeButton small onPress={() => update({ size: clamp(prefs.size - 2, LIMITS.size) })} disabled={prefs.size <= LIMITS.size[0]} />
            <Text style={[styles.sample, { color: colors.foreground, fontSize: prefs.size, lineHeight: 44, fontFamily: prefs.sans ? 'Inter_400Regular' : 'Literata_400Regular' }]} numberOfLines={1}>Your script</Text>
            <SizeButton onPress={() => update({ size: clamp(prefs.size + 2, LIMITS.size) })} disabled={prefs.size >= LIMITS.size[1]} />
          </View>
          <Segmented on="card" value={prefs.sans ? 'sans' : 'serif'} onChange={v => update({ sans: v === 'sans' })} options={[{ value: 'serif', label: 'Book' }, { value: 'sans', label: 'Clean' }]} />
          <Segmented on="card" value={String(prefs.spacing)} onChange={v => update({ spacing: Number(v) })} options={[{ value: '0.88', label: 'Tight lines' }, { value: '1', label: 'Normal' }, { value: '1.2', label: 'Airy' }]} />
          <View style={styles.papers}>
            {(['auto', 'white', 'paper', 'night'] as const).map(p => {
              const t = p === 'auto' ? { bg: colors.background, text: colors.foreground } : PAPERS[p];
              const on = prefs.paper === p;
              return (
                <Pressable key={p} onPress={() => { Haptics.selectionAsync(); update({ paper: p }); }} accessibilityRole="radio" accessibilityState={{ checked: on }} style={styles.paperItem}>
                  <View style={[styles.paper, { backgroundColor: t.bg, borderColor: on ? colors.primary : colors.border, borderWidth: on ? 2.5 : 1 }]}><Text style={{ color: t.text, fontFamily: 'Literata_600SemiBold', fontSize: 18 }}>Aa</Text></View>
                  <Text style={[styles.paperText, { color: on ? colors.foreground : colors.mutedForeground }]}>{{ auto: 'App theme', white: 'White', paper: 'Paper', night: 'Night' }[p]}</Text>
                </Pressable>
              );
            })}
          </View>
          <Pressable onPress={() => { Haptics.selectionAsync(); update({ focus: !prefs.focus }); }} accessibilityRole="switch" accessibilityState={{ checked: prefs.focus }} style={styles.focus}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.focusTitle, { color: colors.foreground }]}>One line at a time</Text>
              <Text style={[styles.paperText, { color: colors.mutedForeground }]}>Fades the lines you are not reading</Text>
            </View>
            <View style={[styles.track, { backgroundColor: prefs.focus ? colors.primary : colors.muted }]}><View style={[styles.thumb, { alignSelf: prefs.focus ? 'flex-end' : 'flex-start' }]} /></View>
          </Pressable>
        </Sheet>
      )}
    </View>
  );

}

function SizeButton({ small, onPress, disabled }: { small?: boolean; onPress: () => void; disabled: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={() => { Haptics.selectionAsync(); onPress(); }} disabled={disabled} accessibilityRole="button" accessibilityLabel={small ? 'Smaller text' : 'Larger text'} style={({ pressed }) => [styles.sizeButton, { backgroundColor: colors.muted, opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }]}>
      <Text style={{ color: colors.foreground, fontFamily: 'Literata_600SemiBold', fontSize: small ? 16 : 24 }}>A</Text>
    </Pressable>
  );
}

function Tool({ icon, label, color, onPress }: { icon: IconName; label: string; color: string; onPress: () => void }) {
  return (
    <Pressable onPress={() => { Haptics.selectionAsync(); onPress(); }} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.tool, { opacity: pressed ? 0.5 : 1 }]}>
      <Feather name={icon} size={22} color={color} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  gone: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 20, padding: 32 },
  goneText: { fontSize: 17, textAlign: 'center', fontFamily: 'Inter_500Medium' },
  page: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 26, minHeight: '100%' },
  meta: { fontSize: 14, marginTop: 10, marginBottom: 28, fontFamily: 'Inter_400Regular' },
  end: { marginTop: 52, gap: 18, alignItems: 'flex-start' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, maxWidth: '100%' },
  linkText: { fontSize: 15, flexShrink: 1, fontFamily: 'Inter_500Medium' },
  done: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, borderRadius: 25, paddingHorizontal: 20 },
  doneText: { fontSize: 15, fontFamily: 'Inter_600SemiBold' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', paddingHorizontal: 8, paddingBottom: 6 },
  tool: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  progress: { position: 'absolute', top: 0, left: 0, right: 0, height: 3, transformOrigin: 'left' },
  bottom: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  dock: { flexDirection: 'row', alignItems: 'center', borderRadius: 32, padding: 6, gap: 4 },
  dockItem: { width: 60, height: 50, alignItems: 'center', justifyContent: 'center' },
  dockMain: { height: 50, borderRadius: 25, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', gap: 9 },
  dockText: { fontSize: 15, fontFamily: 'Inter_600SemiBold' },
  sizes: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 56 },
  sample: { flex: 1, textAlign: 'center' },
  sizeButton: { width: 64, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  papers: { flexDirection: 'row', gap: 10 },
  paperItem: { flex: 1, alignItems: 'center', gap: 6 },
  paper: { alignSelf: 'stretch', height: 58, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  paperText: { fontSize: 13, fontFamily: 'Inter_400Regular' },
  focus: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 56 },
  focusTitle: { fontSize: 16, fontFamily: 'Inter_500Medium' },
  track: { width: 50, height: 30, borderRadius: 15, padding: 3, justifyContent: 'center' },
  thumb: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#FFFFFF' },
});
