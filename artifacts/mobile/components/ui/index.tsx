import React from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '@/hooks/useColors';
import type { ScriptStatus } from '@/types';

export type IconName = React.ComponentProps<typeof Feather>['name'];

export const TAB_BAR = 58;
/** Space kept clear at the edges of every screen. */
export function useEdges() {
  const insets = useSafeAreaInsets();
  return { top: Platform.OS === 'web' ? 16 : insets.top, bottom: insets.bottom, tabs: TAB_BAR + insets.bottom };
}

export function IconButton({ icon, label, onPress, active, color, badge, disabled }: { icon: IconName; label: string; onPress: () => void; active?: boolean; color?: string; badge?: number; disabled?: boolean }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={() => { Haptics.selectionAsync(); onPress(); }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active, disabled }}
      style={({ pressed }) => [styles.iconButton, { backgroundColor: active ? colors.muted : 'transparent', opacity: disabled ? 0.3 : pressed ? 0.5 : 1 }]}
    >
      <Feather name={icon} size={21} color={color ?? (active ? colors.primary : colors.foreground)} />
      {!!badge && <View style={[styles.badge, { backgroundColor: colors.primary }]}><Text style={[styles.badgeText, { color: colors.primaryForeground }]}>{badge}</Text></View>}
    </Pressable>
  );
}

export function ScreenHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  const colors = useColors();
  const { top } = useEdges();
  return (
    <View style={[styles.header, { paddingTop: top + 12 }]}>
      <View style={styles.headerText}>
        <Text accessibilityRole="header" style={[styles.headerTitle, { color: colors.foreground }]} numberOfLines={1}>{title}</Text>
        {!!subtitle && <Text style={[styles.headerSub, { color: colors.mutedForeground }]}>{subtitle}</Text>}
      </View>
      <View style={styles.headerActions}>{children}</View>
    </View>
  );
}

export function SectionTitle({ children, action, onAction }: { children: string; action?: string; onAction?: () => void }) {
  const colors = useColors();
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, { color: colors.foreground }]}>{children}</Text>
      {action && <Pressable onPress={onAction} accessibilityRole="button" hitSlop={12}><Text style={[styles.sectionAction, { color: colors.primary }]}>{action}</Text></Pressable>}
    </View>
  );
}

export function Button({ label, icon, onPress, kind = 'primary', disabled, style }: { label: string; icon?: IconName; onPress: () => void; kind?: 'primary' | 'quiet' | 'danger'; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  const color = kind === 'primary' ? colors.primaryForeground : kind === 'danger' ? colors.destructive : colors.foreground;
  return (
    <Pressable
      onPress={() => { Haptics.selectionAsync(); onPress(); }}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.button, { backgroundColor: kind === 'primary' ? colors.primary : colors.muted, opacity: disabled ? 0.45 : pressed ? 0.8 : 1 }, style]}
    >
      {icon && <Feather name={icon} size={17} color={color} />}
      <Text style={[styles.buttonText, { color }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

export function Segmented<T extends string>({ options, value, onChange, on }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; /** The surface it sits on. */ on?: 'card' }) {
  const colors = useColors();
  return (
    <View accessibilityRole="radiogroup" style={[styles.segments, { backgroundColor: on === 'card' ? colors.muted : colors.card }]}>
      {options.map(o => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => { Haptics.selectionAsync(); onChange(o.value); }}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            style={[styles.segment, active && { backgroundColor: on === 'card' ? colors.background : colors.muted }]}
          >
            <Text numberOfLines={1} style={[styles.segmentText, { color: active ? colors.foreground : colors.mutedForeground, fontFamily: active ? 'Inter_600SemiBold' : 'Inter_500Medium' }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A bottom sheet. It moves up for the keyboard and scrolls when it is taller than the screen. */
export function Sheet({ title, onClose, children, action }: { title: string; onClose: () => void; children: React.ReactNode; action?: React.ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const Frame = Platform.OS === 'web' ? View : KeyboardAvoidingView;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <Frame behavior="padding" style={styles.sheetFrame}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View style={[styles.sheet, { backgroundColor: colors.card, marginTop: insets.top + 24 }]}>
          <View style={[styles.grabber, { backgroundColor: colors.border }]} />
          <View style={styles.sheetHead}>
            <Text accessibilityRole="header" style={[styles.sheetTitle, { color: colors.foreground }]}>{title}</Text>
            {action}
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={styles.sheetScroll} contentContainerStyle={[styles.sheetBody, { paddingBottom: insets.bottom + 24 }]}>
            {children}
          </ScrollView>
        </View>
      </Frame>
    </Modal>
  );
}

/** One line of a settings-like list. */
export function Row({ icon, iconColor, label, value, valueColor, onPress, last, danger, right }: { icon?: IconName; iconColor?: string; label: string; value?: string; valueColor?: string; onPress?: () => void; last?: boolean; danger?: boolean; right?: React.ReactNode }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress && (() => { Haptics.selectionAsync(); onPress(); })}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={value ? `${label}, ${value}` : label}
      style={({ pressed }) => [styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }, { opacity: pressed ? 0.55 : 1 }]}
    >
      {icon && <Feather name={icon} size={18} color={danger ? colors.destructive : iconColor ?? colors.primary} style={styles.rowIcon} />}
      <Text style={[styles.rowLabel, { color: danger ? colors.destructive : colors.foreground }]} numberOfLines={1}>{label}</Text>
      {!!value && <Text style={[styles.rowValue, { color: valueColor ?? colors.mutedForeground }]} numberOfLines={1}>{value}</Text>}
      {right ?? (onPress && !danger ? <Feather name="chevron-right" size={17} color={colors.notStarted} /> : null)}
    </Pressable>
  );
}

export const STATUS_LABELS: Record<ScriptStatus, string> = { not_started: 'Not started', in_progress: 'In progress', completed: 'Completed' };
export const STATUS_OPTIONS = (Object.keys(STATUS_LABELS) as ScriptStatus[]).map(value => ({ value, label: STATUS_LABELS[value] }));

/** Empty, half and full: the shape tells the status, so it does not depend on colour. */
export function StatusGlyph({ status, size = 20 }: { status: ScriptStatus; size?: number }) {
  const colors = useColors();
  if (status === 'completed') {
    return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.completed, alignItems: 'center', justifyContent: 'center' }}><Feather name="check" size={size * 0.64} color={colors.background} /></View>;
  }
  const color = status === 'in_progress' ? colors.primary : colors.notStarted;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.75, borderColor: color, padding: 2, overflow: 'hidden' }}>
      {status === 'in_progress' && <View style={{ width: (size - 7.5) / 2, height: size - 7.5, backgroundColor: color, borderTopLeftRadius: size, borderBottomLeftRadius: size }} />}
    </View>
  );
}

