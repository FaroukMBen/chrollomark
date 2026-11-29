import Constants from 'expo-constants';
import * as FileSystemLegacy from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import * as Sharing from 'expo-sharing';
import * as Updates from 'expo-updates';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { useToast } from './ToastContext';

const APP_VERSION: string = Constants.expoConfig?.version || '4.0.0';
const CHANGELOG_URL = 'https://raw.githubusercontent.com/FaroukMBen/chrollomark/main/version.json';
const GITHUB_RELEASES_API = 'https://api.github.com/repos/FaroukMBen/chrollomark/releases/latest';
const DEFAULT_DOWNLOAD_URL = 'https://github.com/FaroukMBen/chrollomark/releases/latest';

export interface UpdateInfo {
  version: string;
  changelog: string[];
  downloadUrl: string;
  mandatory: boolean;
  isOTA: boolean;
}

interface UpdateContextType {
  updateInfo: UpdateInfo | null;
  releaseInfo: UpdateInfo;
  checkingUpdate: boolean;
  applyingUpdate: boolean;
  downloadProgress: number;
  isModalVisible: boolean;
  dismissUpdateModal: () => void;
  openUpdateModal: () => void;
  checkForUpdates: (manual?: boolean) => Promise<void>;
  applyUpdate: (overrideInfo?: UpdateInfo) => Promise<void>;
  APP_VERSION: string;
}

const DEFAULT_RELEASE_INFO: UpdateInfo = {
  version: APP_VERSION,
  changelog: [
    'Soft-Brutalist Flush-Grid redesign across Library, Explore, Profile, Admin, and Support screens',
    'Threaded story reviews, replies, and live progress tracking',
    'GridFS screenshot uploads for Bug Reports & Profile avatars',
    'Upgraded APK & OTA update delivery with real download progress',
  ],
  downloadUrl: DEFAULT_DOWNLOAD_URL,
  mandatory: false,
  isOTA: false,
};

function parseVersion(v: string): number[] {
  return String(v || '0.0.0')
    .replace(/^v/i, '')
    .split('-')[0]
    .split('.')
    .map((part) => {
      const n = parseInt(part, 10);
      return Number.isFinite(n) ? n : 0;
    });
}

function isNewerVersion(remote: string, local: string): boolean {
  const r = parseVersion(remote);
  const l = parseVersion(local);
  const len = Math.max(r.length, l.length);
  for (let i = 0; i < len; i++) {
    const rv = r[i] ?? 0;
    const lv = l[i] ?? 0;
    if (rv > lv) return true;
    if (rv < lv) return false;
  }
  return false;
}

function isDirectApkUrl(url: string): boolean {
  if (!url) return false;
  const clean = url.split('?')[0].toLowerCase();
  return clean.endsWith('.apk');
}

async function resolveLatestGithubRelease(): Promise<{
  version?: string;
  apkUrl?: string;
  notes?: string[];
} | null> {
  try {
    const res = await fetch(GITHUB_RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-cache',
    });
    if (!res.ok) return null;
    const rel = await res.json();
    const version = typeof rel.tag_name === 'string' ? rel.tag_name.replace(/^v/i, '').trim() : undefined;
    const assets = Array.isArray(rel.assets) ? rel.assets : [];
    const apkAsset = assets.find(
      (a: any) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk') && a.browser_download_url
    );
    const notes =
      typeof rel.body === 'string' && rel.body.trim().length > 0
        ? rel.body
            .split(/\r?\n/)
            .map((line: string) => line.replace(/^[-*•]\s*/, '').trim())
            .filter(Boolean)
            .slice(0, 8)
        : undefined;

    return {
      version,
      apkUrl: apkAsset?.browser_download_url,
      notes,
    };
  } catch {
    return null;
  }
}

const UpdateContext = createContext<UpdateContextType | undefined>(undefined);

