import React from 'react';
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { readingType, type Block } from '@/services/reading';

interface Props {
  blocks: Block[];
  size: number;
  color: string;
  quiet: string;
  sans?: boolean;
  spacing?: number;
  /** With focus on, every line but this one steps back. */
  active?: number | null;
  onBlockLayout?: (index: number, y: number, height: number) => void;
}

export function ScriptText({ blocks, size, color, quiet, sans, spacing, active = null, onBlockLayout }: Props) {
  return blocks.map((b, i) => {
    const heading = b.kind === 'heading';
    const text = b.spans.map(s => s.text).join('');
    const base = readingType(text, heading ? Math.round(size * 1.08) : size, { sans, spacing, bold: heading });
    return (
      <View
        key={i}
        onLayout={onBlockLayout && ((e: LayoutChangeEvent) => onBlockLayout(i, e.nativeEvent.layout.y, e.nativeEvent.layout.height))}
        style={{ marginTop: i === 0 ? 0 : heading ? size * 1.5 : b.gap ? size * 0.95 : size * 0.35, opacity: active === null || active === i ? 1 : 0.28 }}
      >
        {b.kind === 'rule' ? <View style={[styles.rule, { backgroundColor: quiet }]} /> : (
          <View style={styles.line}>
            {b.kind === 'bullet' && <View style={[styles.dot, { backgroundColor: quiet, marginTop: (base.lineHeight ?? 0) / 2 - 1 }]} />}
            <Text accessibilityRole={heading ? 'header' : undefined} style={[base, styles.text, { color }]}>
              {b.spans.map((s, j) => s.bold || s.italic
                ? <Text key={j} style={readingType(text, size, { sans, spacing, bold: s.bold, italic: s.italic })}>{s.text}</Text>
                : s.text)}
            </Text>
          </View>
        )}
      </View>
    );
  });
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', gap: 14 },
  text: { flex: 1 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: 8 },
});
