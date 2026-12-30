import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useData } from '@/context/DataContext';
import type { Script } from '@/types';
import { getStreak, type ActivityLog } from '@/utils/activity';
import { dayKey, parseDay } from '@/utils/dates';
import type { NextScriptProps } from '@/widgets/NextScriptWidget';

const day = (key: string) => parseDay(key).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function widgetProps(scripts: Script[], activity: ActivityLog): NextScriptProps {
  const next = scripts
    .filter(s => s.status !== 'completed' && s.deadline && s.deadline >= dayKey())
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!))[0];
  const { current } = getStreak(activity);
  const lastWrote = Object.keys(activity).filter(d => activity[d].writes > 0).sort().pop();
  return {
    due: next ? `Due ${day(next.deadline!)}` : 'Nothing due',
    title: next?.title ?? 'Write something new',
    streak: current > 0 && lastWrote ? `${current}-day streak, last wrote ${day(lastWrote)}` : 'Write today to start a streak',
    url: next ? `scriptvault://script/${next.id}` : 'scriptvault://script/new',
  };
}

/** Keeps the Android home-screen widget up to date while the app is open. It never uses the network. */
export function HomeScreenWidget() {
  const { scripts, activity } = useData();
  const props = JSON.stringify(widgetProps(scripts, activity));

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    try {
      // Loaded here, so a build without the widget's native part (Expo Go) still runs.
      const widget = (require('@/widgets/NextScriptWidget') as typeof import('@/widgets/NextScriptWidget')).default;
      widget.updateSnapshot(JSON.parse(props) as NextScriptProps);
    } catch (err) {
      console.warn('Home-screen widget not updated', err);
    }
  }, [props]);
  return null;
}
