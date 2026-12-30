import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import Animated, { scrollTo, useAnimatedRef, useAnimatedScrollHandler, useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { durationLabel, type Block } from '@/services/reading';
import { ScriptText } from './ScriptText';
import { LIMITS, clamp, type ReaderPrefs } from './prefs';

const TEAL = '#64C3CC';
/** Where on the screen the line being spoken sits: high, close to the camera. */
const READ_LINE = 0.3;

/** Scrolls the script at speaking speed. Runs on the UI thread, so it stays smooth. */
export function Prompter({ blocks, seconds, prefs, update, onClose }: { blocks: Block[]; seconds: number; prefs: ReaderPrefs; update: (p: Partial<ReaderPrefs>) => void; onClose: () => void }) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [playing, setPlaying] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [textHeight, setTextHeight] = useState(0);

  const ref = useAnimatedRef<Animated.ScrollView>();
  const offset = useSharedValue(0);
  const dragging = useSharedValue(false);
  const running = useSharedValue(false);
  const perMs = useSharedValue(0);
  const end = useSharedValue(0);

  const run = (on: boolean) => { setPlaying(on); running.set(on); };
  const finish = () => run(false);

  useEffect(() => {
    end.set(textHeight);
    perMs.set((textHeight / Math.max(seconds, 1) / 1000) * prefs.speed);
  }, [textHeight, seconds, prefs.speed]);

  useFrameCallback(({ timeSincePreviousFrame }) => {
    'worklet';
    if (!running.get() || dragging.get()) return;
    const next = Math.min(end.get(), offset.get() + perMs.get() * Math.min(timeSincePreviousFrame ?? 16, 100));
    offset.set(next);
    scrollTo(ref, 0, next, false);
    if (next >= end.get()) { running.set(false); scheduleOnRN(finish); }
  });

  const onScroll = useAnimatedScrollHandler({
    onScroll: e => { if (!running.get() || dragging.get()) offset.set(e.contentOffset.y); },
    onBeginDrag: () => { dragging.set(true); },
    onEndDrag: e => { offset.set(e.contentOffset.y); dragging.set(false); },
  });

  useEffect(() => {
    if (count === null) return;
    const t = setTimeout(() => {
      if (count > 1) { Haptics.selectionAsync(); setCount(count - 1); }
      else { setCount(null); run(true); }
    }, 800);
    return () => clearTimeout(t);
  }, [count]);

  const toggle = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (count !== null) { setCount(null); return; }
    if (playing) { run(false); return; }
    if (offset.get() >= textHeight - 2) { offset.set(0); ref.current?.scrollTo({ y: 0, animated: false }); }
    setCount(3);
  };
  const resize = (by: number) => update({ promptSize: clamp(prefs.promptSize + by, LIMITS.promptSize) });
  const pace = (by: number) => update({ speed: clamp(Math.round((prefs.speed + by) * 10) / 10, LIMITS.speed) });
  const controls = !playing && count === null;

  return (
    <View style={styles.screen}>
      <StatusBar hidden />
      <Animated.ScrollView ref={ref} onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false}>
        <Pressable
          onPress={toggle}
          accessibilityRole="button"
          accessibilityLabel={playing ? 'Pause' : 'Start scrolling'}
          style={{ paddingTop: height * READ_LINE, paddingBottom: height * (1 - READ_LINE), paddingHorizontal: 34 }}
        >
          <View onLayout={e => setTextHeight(e.nativeEvent.layout.height)} style={prefs.mirror && styles.mirror}>
            <ScriptText blocks={blocks} size={prefs.promptSize} color="#FFFFFF" quiet="#7C8B94" sans spacing={0.86} />
          </View>
        </Pressable>
      </Animated.ScrollView>

      {/* The pointer from the vault's dial: read here. */}
      <View pointerEvents="none" style={[styles.pointer, { top: height * READ_LINE + prefs.promptSize * 0.68 - 9 }]} />

      {count !== null && <View pointerEvents="none" style={styles.countWrap}><Text style={styles.count}>{count}</Text></View>}

      {controls && (
        <>
          <View style={[styles.top, { top: insets.top + 8 }]}>
            <Control icon="x" label="Close teleprompter" onPress={onClose} />
            <Control text="Mirror" label="Mirror the text for a glass teleprompter" active={prefs.mirror} onPress={() => update({ mirror: !prefs.mirror })} />
          </View>
          <View style={[styles.panel, { bottom: insets.bottom + 20 }]}>
            <View style={styles.pair}>
              <Control text="A" small label="Smaller text" onPress={() => resize(-4)} />
              <Control text="A" label="Larger text" onPress={() => resize(4)} />
            </View>
            <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel="Start scrolling" style={({ pressed }) => [styles.play, { opacity: pressed ? 0.8 : 1 }]}>
              <Feather name="play" size={26} color="#04191C" style={{ marginLeft: 4 }} />
            </Pressable>
            <View style={styles.pair}>
              <Control icon="minus" label="Slower" onPress={() => pace(-0.1)} />
              <Control icon="plus" label="Faster" onPress={() => pace(0.1)} />
            </View>
            <Text style={[styles.note, styles.noteLeft]}>Text size</Text>
            <Text style={[styles.note, styles.noteRight]}>{prefs.speed.toFixed(1)}× speed</Text>
            <Text style={[styles.note, styles.noteMid]}>{durationLabel(Math.round(seconds / prefs.speed))}</Text>
          </View>
        </>
      )}
    </View>
  );
}

function Control({ icon, text, small, label, active, onPress }: { icon?: React.ComponentProps<typeof Feather>['name']; text?: string; small?: boolean; label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={() => { Haptics.selectionAsync(); onPress(); }} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: active }}
      style={({ pressed }) => [styles.control, active && { backgroundColor: TEAL }, { opacity: pressed ? 0.6 : 1 }]}>
      {icon ? <Feather name={icon} size={20} color="#FFFFFF" /> : <Text style={[styles.controlText, { fontSize: text!.length > 1 ? 15 : small ? 15 : 21, color: active ? '#04191C' : '#FFFFFF' }]}>{text}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000000' },
  mirror: { transform: [{ scaleX: -1 }] },
  pointer: { position: 'absolute', left: 10, width: 0, height: 0, borderTopWidth: 9, borderBottomWidth: 9, borderLeftWidth: 13, borderTopColor: 'transparent', borderBottomColor: 'transparent', borderLeftColor: TEAL },
  countWrap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.72)' },
  count: { color: '#FFFFFF', fontSize: 120, fontFamily: 'Inter_600SemiBold', fontVariant: ['tabular-nums'] },
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  panel: { position: 'absolute', left: 16, right: 16, height: 112, borderRadius: 32, backgroundColor: '#1B2226', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 14 },
  pair: { flexDirection: 'row', gap: 8, height: 60, alignItems: 'center' },
  control: { minWidth: 48, height: 48, borderRadius: 24, paddingHorizontal: 12, backgroundColor: '#2C363B', alignItems: 'center', justifyContent: 'center' },
  controlText: { fontFamily: 'Inter_600SemiBold' },
  play: { width: 60, height: 60, borderRadius: 30, backgroundColor: TEAL, alignItems: 'center', justifyContent: 'center' },
  note: { position: 'absolute', bottom: 13, color: '#A9B5BB', fontSize: 12, fontFamily: 'Inter_500Medium', width: 104, textAlign: 'center' },
  noteLeft: { left: 14 },
  noteRight: { right: 14 },
  noteMid: { left: '50%', marginLeft: -52 },
});
