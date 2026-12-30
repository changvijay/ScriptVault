import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useCms } from '@/context/CmsContext';
import { useStore } from '@/context/DataContext';
import { useColors } from '@/hooks/useColors';
import { CmsPromoCard } from './CmsPromoCard';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Button({ label, onPress, kind = 'plain', disabled }: { label: string; onPress: () => void; kind?: 'primary' | 'plain' | 'danger'; disabled?: boolean }) {
  const colors = useColors();
  const color = kind === 'primary' ? colors.primaryForeground : kind === 'danger' ? colors.destructive : colors.foreground;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [styles.button, { backgroundColor: kind === 'primary' ? colors.primary : colors.muted, opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }]}
    >
      <Text style={[styles.buttonText, { color }]}>{label}</Text>
    </Pressable>
  );
}

export function CmsAccountWorkspace() {
  const { account } = useCms();
  return (
    <View style={styles.stack}>
      {!account || account.ended ? <SignIn username={account?.username} /> : null}
      {account ? <Account /> : <CmsPromoCard />}
    </View>
  );
}

function SignIn({ username }: { username?: string }) {
  const colors = useColors();
  const { signIn, syncing } = useCms();
  const [name, setName] = useState(username ?? '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const submit = async () => {
    if (!name.trim() || !password) { setError('Enter your username and password.'); return; }
    setError('');
    try {
      await signIn(name.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign in. Please try again.');
    }
  };

  const input = [styles.input, { color: colors.foreground, backgroundColor: colors.background, borderColor: colors.border }];
  return (
    <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
      <Text style={[styles.title, { color: colors.foreground }]}>{username ? 'Sign in again' : 'For CMS members'}</Text>
      <Text style={[styles.text, { color: colors.mutedForeground }]}>
        {username
          ? 'Your sign-in ended. Your scripts and unsent changes are still on this phone.'
          : 'Use the account you were given for CMS Analytics Studio. ScriptVault works fully without one.'}
      </Text>
      <TextInput style={input} value={name} onChangeText={setName} placeholder="Username or email" placeholderTextColor={colors.mutedForeground} accessibilityLabel="Username or email" autoCapitalize="none" autoCorrect={false} autoComplete="username" />
      <TextInput style={input} value={password} onChangeText={setPassword} placeholder="Password" placeholderTextColor={colors.mutedForeground} accessibilityLabel="Password" secureTextEntry autoCapitalize="none" autoComplete="current-password" onSubmitEditing={() => void submit()} />
      {!!error && <Text accessibilityRole="alert" style={[styles.text, { color: colors.destructive }]}>{error}</Text>}
      <Button kind="primary" label={syncing ? 'Signing in…' : 'Sign in'} onPress={() => void submit()} disabled={syncing} />
    </View>
  );
}

function Account() {
  const colors = useColors();
  const { state } = useStore();
  const { account, pending, notUploaded, syncing, sync, uploadLocal, signOut, message } = useCms();
  const [leaving, setLeaving] = useState(false);
  if (!account) return null;

  const { script, folder, goal, todo } = notUploaded;
  const local = [script && plural(script, 'script'), folder && plural(folder, 'folder'), goal && plural(goal, 'goal'), todo && plural(todo, 'to-do')].filter(Boolean).join(', ');
  const refused = pending.filter(p => p.error);
  const nameOf = (kind: string, key: string) =>
    kind === 'script' ? state.scripts.find(s => s.id === key)?.title
      : kind === 'goal' ? state.goals.find(g => g.id === key)?.title
        : kind === 'todo' ? state.todos.find(t => t.id === key)?.text
          : [...state.folders, ...state.categories].find(f => f.id === key)?.name;

  return (
    <>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.title, { color: colors.foreground }]}>{account.username}</Text>
        <Text style={[styles.text, { color: colors.mutedForeground }]}>
          {account.lastSyncedAt ? `Last synced ${new Date(account.lastSyncedAt).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : 'Not synced yet'}
          {pending.length ? ` · ${plural(pending.length, 'change')} not live yet` : ''}
        </Text>
        {message && <Text style={[styles.text, { color: message.error ? colors.destructive : colors.completed }]}>{message.text}</Text>}
        {!account.ended && <Button kind="primary" label={syncing ? 'Syncing…' : 'Sync now'} onPress={() => void sync()} disabled={syncing} />}
      </View>

      {!!local && !account.ended && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.title, { color: colors.foreground }]}>Only on this phone</Text>
          <Text style={[styles.text, { color: colors.mutedForeground }]}>
            {local}. Add them to your CMS account? If you don’t, they stay here, and each one is sent only once you edit it.
          </Text>
          <Button label="Add to CMS" onPress={() => void uploadLocal()} disabled={syncing} />
        </View>
      )}

      {refused.length > 0 && (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.destructive + '50' }]}>
          <Text style={[styles.title, { color: colors.foreground }]}>Could not go live</Text>
          {refused.map(p => (
            <View key={`${p.kind}:${p.key}`} style={styles.refused}>
              <Feather name="alert-circle" size={14} color={colors.destructive} style={{ marginTop: 3 }} />
              <Text style={[styles.text, { color: colors.mutedForeground, flex: 1 }]}>
                <Text style={{ color: colors.foreground, fontFamily: 'Inter_500Medium' }}>{nameOf(p.kind, p.key) || 'Deleted item'}</Text>: {p.error}
              </Text>
            </View>
          ))}
        </View>
      )}

      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        {!leaving ? <Button label="Sign out" onPress={() => setLeaving(true)} disabled={syncing} /> : (
          <>
            <Text style={[styles.title, { color: colors.foreground }]}>Sign out of CMS?</Text>
            <Text style={[styles.text, { color: pending.length ? colors.destructive : colors.mutedForeground }]}>
              {pending.length
                ? `${plural(pending.length, 'change')} not live yet. Sync first, or keep the scripts on this phone. If you remove them, unsent edits are lost.`
                : 'Your scripts stay in CMS. Keep a copy on this phone too?'} Your streak stays.
            </Text>
            <Button label="Sign out, keep the scripts here" onPress={() => void signOut(true)} disabled={syncing} />
            <Button kind="danger" label="Sign out and remove them from this phone" onPress={() => void signOut(false)} disabled={syncing} />
            <Button label="Cancel" onPress={() => setLeaving(false)} />
          </>
        )}
        {syncing && leaving && <ActivityIndicator color={colors.primary} />}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 14 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 12 },
  title: { fontSize: 16, fontFamily: 'Inter_600SemiBold' },
  text: { fontSize: 13, lineHeight: 19, fontFamily: 'Inter_400Regular' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, minHeight: 48, fontSize: 15, fontFamily: 'Inter_400Regular' },
  button: { minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  buttonText: { fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  refused: { flexDirection: 'row', gap: 8 },
});
