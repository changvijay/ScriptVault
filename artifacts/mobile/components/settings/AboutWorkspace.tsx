import React from 'react';
import { View, Text, StyleSheet, Pressable, Alert, Platform } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useColors } from '@/hooks/useColors';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import Constants from 'expo-constants';

const FEEDBACK_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSdH7f8Qt_fRipwKZP5B7W0Ft-T4-Fug6G-dx7eZjVUn6BNwUg/viewform?usp=publish-editor';

const PRIVACY = [
  'Your scripts, goals, to-dos and AI keys are stored on this phone.',
  'If you sign in to a CMS account, your scripts, folders, categories, goals and to-dos are sent to the CMS over a secure connection when you tap Sync, and stay there until you delete them.',
  'If you use the AI tools, the text you send goes to the AI provider you chose, with your own key.',
  'Without a CMS account or AI, ScriptVault sends your writing nowhere. Your phone’s own backup, if it is on, may include it.',
].join('\n\n');

interface AboutWorkspaceProps {
  scriptCount: number;
  goalCount: number;
  categoryCount: number;
  onResetApp: () => void;
}

export function AboutWorkspace({
  scriptCount,
  goalCount,
  categoryCount,
  onResetApp,
}: AboutWorkspaceProps) {
  const colors = useColors();

  const handleOpenFeedback = async () => {
    try {
      if (Platform.OS === 'web') {
        window.open(FEEDBACK_URL, '_blank');
      } else {
        await WebBrowser.openBrowserAsync(FEEDBACK_URL);
      }
    } catch (_) {
      Linking.openURL(FEEDBACK_URL);
    }
  };

  const handleConfirmReset = () => {
    Alert.alert(
      'Erase everything on this phone?',
      'This will permanently delete all stored scripts, goals, to-dos, categories, and AI settings from your device. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Erase everything',
          style: 'destructive',
          onPress: onResetApp,
        },
      ],
    );
  };

  return (
    <View style={styles.container}>
      {/* Stats overview card */}
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderRadius: colors.radius,
          },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: 'Inter_600SemiBold' }]}>
          Your library
        </Text>
        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <Text style={[styles.statNum, { color: colors.primary, fontFamily: 'Inter_700Bold' }]}>{scriptCount}</Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground, fontFamily: 'Inter_400Regular' }]}>
              Script{scriptCount !== 1 ? 's' : ''}
            </Text>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.statItem}>
            <Text style={[styles.statNum, { color: colors.primary, fontFamily: 'Inter_700Bold' }]}>{goalCount}</Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground, fontFamily: 'Inter_400Regular' }]}>
              Goal{goalCount !== 1 ? 's' : ''}
            </Text>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.statItem}>
            <Text style={[styles.statNum, { color: colors.primary, fontFamily: 'Inter_700Bold' }]}>{categoryCount}</Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground, fontFamily: 'Inter_400Regular' }]}>
              Categor{categoryCount !== 1 ? 'ies' : 'y'}
            </Text>
          </View>
        </View>
      </View>

      {/* Share Feedback Card */}
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderRadius: colors.radius,
          },
        ]}
      >
        <View style={styles.aboutHeader}>
          <View style={[styles.infoIconCircle, { backgroundColor: colors.primary + '20' }]}>
            <Feather name="message-square" size={18} color={colors.primary} />
          </View>
          <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: 'Inter_600SemiBold' }]}>
            Feedback and ideas
          </Text>
        </View>
        <Text style={[styles.aboutText, { color: colors.mutedForeground, fontFamily: 'Inter_400Regular' }]}>
          Have ideas, feature requests, or bug reports? We would love to hear from you. Help us build the ultimate scriptwriting workspace.
        </Text>
        <Pressable
          onPress={handleOpenFeedback}
          accessibilityRole="button"
          accessibilityLabel="Open feedback form"
          style={({ pressed }) => [
            styles.feedbackBtn,
            {
              backgroundColor: pressed ? colors.primary + '25' : colors.primary + '15',
              borderColor: colors.primary + '40',
              borderRadius: colors.radius,
            },
          ]}
        >
          <Feather name="message-circle" size={16} color={colors.primary} />
          <Text style={[styles.feedbackBtnText, { color: colors.primary, fontFamily: 'Inter_600SemiBold' }]}>
            Send feedback
          </Text>
          <Feather name="external-link" size={14} color={colors.primary} />
        </Pressable>
      </View>

      {/* About Application Card */}
      <View
        style={[
          styles.card,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            borderRadius: colors.radius,
          },
        ]}
      >
        <View style={styles.aboutHeader}>
          <View style={[styles.infoIconCircle, { backgroundColor: colors.primary + '1A' }]}>
            <Feather name="info" size={18} color={colors.primary} />
          </View>
          <Text style={[styles.sectionTitle, { color: colors.foreground, fontFamily: 'Inter_600SemiBold' }]}>
            About ScriptVault
          </Text>
        </View>

        <Text style={[styles.aboutText, { color: colors.mutedForeground, fontFamily: 'Inter_400Regular' }]}>
          ScriptVault keeps your scripts, goals and to-dos on this phone and works without an account. CMS Analytics Studio members can sign in to sync them.
        </Text>

        <View style={styles.linkRow}>
          <Pressable
            accessibilityRole="link"
            onPress={() => Alert.alert('Privacy Policy', PRIVACY)}
          >
            <Text style={[styles.linkText, { color: colors.primary, fontFamily: 'Inter_500Medium' }]}>
              Privacy Policy
            </Text>
          </Pressable>
          <Text style={{ color: colors.mutedForeground }}>•</Text>
          <Pressable
            accessibilityRole="link"
            onPress={() => Alert.alert('Terms of Service', 'ScriptVault is provided as-is for writing scripts, with optional AI tools and an optional CMS account.')}
          >
            <Text style={[styles.linkText, { color: colors.primary, fontFamily: 'Inter_500Medium' }]}>
              Terms of Service
            </Text>
          </Pressable>
          <Text style={{ color: colors.mutedForeground }}>•</Text>
          <Pressable
            accessibilityRole="link"
            onPress={handleOpenFeedback}
          >
            <Text style={[styles.linkText, { color: colors.primary, fontFamily: 'Inter_500Medium' }]}>
              Feedback form
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.versionText, { color: colors.mutedForeground + '90', fontFamily: 'Inter_400Regular' }]}>
          Version {Constants.expoConfig?.version ?? ''}
        </Text>
      </View>

      {/* Danger Zone Card */}
      <View
        style={[
          styles.card,
          styles.dangerCard,
          {
            backgroundColor: '#EF4444' + '0C',
            borderColor: '#EF4444' + '35',
            borderRadius: colors.radius,
          },
        ]}
      >
        <View style={styles.dangerRow}>
          <View style={styles.dangerTextGroup}>
            <Text style={[styles.dangerTitle, { color: '#EF4444', fontFamily: 'Inter_600SemiBold' }]}>
              Erase everything
            </Text>
            <Text style={[styles.dangerSubtitle, { color: colors.mutedForeground, fontFamily: 'Inter_400Regular' }]}>
              Permanently erase all local scripts, categories, goals, and settings.
            </Text>
          </View>
          <Pressable
            onPress={handleConfirmReset}
            accessibilityRole="button"
            accessibilityLabel="Erase everything"
            style={({ pressed }) => [
              styles.resetBtn,
              {
                borderColor: '#EF4444' + '60',
                backgroundColor: pressed ? '#EF4444' + '25' : 'transparent',
                borderRadius: colors.radius,
              },
            ]}
          >
            <Text style={[styles.resetBtnText, { color: '#EF4444', fontFamily: 'Inter_600SemiBold' }]}>
              Erase
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 16,
  },
  card: {
    padding: 20,
    borderWidth: 1,
    gap: 14,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '600',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 4,
  },
  statNum: {
    fontSize: 26,
    fontWeight: '700',
  },
  statLabel: {
    fontSize: 12,
    marginTop: 2,
  },
  divider: {
    width: 1,
    height: 38,
  },
  aboutHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  infoIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  aboutText: {
    fontSize: 13,
    lineHeight: 20,
  },
  feedbackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    marginTop: 2,
  },
  feedbackBtnText: {
    fontSize: 14,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  linkText: {
    fontSize: 13,
  },
  versionText: {
    fontSize: 11,
    marginTop: 2,
  },
  dangerCard: {
    padding: 18,
  },
  dangerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  dangerTextGroup: {
    flex: 1,
    gap: 4,
  },
  dangerTitle: {
    fontSize: 15,
  },
  dangerSubtitle: {
    fontSize: 12,
    lineHeight: 17,
  },
  resetBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
  },
  resetBtnText: {
    fontSize: 13,
  },
});