export function StatusSheet({ status, onPick, onClose }: { status: ScriptStatus; onPick: (s: ScriptStatus) => void; onClose: () => void }) {
  const colors = useColors();
  return (
    <Sheet title="Status" onClose={onClose}>
      <View>
        {STATUS_OPTIONS.map((o, i) => (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: o.value === status }}
            onPress={() => { onClose(); if (o.value !== status) { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); onPick(o.value); } }}
            style={({ pressed }) => [styles.row, i < 2 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }, { opacity: pressed ? 0.55 : 1 }]}
          >
            <StatusGlyph status={o.value} />
            <Text style={[styles.rowLabel, { color: colors.foreground }]}>{o.label}</Text>
            {o.value === status && <Feather name="check" size={18} color={colors.primary} />}
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

/** The round button that starts something new. */
export function NewButton({ icon = 'plus', label, onPress, bottom }: { icon?: IconName; label: string; onPress: () => void; bottom: number }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.fab, { backgroundColor: colors.primary, bottom, transform: [{ scale: pressed ? 0.94 : 1 }] }]}
    >
      <Feather name={icon} size={23} color={colors.primaryForeground} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 4, right: 3, minWidth: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  badgeText: { fontSize: 10, fontFamily: 'Inter_700Bold' },
  header: { flexDirection: 'row', alignItems: 'flex-start', paddingLeft: 20, paddingRight: 8, paddingBottom: 10 },
  headerText: { flex: 1, gap: 2 },
  headerTitle: { fontSize: 32, lineHeight: 42, letterSpacing: -0.9, fontFamily: 'Inter_700Bold' },
  headerSub: { fontSize: 14, fontFamily: 'Inter_400Regular' },
  headerActions: { flexDirection: 'row' },
  section: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 28, paddingBottom: 10 },
  sectionTitle: { fontSize: 20, letterSpacing: -0.4, fontFamily: 'Inter_700Bold' },
  sectionAction: { fontSize: 15, fontFamily: 'Inter_500Medium' },
  button: { minHeight: 48, borderRadius: 24, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  buttonText: { fontSize: 15, fontFamily: 'Inter_600SemiBold' },
  segments: { flexDirection: 'row', borderRadius: 12, padding: 3 },
  segment: { flex: 1, minHeight: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  segmentText: { fontSize: 13 },
  sheetFrame: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(3,12,17,0.5)' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 10, flexShrink: 1, width: '100%', maxWidth: 640, alignSelf: 'center' },
  grabber: { width: 36, height: 5, borderRadius: 3, alignSelf: 'center' },
  sheetHead: { flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 20 },
  sheetTitle: { flex: 1, fontSize: 20, letterSpacing: -0.4, fontFamily: 'Inter_700Bold' },
  sheetScroll: { flexGrow: 0 },
  sheetBody: { paddingHorizontal: 20, paddingTop: 4, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  rowIcon: { width: 22, textAlign: 'center' },
  rowLabel: { flex: 1, fontSize: 16, fontFamily: 'Inter_500Medium' },
  rowValue: { fontSize: 15, maxWidth: '55%', fontFamily: 'Inter_400Regular' },
  fab: { position: 'absolute', right: 20, width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', elevation: 4, shadowColor: '#0C1C26', shadowOpacity: 0.22, shadowRadius: 14, shadowOffset: { width: 0, height: 6 } },
});
