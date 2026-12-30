import React from 'react';
import { StyleSheet, View } from 'react-native';
import { NextDeadlineWidget } from './NextDeadlineWidget';
import { QuickCaptureWidget } from './QuickCaptureWidget';
import { TodayFocusWidget } from './TodayFocusWidget';
import { WeeklyProgressWidget } from './WeeklyProgressWidget';
import { WritingStreakWidget } from './WritingStreakWidget';

export function DashboardWidgets() {
  return (
    <View style={styles.stack}>
      <QuickCaptureWidget />
      <TodayFocusWidget />
      <View style={styles.pair}>
        <View style={styles.half}>
          <WritingStreakWidget />
        </View>
        <View style={styles.half}>
          <NextDeadlineWidget />
        </View>
      </View>
      <WeeklyProgressWidget />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { marginHorizontal: 16, gap: 10 },
  pair: { flexDirection: 'row', gap: 10 },
  half: { flex: 1, minWidth: 0 },
});
