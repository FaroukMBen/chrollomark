import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmModal } from '@/components/ui/confirm-modal';
import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, MatureTones, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { api } from '@/services/api';
import { useAuth } from '@/store/AuthContext';
import { useTheme } from '@/store/ThemeContext';
import { useToast } from '@/store/ToastContext';
import { useUpdate } from '@/store/UpdateContext';

export default function ProfileScreen() {
  const { user, isAuthenticated, logout, updateUser } = useAuth();
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;
  const router = useRouter();
  const { themeMode, setThemeMode } = useTheme();
  const { showToast } = useToast();

  const [stats, setStats] = useState<any>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editUsername, setEditUsername] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editAvatar, setEditAvatar] = useState<string | null>(null);
  const [editAvatarMeta, setEditAvatarMeta] = useState<{ name?: string; mimeType?: string } | null>(null);
  const [avatarError, setAvatarError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLogoutConfirmVisible, setIsLogoutConfirmVisible] = useState(false);

  const {
    updateInfo,
    releaseInfo,
    checkingUpdate,
    applyingUpdate,
    downloadProgress,
    checkForUpdates,
    applyUpdate,
    APP_VERSION,
  } = useUpdate();

  useEffect(() => {
    if (user) {
      setEditUsername(user.username);
      setEditBio(user.bio || '');
      setEditAvatar(user.avatar || null);
      setAvatarError(false);
    }
  }, [user]);

  const loadData = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const statsData = await api.getProgressStats();
      setStats(statsData);
    } catch (error) {
      console.log('Error:', error);
    }
  }, [isAuthenticated]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const handleSync = async () => {
    try {
      const count = await api.syncMutations();
      showToast({ message: `Synced ${count} changes!`, type: 'success' });
      await loadData();
    } catch (e: any) {
      showToast({ message: `Sync failed: ${e.message}`, type: 'error' });
    }
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      setEditAvatar(asset.uri);
      setEditAvatarMeta({
        name: asset.fileName || undefined,
        mimeType: asset.mimeType || undefined,
      });
    }
  };

  const saveProfile = async () => {
    setIsSaving(true);
    try {
      const formData = new FormData();
      if (editUsername !== user?.username) formData.append('username', editUsername.trim());
      if (editBio !== user?.bio) formData.append('bio', editBio.trim());

      if (editAvatar && editAvatar !== user?.avatar) {
        if (Platform.OS === 'web' && (editAvatar.startsWith('blob:') || editAvatar.startsWith('data:'))) {
          const blob = await fetch(editAvatar).then((r) => r.blob());
          const ext = (blob.type && blob.type.split('/')[1]) || 'jpeg';
          formData.append('avatar', blob, editAvatarMeta?.name || `avatar.${ext}`);
        } else if (editAvatar.startsWith('file://') || editAvatar.startsWith('content://')) {
          const rawName = editAvatarMeta?.name || editAvatar.split('/').pop() || 'avatar.jpg';
          const match = /\.(\w+)$/.exec(rawName);
          let fileType = editAvatarMeta?.mimeType || (match ? `image/${match[1].toLowerCase()}` : 'image/jpeg');
          if (fileType === 'image/jpg') fileType = 'image/jpeg';
          if (!fileType.startsWith('image/')) fileType = 'image/jpeg';
          const filename = match ? rawName : `${rawName}.jpg`;
          formData.append('avatar', { uri: editAvatar, name: filename, type: fileType } as any);
        } else {
          formData.append('avatar', editAvatar.trim());
        }
      }

      const updatedUser = await api.updateProfile(formData);
      updateUser(updatedUser);
      setEditAvatarMeta(null);
      setIsEditing(false);
      showToast({ message: 'Profile updated!', type: 'success' });
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  const completionRate =
    stats && stats.totalStories > 0 ? Math.round((stats.completed / stats.totalStories) * 100) : 0;

  if (!isAuthenticated) {
    return (
      <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
        <View style={styles.unauthCenter}>
          <View style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab, padding: 26, alignItems: 'center', gap: 10 }]}>
            <IconSymbol name="person.crop.circle" size={44} color={MatureTones.umber.highlight} />
            <Text style={[styles.welcomeTitle, { color: surface.ink }]}>Welcome to ChrolloMark</Text>
            <Text style={[styles.emptyText, { color: surface.inkMuted }]}>
              Sign in to manage your profile, stats, and preferences.
            </Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const overviewStats = [
    { label: 'Chapters', value: stats?.totalChaptersRead ?? 0, tone: MatureTones.plum },
    { label: 'Favorites', value: stats?.favorites ?? 0, tone: MatureTones.crimson },
    { label: 'Done %', value: `${completionRate}%`, tone: MatureTones.mineral },
    { label: 'This Week', value: stats?.readThisWeek ?? 0, tone: MatureTones.umber },
  ];

  const statusBreakdown = [
    { label: 'Total', value: stats?.totalStories ?? 0, tone: MatureTones.graphite },
    { label: 'Reading', value: stats?.reading ?? 0, tone: MatureTones.plum },
    { label: 'Completed', value: stats?.completed ?? 0, tone: MatureTones.mineral },
    { label: 'Planned', value: stats?.planToRead ?? 0, tone: MatureTones.slate },
    { label: 'On Hold', value: stats?.onHold ?? 0, tone: MatureTones.umber },
    { label: 'Dropped', value: stats?.dropped ?? 0, tone: MatureTones.crimson },
  ];

  const ActionRow = ({
    icon,
    iconColor,
    label,
    rightText,
    rightColor,
    onPress,
    disabled,
    isLast,
    danger,
  }: {
    icon: any;
    iconColor: string;
    label: string;
    rightText?: string;
    rightColor?: string;
    onPress: () => void;
    disabled?: boolean;
    isLast?: boolean;
    danger?: boolean;
  }) => (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.menuRow,
        !isLast && { borderBottomWidth: 1.5, borderBottomColor: surface.border },
      ]}>
      <IconSymbol name={icon} size={16} color={iconColor} />
      <Text style={[styles.menuLabel, { color: danger ? MatureTones.crimson.highlight : surface.ink }]}>
        {label}
      </Text>
      {rightText ? (
        <Text style={[styles.menuRightText, { color: rightColor || surface.inkMuted }]}>{rightText}</Text>
      ) : (
        <IconSymbol name="chevron.right" size={14} color={danger ? MatureTones.crimson.highlight : surface.inkMuted} />
      )}
    </TouchableOpacity>
  );

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={MatureTones.umber.highlight} />}
        contentContainerStyle={styles.scrollContent}>

        {/* ─── PROFILE IDENTITY BENTO BOX ─── */}
        <View
          style={[
            styles.brutalCard,
            { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
          ]}>
          {/* Top Row: [ Avatar ] | [ Name / Email ] | [ Edit ] */}
          <View style={[styles.profileTopRow, { borderBottomColor: surface.border }]}>
            {isEditing ? (
              <TouchableOpacity
                onPress={pickImage}
                style={[styles.avatarCell, { backgroundColor: MatureTones.plum.base, borderRightColor: surface.border }]}>
                {editAvatar ? (
                  <Image source={{ uri: api.resolveImageUrl(editAvatar) }} style={StyleSheet.absoluteFill} contentFit="cover" />
                ) : (
                  <IconSymbol name="photo" size={26} color="#fff5ff" />
                )}
                <View style={[styles.editBadge, { backgroundColor: MatureTones.umber.highlight }]}>
                  <IconSymbol name="pencil" size={10} color="#141218" />
                </View>
              </TouchableOpacity>
            ) : (
              <View style={[styles.avatarCell, { backgroundColor: MatureTones.plum.highlight, borderRightColor: surface.border }]}>
                {user?.avatar && !avatarError ? (
                  <Image
                    source={{ uri: api.resolveImageUrl(user.avatar) }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                    onError={() => setAvatarError(true)}
                  />
                ) : (
                  <Text style={styles.avatarText}>{user?.username?.[0]?.toUpperCase()}</Text>
                )}
              </View>
            )}

            <View style={styles.profileInfoCell}>
              {isEditing ? (
                <TextInput
                  style={[styles.editInput, { backgroundColor: surface.blockRecessed, borderColor: surface.border, color: surface.ink }]}
                  value={editUsername}
                  onChangeText={setEditUsername}
                  placeholder="Username"
                  placeholderTextColor={surface.inkDim}
                />
              ) : (
                <>
                  <Text style={[styles.profileName, { color: surface.ink }]} numberOfLines={1}>
                    {user?.username}
                  </Text>
                  <Text style={[styles.profileEmail, { color: surface.inkMuted }]} numberOfLines={1}>
                    {user?.email}
                  </Text>
                </>
              )}
            </View>

            {!isEditing && (
              <TouchableOpacity
                style={[styles.editIconCell, { backgroundColor: surface.blockElevated, borderLeftColor: surface.border }]}
                onPress={() => setIsEditing(true)}>
                <IconSymbol name="pencil" size={16} color={surface.ink} />
              </TouchableOpacity>
            )}
          </View>

          {/* Bio / Edit Actions / View Public Profile */}
          {isEditing ? (
            <View>
              <View style={{ padding: 14 }}>
                <TextInput
                  style={[styles.editInput, styles.textArea, { backgroundColor: surface.blockRecessed, borderColor: surface.border, color: surface.ink }]}
                  value={editBio}
                  onChangeText={setEditBio}
                  placeholder="Write a short bio..."
                  placeholderTextColor={surface.inkDim}
                  multiline
                />
              </View>
              <View style={[styles.editFooterRow, { borderTopColor: surface.border }]}>
                <TouchableOpacity
                  style={[styles.editFooterBtn, { backgroundColor: surface.blockElevated, borderRightWidth: 1.5, borderRightColor: surface.border }]}
                  onPress={() => setIsEditing(false)}>
                  <Text style={{ color: surface.ink, fontWeight: '800', fontSize: 13 }}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.editFooterBtn, { backgroundColor: MatureTones.plum.highlight }]}
                  onPress={saveProfile}>
                  <Text style={{ color: '#fff5ff', fontWeight: '900', fontSize: 13 }}>
                    {isSaving ? 'Saving...' : 'Save Changes'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <>
              {user?.bio ? (
                <View style={[styles.bioCell, { borderBottomColor: surface.border }]}>
                  <Text style={[styles.bioText, { color: surface.inkMuted }]}>{user.bio}</Text>
                </View>
              ) : null}
              <TouchableOpacity
                style={[styles.publicProfileBar, { backgroundColor: surface.blockElevated }]}
                onPress={() => user?._id && router.push(`/user/${user._id}` as any)}>
                <IconSymbol name="eye.fill" size={14} color={MatureTones.plum.highlight} />
                <Text style={[styles.publicProfileText, { color: surface.ink }]}>View Public Profile</Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        {/* ─── STATS OVERVIEW + STATUS BREAKDOWN (Flush Bento Table) ─── */}
        {stats && (
          <View
            style={[
              styles.brutalCard,
              { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
            ]}>
            <View style={[styles.overviewRow, { borderBottomColor: surface.border }]}>
              {overviewStats.map((stat, i) => (
                <View
                  key={stat.label}
                  style={[
                    styles.overviewCell,
                    i < 3 && { borderRightWidth: 1.5, borderRightColor: surface.border },
                    { backgroundColor: stat.tone.base },
                  ]}>
                  <Text style={[styles.overviewValue, { color: stat.tone.highlight }]}>{stat.value}</Text>
                  <Text style={[styles.overviewLabel, { color: stat.tone.text }]}>{stat.label}</Text>
                </View>
              ))}
            </View>

            <View style={styles.statusMatrix}>
              {statusBreakdown.map((st, idx) => (
                <View
                  key={st.label}
                  style={[
                    styles.statusMatrixCell,
                    idx % 3 < 2 && { borderRightWidth: 1.5, borderRightColor: surface.border },
                    idx < 3 && { borderBottomWidth: 1.5, borderBottomColor: surface.border },
                  ]}>
                  <Text style={[styles.statusVal, { color: st.tone.highlight }]}>{st.value}</Text>
                  <Text style={[styles.statusLbl, { color: surface.inkMuted }]}>{st.label}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* ─── UPDATE AVAILABLE ─── */}
        {updateInfo && (
          <View
            style={[
              styles.brutalCard,
              { backgroundColor: surface.block, borderColor: updateInfo.mandatory ? MatureTones.crimson.highlight : MatureTones.terracotta.highlight, shadowColor: surface.cardSlab },
            ]}>
            <View
              style={[
                styles.sectionHeaderCell,
                {
                  backgroundColor: updateInfo.mandatory ? MatureTones.crimson.base : MatureTones.terracotta.base,
                  borderBottomColor: surface.border,
                },
              ]}>
              <Text style={[styles.sectionHeaderTitle, { color: '#fff5ff' }]}>
                {updateInfo.mandatory ? 'MANDATORY UPDATE' : 'UPDATE AVAILABLE'}
              </Text>
              <Text style={[styles.menuRightText, { color: '#ffc64d' }]}>v{updateInfo.version}</Text>
            </View>
            {updateInfo.changelog?.length > 0 && (
              <View style={{ padding: 14, gap: 4 }}>
                {updateInfo.changelog.map((item, i) => (
                  <Text key={i} style={{ fontSize: 12, color: surface.inkMuted, lineHeight: 17 }}>
                    • {item}
                  </Text>
                ))}
              </View>
            )}
            <TouchableOpacity
              disabled={applyingUpdate}
              onPress={() => applyUpdate()}
              style={[
                styles.updateActionBar,
                {
                  backgroundColor: updateInfo.mandatory ? MatureTones.crimson.highlight : MatureTones.terracotta.highlight,
                  borderTopColor: surface.border,
                  opacity: applyingUpdate ? 0.6 : 1,
                },
              ]}>
              <Text style={styles.updateActionText}>
                {applyingUpdate
                  ? downloadProgress > 0
                    ? `Downloading ${Math.round(downloadProgress * 100)}%`
                    : 'Applying Update...'
                  : updateInfo.isOTA
                    ? 'Agree & Update Now'
                    : 'Install Latest APK'}
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ─── DEVELOPER HUB ─── */}
        <View style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab }]}>
          <View style={[styles.sectionHeaderCell, { backgroundColor: surface.deckSurface, borderBottomColor: surface.border }]}>
            <Text style={[styles.sectionHeaderTitle, { color: surface.inkMuted }]}>DEVELOPER HUB</Text>
          </View>
          <ActionRow
            icon="list.bullet.rectangle.portrait"
            iconColor={MatureTones.plum.highlight}
            label="Dev Log & Patch Notes"
            onPress={() => router.push('/profile/dev-log')}
            isLast
          />
        </View>

        {/* ─── ADMIN HUB ─── */}
        {user?.role === 'admin' && (
          <View style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab }]}>
            <View style={[styles.sectionHeaderCell, { backgroundColor: MatureTones.crimson.base, borderBottomColor: surface.border }]}>
              <Text style={[styles.sectionHeaderTitle, { color: MatureTones.crimson.text }]}>ADMIN HUB</Text>
            </View>
            <ActionRow
              icon="shield.fill"
              iconColor={MatureTones.crimson.highlight}
              label="Admin Dashboard"
              onPress={() => router.push('/profile/admin')}
              isLast
            />
          </View>
        )}

        {/* ─── SUPPORT & FEEDBACK ─── */}
        <View style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab }]}>
          <View style={[styles.sectionHeaderCell, { backgroundColor: surface.deckSurface, borderBottomColor: surface.border }]}>
            <Text style={[styles.sectionHeaderTitle, { color: surface.inkMuted }]}>SUPPORT & FEEDBACK</Text>
          </View>
          <ActionRow
            icon="bubble.left.fill"
            iconColor={MatureTones.mineral.highlight}
            label="Give Feedback"
            onPress={() => router.push('/profile/feedback')}
          />
          <ActionRow
            icon="ant.fill"
            iconColor={MatureTones.crimson.highlight}
            label="Report a Bug"
            onPress={() => router.push('/profile/report-bug')}
            isLast
          />
        </View>

        {/* ─── SETTINGS & APPEARANCE ─── */}
        <View style={[styles.brutalCard, { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab }]}>
          <View style={[styles.sectionHeaderCell, { backgroundColor: surface.deckSurface, borderBottomColor: surface.border }]}>
            <Text style={[styles.sectionHeaderTitle, { color: surface.inkMuted }]}>SETTINGS</Text>
          </View>

          {/* 3-Cell Flush Theme Switcher */}
          <View style={[styles.themeRow, { borderBottomColor: surface.border }]}>
            {([['light', 'sun.max.fill', 'Light'], ['dark', 'moon.fill', 'Dark'], ['system', 'gear', 'System']] as const).map(
              ([mode, icon, label], idx) => {
                const active = themeMode === mode;
                return (
                  <TouchableOpacity
                    key={mode}
                    style={[
                      styles.themeCell,
                      idx < 2 && { borderRightWidth: 1.5, borderRightColor: surface.border },
                      active && { backgroundColor: MatureTones.plum.highlight },
                    ]}
                    onPress={() => setThemeMode(mode)}>
                    <IconSymbol name={icon as any} size={15} color={active ? '#fff5ff' : surface.inkMuted} />
                    <Text style={[styles.themeText, { color: active ? '#fff5ff' : surface.inkMuted }]}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              }
            )}
          </View>

          {Platform.OS === 'web' && (
            <ActionRow
              icon="arrow.down.circle"
              iconColor={MatureTones.mineral.highlight}
              label="App Presentation & Android APK"
              rightText={`v${releaseInfo?.version || APP_VERSION}`}
              rightColor={MatureTones.mineral.highlight}
              onPress={() => router.push('/welcome' as any)}
            />
          )}

          <ActionRow
            icon="sparkles"
            iconColor={MatureTones.terracotta.highlight}
            label={checkingUpdate ? 'Checking...' : 'Check for Updates'}
            rightText={`v${APP_VERSION}`}
            onPress={() => checkForUpdates(true)}
            disabled={checkingUpdate}
          />

          <ActionRow
            icon="arrow.triangle.2.circlepath"
            iconColor={MatureTones.mineral.highlight}
            label="Sync Offline Changes"
            onPress={handleSync}
          />

          <ActionRow
            icon="rectangle.portrait.and.arrow.right"
            iconColor={MatureTones.crimson.highlight}
            label="Logout"
            onPress={() => setIsLogoutConfirmVisible(true)}
            danger
            isLast
          />
        </View>

        <ConfirmModal
          visible={isLogoutConfirmVisible}
          title="Logout"
          message="Are you sure you want to logout?"
          onConfirm={() => {
            setIsLogoutConfirmVisible(false);
            logout();
          }}
          onCancel={() => setIsLogoutConfirmVisible(false)}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  unauthCenter: { flex: 1, justifyContent: 'center', paddingHorizontal: Spacing.lg, maxWidth: 460, width: '100%', alignSelf: 'center' },
  welcomeTitle: { fontSize: 20, fontWeight: '900' },
  emptyText: { fontSize: 13.5, textAlign: 'center', lineHeight: 20 },

  scrollContent: {
    maxWidth: 900,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: 10,
    paddingBottom: 100,
    gap: 14,
  },
  brutalCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 6,
  },

  // Profile Identity
  profileTopRow: { flexDirection: 'row', minHeight: 82, borderBottomWidth: 1.5 },
  avatarCell: { width: 82, borderRightWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff5ff', fontSize: 28, fontWeight: '900' },
  editBadge: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfoCell: { flex: 1, paddingHorizontal: 14, paddingVertical: 12, justifyContent: 'center' },
  profileName: { fontSize: 20, fontWeight: '900', letterSpacing: -0.4 },
  profileEmail: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  editIconCell: { width: 52, borderLeftWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  editInput: { paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, borderWidth: 1.5, fontSize: 14, fontWeight: '600' },
  textArea: { minHeight: 74, textAlignVertical: 'top' },
  editFooterRow: { flexDirection: 'row', height: 44, borderTopWidth: 1.5 },
  editFooterBtn: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bioCell: { padding: 14, borderBottomWidth: 1.5 },
  bioText: { fontSize: 13, lineHeight: 19, fontWeight: '500' },
  publicProfileBar: { height: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  publicProfileText: { fontSize: 12.5, fontWeight: '900' },

  // Stats Table
  overviewRow: { flexDirection: 'row', borderBottomWidth: 1.5 },
  overviewCell: { flex: 1, paddingVertical: 12, alignItems: 'center', gap: 2 },
  overviewValue: { fontSize: 19, fontWeight: '900' },
  overviewLabel: { fontSize: 9.5, fontWeight: '800', textTransform: 'uppercase' },
  statusMatrix: { flexDirection: 'row', flexWrap: 'wrap' },
  statusMatrixCell: { width: '33.333%', paddingVertical: 12, alignItems: 'center', gap: 2 },
  statusVal: { fontSize: 17, fontWeight: '900' },
  statusLbl: { fontSize: 10, fontWeight: '700' },

  // Update & Menu Sections
  sectionHeaderCell: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
  },
  sectionHeaderTitle: { fontSize: 10.5, fontWeight: '900', letterSpacing: 0.8 },
  updateActionBar: { height: 42, borderTopWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  updateActionText: { color: '#fff5ff', fontSize: 13, fontWeight: '900' },

  menuRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, height: 46, gap: 10 },
  menuLabel: { flex: 1, fontSize: 13.5, fontWeight: '800' },
  menuRightText: { fontSize: 12, fontWeight: '800' },

  themeRow: { flexDirection: 'row', height: 44, borderBottomWidth: 1.5 },
  themeCell: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  themeText: { fontSize: 12, fontWeight: '900' },
});