export function UpdateProvider({ children }: { children: React.ReactNode }) {
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [releaseInfo, setReleaseInfo] = useState<UpdateInfo>(DEFAULT_RELEASE_INFO);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const checkingRef = useRef(false);
  const { showToast } = useToast();

  const dismissUpdateModal = () => {
    if (updateInfo?.mandatory || applyingUpdate) return;
    setIsModalVisible(false);
  };

  const openUpdateModal = () => {
    if (updateInfo) setIsModalVisible(true);
  };

  const applyUpdate = async (overrideInfo?: UpdateInfo) => {
    const target = overrideInfo || updateInfo;
    if (!target || applyingUpdate) return;
    setApplyingUpdate(true);
    setDownloadProgress(0);

    try {
      if (target.isOTA) {
        setDownloadProgress(0.25);
        await Updates.fetchUpdateAsync();
        setDownloadProgress(1);
        showToast({ message: 'Update downloaded! Restarting app...', type: 'success' });
        setTimeout(() => {
          Updates.reloadAsync().catch(() => {});
        }, 1200);
        return;
      }

      if (Platform.OS !== 'android') {
        await Linking.openURL(target.downloadUrl || DEFAULT_DOWNLOAD_URL);
        return;
      }

      // Ensure we have a direct .apk URL; if not, try resolving from GitHub Releases API
      let apkUrl = target.downloadUrl;
      if (!isDirectApkUrl(apkUrl)) {
        const gh = await resolveLatestGithubRelease();
        if (gh?.apkUrl) {
          apkUrl = gh.apkUrl;
        }
      }

      // If still not a direct .apk file, open in browser instead of downloading HTML into a .apk file
      if (!isDirectApkUrl(apkUrl)) {
        showToast({ message: 'Opening release page in browser...', type: 'info' });
        await Linking.openURL(apkUrl || DEFAULT_DOWNLOAD_URL);
        return;
      }

      const cacheDir = FileSystemLegacy.cacheDirectory;
      if (!cacheDir) {
        await Linking.openURL(apkUrl);
        return;
      }

      const safeVersion = target.version.replace(/[^a-zA-Z0-9._-]/g, '_');
      const destUri = `${cacheDir}chrollomark-v${safeVersion}.apk`;

      // Clean up any stale partial/old APK file at the same path
      await FileSystemLegacy.deleteAsync(destUri, { idempotent: true });

      const downloadResumable = FileSystemLegacy.createDownloadResumable(
        apkUrl,
        destUri,
        {},
        (progress) => {
          if (progress.totalBytesExpectedToWrite > 0) {
            const ratio = progress.totalBytesWritten / progress.totalBytesExpectedToWrite;
            setDownloadProgress(Math.max(0.02, Math.min(0.99, ratio)));
          } else {
            setDownloadProgress((prev) => (prev < 0.1 ? 0.1 : prev));
          }
        }
      );

      const downloadRes = await downloadResumable.downloadAsync();
      if (!downloadRes || !downloadRes.uri || (downloadRes.status && downloadRes.status >= 400)) {
        throw new Error(`Download failed (status ${downloadRes?.status ?? 'unknown'})`);
      }

      const fileInfo = await FileSystemLegacy.getInfoAsync(downloadRes.uri);
      if (!fileInfo.exists || ('size' in fileInfo && (fileInfo.size ?? 0) < 1024 * 100)) {
        await FileSystemLegacy.deleteAsync(downloadRes.uri, { idempotent: true });
        throw new Error('Downloaded file is invalid or incomplete');
      }

      setDownloadProgress(1);
      const contentUri = await FileSystemLegacy.getContentUriAsync(downloadRes.uri);

      try {
        // ACTION_VIEW + FLAG_GRANT_READ_URI_PERMISSION (1) | FLAG_ACTIVITY_NEW_TASK (268435456)
        await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
          data: contentUri,
          flags: 1 | 268435456,
          type: 'application/vnd.android.package-archive',
        });
      } catch {
        await Sharing.shareAsync(downloadRes.uri, {
          mimeType: 'application/vnd.android.package-archive',
          dialogTitle: `Install ChrolloMark v${target.version}`,
        });
      }
    } catch (err: any) {
      showToast({ message: `Update failed: ${err?.message || 'Unknown error'}`, type: 'error' });
    } finally {
      setApplyingUpdate(false);
      setDownloadProgress(0);
    }
  };

  const checkForUpdates = async (manual = false) => {
    if (checkingRef.current) return;
    checkingRef.current = true;
    setCheckingUpdate(true);

    try {
      // 1. Check for Expo OTA Update (only in non-dev native builds)
      if (!__DEV__ && Platform.OS !== 'web') {
        try {
          const update = await Updates.checkForUpdateAsync();
          if (update.isAvailable) {
            let remoteMeta: any = null;
            try {
              const r = await fetch(CHANGELOG_URL, { cache: 'no-cache' });
              if (r.ok) remoteMeta = await r.json();
            } catch {
              // Proceed with fallback metadata if offline/unreachable
            }

            const info: UpdateInfo = {
              version: remoteMeta?.version || APP_VERSION,
              changelog: Array.isArray(remoteMeta?.changelog)
                ? remoteMeta.changelog
                : ['Over-the-air patch ready to install'],
              downloadUrl: remoteMeta?.downloadUrl || DEFAULT_DOWNLOAD_URL,
              mandatory: Boolean(remoteMeta?.mandatory),
              isOTA: true,
            };

            setReleaseInfo(info);
            setUpdateInfo(info);
            setIsModalVisible(true);

            if (info.mandatory && manual) {
              await applyUpdate(info);
            }
            return;
          }
        } catch (e) {
          console.log('[UpdateContext] OTA check skipped/failed:', e);
        }
      }

      // 2. Check version.json + GitHub Releases API in parallel
      const [metaRes, ghRelease] = await Promise.all([
        fetch(CHANGELOG_URL, { cache: 'no-cache' })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        resolveLatestGithubRelease(),
      ]);

      const metaVersion = typeof metaRes?.version === 'string' ? metaRes.version.replace(/^v/i, '').trim() : null;
      const ghVersion = ghRelease?.version || null;

      // Pick whichever remote source is newer
      let latestVersion = APP_VERSION;
      if (metaVersion && isNewerVersion(metaVersion, latestVersion)) {
        latestVersion = metaVersion;
      }
      if (ghVersion && isNewerVersion(ghVersion, latestVersion)) {
        latestVersion = ghVersion;
      }

      const rawMetaUrl = typeof metaRes?.downloadUrl === 'string' ? metaRes.downloadUrl : '';
      const resolvedUrl = isDirectApkUrl(rawMetaUrl)
        ? rawMetaUrl
        : ghRelease?.apkUrl || rawMetaUrl || DEFAULT_DOWNLOAD_URL;

      const resolvedChangelog =
        Array.isArray(metaRes?.changelog) && metaRes.changelog.length > 0 && (!ghVersion || !isNewerVersion(ghVersion, metaVersion || '0.0.0'))
          ? metaRes.changelog
          : ghRelease?.notes && ghRelease.notes.length > 0
            ? ghRelease.notes
            : DEFAULT_RELEASE_INFO.changelog;

      const latestRelease: UpdateInfo = {
        version: latestVersion,
        changelog: resolvedChangelog,
        downloadUrl: resolvedUrl,
        mandatory: Boolean(metaRes?.mandatory),
        isOTA: false,
      };

      setReleaseInfo(latestRelease);

      if (Platform.OS !== 'web' && isNewerVersion(latestVersion, APP_VERSION)) {
        setUpdateInfo(latestRelease);
        setIsModalVisible(true);
      } else {
        setUpdateInfo(null);
        if (manual) {
          showToast({ message: `You're on the latest version (v${APP_VERSION})`, type: 'success' });
        }
      }
    } catch {
      if (manual) {
        showToast({ message: 'Failed to check for updates', type: 'error' });
      }
    } finally {
      checkingRef.current = false;
      setCheckingUpdate(false);
    }
  };

  useEffect(() => {
    checkForUpdates(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <UpdateContext.Provider
      value={{
        updateInfo,
        releaseInfo,
        checkingUpdate,
        applyingUpdate,
        downloadProgress,
        isModalVisible,
        dismissUpdateModal,
        openUpdateModal,
        checkForUpdates,
        applyUpdate,
        APP_VERSION,
      }}>
      {children}
    </UpdateContext.Provider>
  );
}

export function useUpdate() {
  const context = useContext(UpdateContext);
  if (context === undefined) {
    throw new Error('useUpdate must be used within an UpdateProvider');
  }
  return context;
}
