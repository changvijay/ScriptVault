import { Platform } from 'react-native';
import { File, Paths } from 'expo-file-system';
import type { AppState } from '@/services/store/model';

/** A copy of everything on the phone, made before the first sync with a CMS account changes anything. */
export async function backupBeforeLinking(state: AppState) {
  if (Platform.OS === 'web') return;
  const { scripts, folders, categories, goals, todos, activity } = state;
  const file = new File(Paths.document, `before-cms-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.json`);
  await file.write(JSON.stringify({ scripts, folders, categories, goals, todos, activity }));
}
