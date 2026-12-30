import React from 'react';
import { Pressable, Text, StyleSheet, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import * as Haptics from 'expo-haptics';

interface Props {
  label: string;
  active: boolean;
  onPress: () => void;
  color?: string;
}

export function FilterChip({ label, active, onPress, color }: Props) {
  const colors = useColors();

  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync();
        onPress();
      }}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: active ? colors.foreground : colors.muted,
          opacity: pressed ? 0.75 : 1,
          borderRadius: 20,
        },
      ]}
    >
      {color && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />}
      <Text
        style={[
          styles.label,
          {
            color: active ? colors.background : colors.foreground,
            fontFamily: active ? 'Inter_600SemiBold' : 'Inter_500Medium',
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 40,
    paddingHorizontal: 16,
  },
  label: {
    fontSize: 14,
  },
});
