import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Sheet } from '@/components/ui';
import { PALETTE } from '@/constants/palette';
import { useData } from '@/context/DataContext';
import { useColors } from '@/hooks/useColors';
import type { Folder } from '@/types';

/** Creates a folder, or edits and deletes one. */
export function FolderEditModal({ folder, onClose, onCreated, onDeleted }: { folder?: Folder; onClose: () => void; onCreated?: (f: Folder) => void; onDeleted?: () => void }) {
  const colors = useColors();
  const { folders, scripts, createFolder, updateFolder, deleteFolder } = useData();
  const [name, setName] = useState(folder?.name ?? '');
  const [color, setColor] = useState(folder?.color ?? PALETTE[folders.length % PALETTE.length]);
  const [deleting, setDeleting] = useState(false);

  const trimmed = name.trim();
  const taken = folders.some(f => f.id !== folder?.id && f.name.toLowerCase() === trimmed.toLowerCase());
  const inside = folder ? scripts.filter(s => s.folderId === folder.id).length : 0;

  const save = async () => {
    if (!trimmed || taken) return;
    if (folder) await updateFolder(folder.id, { name: trimmed, color });
    else onCreated?.(await createFolder(trimmed, color));
    onClose();
  };
  const remove = async (withScripts: boolean) => {
    if (!folder) return;
    await deleteFolder(folder.id, withScripts);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    onDeleted?.();
    onClose();
  };

  if (deleting) {
    return (
      <Sheet title={`Delete “${folder?.name}”?`} onClose={onClose}>
        <Text style={[styles.text, { color: colors.mutedForeground }]}>
          {inside ? `It has ${inside} ${inside === 1 ? 'script' : 'scripts'} inside.` : 'It has no scripts inside.'}
        </Text>
        <Action label={inside ? 'Delete the folder, keep the scripts' : 'Delete the folder'} onPress={() => void remove(false)} />
        {inside > 0 && <Action danger label={`Delete the folder and its ${inside === 1 ? 'script' : `${inside} scripts`}`} onPress={() => void remove(true)} />}
        <Action label="Cancel" onPress={onClose} />
      </Sheet>
    );
  }
  return (
    <Sheet title={folder ? 'Edit folder' : 'New folder'} onClose={onClose}>
      <TextInput
        value={name} onChangeText={setName} maxLength={60} autoFocus={!folder} placeholder="Folder name" placeholderTextColor={colors.mutedForeground}
        accessibilityLabel="Folder name" onSubmitEditing={() => void save()}
        style={[styles.input, { color: colors.foreground, backgroundColor: colors.background, borderColor: taken ? colors.destructive : colors.border }]}
      />
      {taken && <Text style={[styles.text, { color: colors.destructive }]}>You already have a folder with this name.</Text>}
      <View style={styles.palette}>
        {PALETTE.map(c => (
          <Pressable key={c} onPress={() => setColor(c)} accessibilityRole="radio" accessibilityState={{ checked: c === color }} accessibilityLabel={`Colour ${c}`} style={[styles.swatch, { backgroundColor: c }]}>
            {c === color && <Feather name="check" size={16} color="#FFF" />}
          </Pressable>
        ))}
      </View>
      <Action primary label={folder ? 'Save' : 'Create folder'} onPress={() => void save()} disabled={!trimmed || taken} />
      {folder && <Action danger label="Delete folder" onPress={() => setDeleting(true)} />}
    </Sheet>
  );
}

/** Chooses where scripts go. `null` is no folder. */
export function FolderPickerModal({ current, onPick, onClose }: { current?: string | null; onPick: (folderId: string | null) => void; onClose: () => void }) {
  const colors = useColors();
  const { folders } = useData();
  const [creating, setCreating] = useState(false);
  const pick = (id: string | null) => { Haptics.selectionAsync(); onPick(id); onClose(); };

  if (creating) return <FolderEditModal onClose={() => setCreating(false)} onCreated={f => pick(f.id)} />;
  return (
    <Sheet title="Move to folder" onClose={onClose}>
      <View>
        {[{ id: null, name: 'No folder', color: colors.mutedForeground }, ...folders].map(f => (
          <Pressable key={f.id ?? 'none'} onPress={() => pick(f.id)} accessibilityRole="button" style={({ pressed }) => [styles.row, { borderBottomColor: colors.border, opacity: pressed ? 0.6 : 1 }]}>
            <Feather name={f.id ? 'folder' : 'inbox'} size={18} color={f.color} />
            <Text style={[styles.rowText, { color: colors.foreground }]} numberOfLines={1}>{f.name}</Text>
            {current !== undefined && (current ?? null) === f.id && <Feather name="check" size={18} color={colors.primary} />}
          </Pressable>
        ))}
      </View>
      <Action label="New folder" onPress={() => setCreating(true)} />
    </Sheet>
  );
}

function Action({ label, onPress, primary, danger, disabled }: { label: string; onPress: () => void; primary?: boolean; danger?: boolean; disabled?: boolean }) {
  const colors = useColors();
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" style={({ pressed }) => [styles.action, { backgroundColor: primary ? colors.primary : colors.muted, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }]}>
      <Text style={[styles.actionText, { color: primary ? colors.primaryForeground : danger ? colors.destructive : colors.foreground }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, minHeight: 48, fontSize: 15, fontFamily: 'Inter_400Regular' },
  palette: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 50, borderBottomWidth: StyleSheet.hairlineWidth },
  rowText: { flex: 1, fontSize: 15, fontFamily: 'Inter_500Medium' },
  action: { minHeight: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  actionText: { fontSize: 14, fontFamily: 'Inter_600SemiBold' },
});
