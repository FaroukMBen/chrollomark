import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Head from 'expo-router/head';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { ReportModal, ReportTarget } from '@/components/ui/report-modal';
import { Bento, BorderRadius, Colors, MatureTones, Shadows, Spacing, StatusColors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { api } from '@/services/api';
import { useAuth } from '@/store/AuthContext';
import { useSocket } from '@/store/SocketContext';
import { useToast } from '@/store/ToastContext';
import Animated, {
  FadeInDown,
  FadeOutUp,
  Layout,
  useAnimatedStyle,
  useDerivedValue,
  withTiming,
  interpolateColor
} from 'react-native-reanimated';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const AnimatedView = Animated.View;
const AnimatedTouchableOpacity = Animated.createAnimatedComponent(TouchableOpacity);

// MangaDex UUIDs contain dashes, MongoDB ObjectIds don't
const isMangaDexId = (id: string) => id.includes('-');

export default function StoryDetailScreen() {
  const { id, source, mediaType, syncWith, syncSrc, keepCover } = useLocalSearchParams<{
    id: string;
    source?: string;
    mediaType?: string;
    syncWith?: string;
    syncSrc?: string;
    keepCover?: string;
  }>();
  const { user } = useAuth();
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'dark'];
  const surface = Bento[colorScheme ?? 'dark'];
  const router = useRouter();
  const { showToast } = useToast();
  const { socket } = useSocket();

  const [story, setStory] = useState<any>(null);
  const [progress, setProgress] = useState<any>(null);
  const [reviews, setReviews] = useState<any[]>([]);
  const [collections, setCollections] = useState<any[]>([]);
  const [friendsProgress, setFriendsProgress] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isMangaDex, setIsMangaDex] = useState(false);
  const [isAniList, setIsAniList] = useState(false);
  const [isTmdb, setIsTmdb] = useState(false);

  // Review form state
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewText, setReviewText] = useState('');
  const [reviewSpoiler, setReviewSpoiler] = useState(false);
  const [revealedSpoilerIds, setRevealedSpoilerIds] = useState<Set<string>>(new Set());
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [reviewToDelete, setReviewToDelete] = useState<string | null>(null);
  const [reviewSort, setReviewSort] = useState<'helpful' | 'newest' | 'highest'>('helpful');
  const [reviewStarFilter, setReviewStarFilter] = useState<number | null>(null);
  const [expandedReviewIds, setExpandedReviewIds] = useState<Set<string>>(new Set());
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [replyingToReviewId, setReplyingToReviewId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  const [expandedThreads, setExpandedThreads] = useState<Set<string>>(new Set());
  const [visibleRepliesMap, setVisibleRepliesMap] = useState<Record<string, number>>({});
  const [visibleReviewsCount, setVisibleReviewsCount] = useState(5);
  const [failedAvatars, setFailedAvatars] = useState<Set<string>>(new Set());
  const [isRecommended, setIsRecommended] = useState(false);
  const [isEditingProgress, setIsEditingProgress] = useState(false);
  const [editChapter, setEditChapter] = useState('');
  const [showRecoInput, setShowRecoInput] = useState(false);
  const [recoMessage, setRecoMessage] = useState('');
  const [showStatusPicker, setShowStatusPicker] = useState(false);
  const [displayedSeason, setDisplayedSeason] = useState(1);
  const [editSeason, setEditSeason] = useState('1');

  const [showCollPicker, setShowCollPicker] = useState(false);
  const [showFullCollModal, setShowFullCollModal] = useState(false);
  const [showManageModal, setShowManageModal] = useState(false);

  // Animated values for active states
  const collPickerActive = useDerivedValue(() => {
    return showCollPicker ? withTiming(1) : withTiming(0);
  });

  const animToggleButtonStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      collPickerActive.value,
      [0, 1],
      ['rgba(0,0,0,0)', colors.primary]
    ),
    borderColor: interpolateColor(
      collPickerActive.value,
      [0, 1],
      [colors.border, colors.primary]
    )
  }));

  const isMovie = story?.type === 'Movie';
  const isEpisodic = story?.type === 'Anime' || story?.type === 'Series';
  const unitLabel = isEpisodic ? 'Episode' : isMovie ? 'Watch' : 'Chapter';

  const formatStatusLabel = (s: string) => {
    if (!isMovie && !isEpisodic) return s;
    if (s === 'Reading') return 'Watching';
    if (s === 'Plan to Read') return 'Plan to Watch';
    if (s === 'Completed' && isMovie) return 'Watched';
    return s;
  };

  // High performance progress scrub
  const [displayedChapter, setDisplayedChapter] = useState(0);
  const displayedChapterRef = useRef(0);
  const displayedSeasonRef = useRef(1);
  const progressMutationSeqRef = useRef(0);
  const progressSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [editMinute, setEditMinute] = useState('0');
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const [editNotes, setEditNotes] = useState('');
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  useEffect(() => {
    if (progress?.currentMinute !== undefined) {
      setEditMinute(String(progress.currentMinute || 0));
    }
  }, [progress?.currentMinute]);
  useEffect(() => {
    setEditNotes(progress?.notes || '');
  }, [progress?.notes]);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdInterval = useRef<ReturnType<typeof setTimeout> | null>(null);
  const initialChapterRef = useRef(0);

  // Confirmation Modal state
  const [confirmModal, setConfirmModal] = useState({
    visible: false,
    title: '',
    message: '',
    onConfirm: () => { },
    isDestructive: true,
  });

  const loadData = useCallback(async () => {
    try {
      // Priority 1: Force Sync from Explore parameters
      if (syncWith && syncSrc) {
        setIsLoading(true);
        const localData = await api.getStory(id);
        let externalData = null;

        if (syncSrc === 'anilist') {
          externalData = await api.getAniListDetail(syncWith);
          if (externalData.media) {
            const extMeta = externalData.media;
            const localMeta = localData.story;

            // Longest Description wins
            const bestDesc = (extMeta.description?.length || 0) > (localMeta.description?.length || 0)
              ? extMeta.description
              : localMeta.description;

            // Genre Expansion
            const unifiedGenres = Array.from(new Set([...(localMeta.genres || []), ...(extMeta.genres || [])]));

            // Type Priority (Manhwa > Manga)
            let finalType = localMeta.type;
            if (extMeta.type === 'Manhwa' && localMeta.type === 'Manga') finalType = 'Manhwa';

            // Author Merge
            let finalAuthor = localMeta.author || '';
            if (extMeta.author && !finalAuthor.includes(extMeta.author)) {
              finalAuthor = finalAuthor ? `${finalAuthor} | ${extMeta.author}` : extMeta.author;
            }

            // Chapter Sync (Highest wins)
            const extCaps = extMeta.totalChapters || 0;
            const finalChapters = Math.max(localMeta.totalChapters || 0, extCaps);

            const fused = {
              description: bestDesc,
              genres: unifiedGenres,
              type: finalType,
              author: finalAuthor,
              totalChapters: finalChapters,
              anilistId: extMeta.id,
              year: extMeta.year || localMeta.year,
              coverImage: (keepCover === 'true') ? localMeta.coverImage : (extMeta.coverImage || localMeta.coverImage),
            };

            setStory({ ...localMeta, ...fused });

            // PERSIST TO DATABASE
            api.updateStory(id, fused).catch(err => {
              console.error('Failed to persist sync:', err);
            });
          }
        } else if (syncSrc === 'mangadex') {
          externalData = await api.getMangaDexDetail(syncWith);
          if (externalData.manga) {
            const extMeta = externalData.manga;
            const localMeta = localData.story;

            // Longest Description wins
            const bestDesc = (extMeta.description?.length || 0) > (localMeta.description?.length || 0)
              ? extMeta.description
              : localMeta.description;

            // Genre Expansion
            const unifiedGenres = Array.from(new Set([...(localMeta.genres || []), ...(extMeta.tags || [])]));

            // Author Merge
            let finalAuthor = localMeta.author || '';
            if (extMeta.author && !finalAuthor.includes(extMeta.author)) {
              finalAuthor = finalAuthor ? `${finalAuthor} | ${extMeta.author}` : extMeta.author;
            }

            // Chapter Sync (Highest wins)
            const extCaps = extMeta.lastChapter || 0;
            const finalChapters = Math.max(localMeta.totalChapters || 0, extCaps);

            const fused = {
              description: bestDesc,
              genres: unifiedGenres,
              author: finalAuthor,
              totalChapters: finalChapters,
              coverImage: (keepCover === 'true') ? localMeta.coverImage : (extMeta.coverUrlHQ || extMeta.coverUrl || localMeta.coverImage),
              mangadexId: extMeta.id,
              contentRating: extMeta.contentRating,
            };

            setStory({ ...localMeta, ...fused });

            // PERSIST TO DATABASE
            api.updateStory(id, fused).catch(err => {
              console.error('Failed to persist sync:', err);
            });
          }
        }

        setProgress(localData.userProgress || null);

        setFriendsProgress(localData.friendsProgress || []);
        setReviews(localData.reviews || []);
        setIsRecommended(localData.isRecommended || false);
        setDisplayedChapter(localData.userProgress?.currentChapter || 0);
        setIsMangaDex(false);
        setIsAniList(false);
        return;
      }

      // Priority 2: Standard Fusion or Direct Load
      if (source === 'tmdb') {
        setIsTmdb(true);
        setIsAniList(false);
        setIsMangaDex(false);

        const tmdbMediaType = mediaType === 'tv' ? 'tv' : 'movie';
        const storyType = tmdbMediaType === 'tv' ? 'Series' : 'Movie';

        const [tmdbData, localStory] = await Promise.all([
          api.getTmdbDetail(tmdbMediaType, id),
          api.findStoryByExternalId({ tmdbId: id, type: storyType }).catch(() => null),
        ]);

        if (tmdbData.media) {
          const fusedStory = {
            _id: localStory?._id || null,
            title: tmdbData.media.title,
            coverImage: tmdbData.media.coverUrl,
            description: tmdbData.media.description,
            type: tmdbData.media.type,
            genres: tmdbData.media.genres,
            author: tmdbData.media.author,
            status: tmdbData.media.status,
            totalChapters: tmdbData.media.totalChapters,
            totalSeasons: tmdbData.media.totalSeasons,
            seasons: tmdbData.media.seasons || [],
            averageRating: tmdbData.media.averageRating || 0,
            year: tmdbData.media.year,
            tmdbId: tmdbData.media.id,
            views: localStory?.views || 0,
            totalReaders: localStory?.totalReaders || 0,
          };

          if (localStory?._id) {
            const localData = await api.getStory(localStory._id);
            setStory({ ...fusedStory, ...localData.story, description: fusedStory.description || localData.story.description });
            setProgress(localData.userProgress || null);
            setFriendsProgress(localData.friendsProgress || []);
            setReviews(localData.reviews || []);
            setIsRecommended(localData.isRecommended || false);
            setDisplayedChapter(localData.userProgress?.currentChapter || 0);
            setEditChapter(String(localData.userProgress?.currentChapter || 0));
            setDisplayedSeason(localData.userProgress?.currentSeason || 1);
            setEditSeason(String(localData.userProgress?.currentSeason || 1));
            setIsTmdb(false);
          } else {
            setStory(fusedStory);
          }
        }
      } else if (source === 'anilist' || (!isMangaDexId(id) && id.length < 24 && !isNaN(Number(id)))) {
        // It's an AniList ID
        setIsAniList(true);
        setIsMangaDex(false);

        // Parallel fetch for speed
        const [alData, localStory] = await Promise.all([
          api.getAniListDetail(id),
          api.findStoryByExternalId({ anilistId: id }).catch(() => null)
        ]);

        if (alData.media) {
          let fusedStory = {
            _id: localStory?._id || null,
            title: alData.media.title,
            coverImage: alData.media.coverUrl,
            description: alData.media.description,
            type: alData.media.type,
            genres: alData.media.genres,
            author: alData.media.author,
            status: alData.media.status,
            totalChapters: alData.media.totalChapters,
            averageRating: alData.media.averageRating || 0,
            year: alData.media.year,
            anilistId: alData.media.id,
            // Carry over local metrics if they exist
            views: localStory?.views || 0,
            totalReaders: localStory?.totalReaders || 0,
          };

          if (localStory?._id) {
            // Further enrichment with local metadata (reviews, progress)
            const localData = await api.getStory(localStory._id);
            setStory({ ...fusedStory, ...localData.story, description: fusedStory.description });
            setProgress(localData.userProgress || null);
            setFriendsProgress(localData.friendsProgress || []);
            setReviews(localData.reviews || []);
            setIsRecommended(localData.isRecommended || false);
            setDisplayedChapter(localData.userProgress?.currentChapter || 0);
            setEditChapter(String(localData.userProgress?.currentChapter || 0));
            setDisplayedSeason(localData.userProgress?.currentSeason || 1);
            setEditSeason(String(localData.userProgress?.currentSeason || 1));
            setIsAniList(false); // We have a local match!
          } else {
            setStory(fusedStory);
          }
        }
      } else if (source === 'mangadex' || isMangaDexId(id)) {
        // It's a MangaDex UUID
        setIsMangaDex(true);
        setIsAniList(false);

        const [mdData, localStory] = await Promise.all([
          api.getMangaDexDetail(id),
          api.findStoryByExternalId({ mangadexId: id }).catch(() => null)
        ]);

        if (mdData.manga) {
          let fusedStory = {
            _id: localStory?._id || null,
            title: mdData.manga.title,
            coverImage: mdData.manga.coverUrlHQ || mdData.manga.coverUrl,
            description: mdData.manga.description,
            type: 'Manga',
            genres: mdData.manga.tags || [],
            author: mdData.manga.author,
            status: mdData.manga.status,
            totalChapters: mdData.manga.lastChapter ? Number.parseInt(mdData.manga.lastChapter, 10) : null,
            year: mdData.manga.year,
            mangadexId: mdData.manga.id,
            contentRating: mdData.manga.contentRating,
            views: localStory?.views || 0,
          };

          if (localStory?._id) {
            const localData = await api.getStory(localStory._id);
            setStory({ ...fusedStory, ...localData.story, coverImage: fusedStory.coverImage });
            setProgress(localData.userProgress || null);
            setFriendsProgress(localData.friendsProgress || []);
            setReviews(localData.reviews || []);
            setIsRecommended(localData.isRecommended || false);
            setDisplayedChapter(localData.userProgress?.currentChapter || 0);
            setEditChapter(String(localData.userProgress?.currentChapter || 0));
            setIsMangaDex(false);
          } else {
            setStory(fusedStory);
          }
        }
      } else {
        // Standard MongoDB ID flow
        const data = await api.getStory(id);
        setStory(data.story);
        setProgress(data.userProgress);
        setFriendsProgress(data.friendsProgress || []);
        setReviews(data.reviews || []);
        setIsRecommended(data.isRecommended || false);
        setDisplayedChapter(data.userProgress?.currentChapter || 0);
        setEditChapter(String(data.userProgress?.currentChapter || 0));
        setDisplayedSeason(data.userProgress?.currentSeason || 1);
        setEditSeason(String(data.userProgress?.currentSeason || 1));
      }
      const colls = await api.getMyCollections().catch(() => []);
      setCollections(colls);
    } catch (error) {
      console.log('Fusion Load Error:', error);
      showToast({ message: 'Could not sync story data', type: 'error' });
    } finally {
      setIsLoading(false);
    }
  }, [id, source]);

  useEffect(() => { loadData(); }, [loadData]);

  // Real-time progress updates from friends
  useEffect(() => {
    if (socket && story && !isMangaDex && !isAniList) {
      const handleProgressUpdate = (update: any) => {
        const updateStoryId = update.story?._id || update.story;
        if (updateStoryId === story._id) {
          // A friend updated their progress for this story, refresh silently
          loadData();
        }
      };

      socket.on('progress_update', handleProgressUpdate);
      return () => {
        socket.off('progress_update', handleProgressUpdate);
      };
    }
  }, [socket, story, isMangaDex, isAniList, loadData]);

  // Clone from external sources to local DB
  const handleCloneAndAdd = async (forcePrivate: boolean = false) => {
    if (!story) return;
    try {
      let result;
      if (isMangaDex) {
        result = await api.cloneMangaDex({
          mangadexId: story.mangadexId || id,
          title: story.title,
          description: story.description,
          coverImage: story.coverImage,
          author: story.author,
          status: story.status,
          totalChapters: story.totalChapters ? String(story.totalChapters) : undefined,
          genres: story.genres,
          year: story.year,
          contentRating: story.contentRating,
        });
        setIsMangaDex(false);
      } else if (isAniList) {
        result = await api.cloneAniList({
          anilistId: story.anilistId || parseInt(id),
          title: story.title,
          author: story.author,
          description: story.description,
          coverImage: story.coverImage,
          type: story.type,
          genres: story.genres,
          status: story.status,
          totalChapters: story.totalChapters,
          year: story.year,
          contentRating: story.genres?.includes('Hentai') ? 'pornographic' : 'safe',
        });
        setIsAniList(false);
      } else if (isTmdb) {
        result = await api.cloneTmdb({
          tmdbId: story.tmdbId || parseInt(id, 10),
          title: story.title,
          author: story.author,
          description: story.description,
          coverImage: story.coverImage,
          type: story.type === 'Series' ? 'Series' : 'Movie',
          genres: story.genres,
          status: story.status,
          totalChapters: story.totalChapters,
          totalSeasons: story.totalSeasons,
          year: story.year,
          contentRating: story.contentRating || 'safe',
        });
        setIsTmdb(false);
      }

      if (result) {
        // Now add to reading progress
        const p = await api.updateProgress({
          storyId: result.story._id,
          status: 'Plan to Read',
          isPrivate: forcePrivate
        });
        setProgress(p);
        setDisplayedChapter(p.currentChapter || 0);
        setDisplayedSeason(p.currentSeason || 1);
        setStory(result.story);
        showToast({ message: result.created ? 'Added to library!' : 'Updated in library!', type: 'success' });
      }
    } catch (error: any) {
      showToast({ message: error.message || 'Failed to add', type: 'error' });
    }
  };

  const handleAddToLibrary = async (forcePrivate: boolean = false) => {
    if (isMangaDex || isAniList || isTmdb) {
      await handleCloneAndAdd(forcePrivate);
    } else {
      try {
        const p = await api.updateProgress({
          storyId: story?._id || id,
          status: 'Plan to Read',
          isPrivate: forcePrivate
        });
        setProgress(p);
        setDisplayedChapter(p.currentChapter || 0);
        setDisplayedSeason(p.currentSeason || 1);
      } catch (error: any) {
        showToast({ message: error.message, type: 'error' });
      }
    }
  };

  const handleRemoveFromLibrary = async () => {
    setConfirmModal({
      visible: true,
      title: "Remove from Library",
      message: "Are you sure you want to remove this story and all your reading progress?",
      isDestructive: true,
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, visible: false }));
        try {
          await api.removeFromLibrary(story?._id || id);
          setProgress(null);
          showToast({ message: 'Removed from library', type: 'success' });
        } catch (error: any) {
          showToast({ message: error.message, type: 'error' });
        }
      }
    });
  };

  const handleTogglePrivacy = async () => {
    if (!progress) return;
    try {
      const isPrivate = !progress.isPrivate;
      const updated = await api.updateProgress({
        storyId: story?._id || id,
        isPrivate: isPrivate
      });
      setProgress(updated);
      showToast({
        message: isPrivate ? 'Story is now hidden from your profile' : 'Story is now public',
        type: 'success'
      });
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    }
  };

  const handleStatusChange = async (newStatus: string) => {
    try {
      const storyId = story?._id || id;
      const p = await api.updateProgress({ storyId, status: newStatus });
      setProgress(p);
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    }
  };

  const handleDeleteStory = async () => {
    setShowManageModal(false);
    setConfirmModal({
      visible: true,
      title: "Delete Story",
      message: "Are you sure you want to PERMANENTLY delete this story from the database? This cannot be undone.",
      isDestructive: true,
      onConfirm: async () => {
        setConfirmModal(prev => ({ ...prev, visible: false }));
        try {
          await api.deleteStory(story._id);
          showToast({ message: 'Story deleted forever', type: 'success' });
          router.back();
        } catch (error: any) {
          showToast({ message: error.message, type: 'error' });
        }
      }
    });
  };

  const handleUpdateManualProgress = async () => {
    const chapter = parseInt(editChapter);
    const season = parseInt(editSeason);
    if (isNaN(chapter) || isNaN(season)) {
      setEditChapter(String(displayedChapter));
      setEditSeason(String(displayedSeason));
      setIsEditingProgress(false);
      return;
    }

    try {
      const updated = await api.updateProgress({
        storyId: story?._id || id,
        currentChapter: chapter,
        currentSeason: season,
      });
      setProgress(updated);
      setDisplayedChapter(updated.currentChapter);
      setDisplayedSeason(updated.currentSeason);
      setIsEditingProgress(false);
      showToast({ message: 'Progress updated', type: 'success' });
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
      setEditChapter(String(displayedChapter));
      setEditSeason(String(displayedSeason));
    }
  };

  useEffect(() => {
    displayedChapterRef.current = displayedChapter;
  }, [displayedChapter]);

  useEffect(() => {
    displayedSeasonRef.current = displayedSeason;
  }, [displayedSeason]);

  useEffect(() => {
    return () => {
      if (progressSyncTimerRef.current) clearTimeout(progressSyncTimerRef.current);
    };
  }, []);

  const scheduleProgressSync = (nextChapter: number, nextSeason: number) => {
    if (!progress) return;
    if (progressSyncTimerRef.current) clearTimeout(progressSyncTimerRef.current);
    const seq = ++progressMutationSeqRef.current;
    const prevStatus = progress.status;
    const nextStatus =
      nextChapter > 0 && prevStatus === 'Plan to Read'
        ? 'Reading'
        : undefined;

    progressSyncTimerRef.current = setTimeout(async () => {
      try {
        const updated = await api.updateProgress({
          storyId: story?._id || id,
          currentChapter: nextChapter,
          currentSeason: isEpisodic ? nextSeason : undefined,
          status: nextStatus,
        });
        if (seq !== progressMutationSeqRef.current) return;
        setProgress(updated);
        setDisplayedChapter(updated.currentChapter);
        displayedChapterRef.current = updated.currentChapter;
        setDisplayedSeason(updated.currentSeason || 1);
        displayedSeasonRef.current = updated.currentSeason || 1;
      } catch (error: any) {
        if (seq !== progressMutationSeqRef.current) return;
        showToast({ message: error.message, type: 'error' });
        setDisplayedChapter(progress.currentChapter);
        displayedChapterRef.current = progress.currentChapter;
        setDisplayedSeason(progress.currentSeason || 1);
        displayedSeasonRef.current = progress.currentSeason || 1;
      }
    }, 220);
  };

  const seasonList: any[] = Array.isArray(story?.seasons) ? story.seasons : [];
  const currentSeasonMeta = isEpisodic
    ? seasonList.find((s) => Number(s.seasonNumber) === Number(displayedSeason)) || null
    : null;
  const nextSeasonMeta = isEpisodic
    ? seasonList.find((s) => Number(s.seasonNumber) === Number(displayedSeason) + 1) || null
    : null;
  const prevSeasonMeta = isEpisodic && displayedSeason > 1
    ? seasonList.find((s) => Number(s.seasonNumber) === Number(displayedSeason) - 1) || null
    : null;
  const currentSeasonEpisodeCap = isEpisodic
    ? (currentSeasonMeta?.episodeCount && currentSeasonMeta.episodeCount > 0
        ? Number(currentSeasonMeta.episodeCount)
        : !seasonList.length && story?.totalChapters
          ? Number(story.totalChapters)
          : null)
    : (story?.totalChapters ? Number(story.totalChapters) : null);

  const overallWatchedEpisodes = isEpisodic && seasonList.length > 0
    ? seasonList.reduce((acc, s) => {
        if (Number(s.seasonNumber) < Number(displayedSeason)) {
          return acc + (Number(s.episodeCount) || 0);
        }
        return acc;
      }, 0) + displayedChapter
    : displayedChapter;

  const handleJumpToSeason = (targetSeason: number, targetEpisode = 1) => {
    if (!progress) return;
    const clampedSeason = Math.max(1, targetSeason);
    const clampedEp = Math.max(0, targetEpisode);
    displayedSeasonRef.current = clampedSeason;
    displayedChapterRef.current = clampedEp;
    setDisplayedSeason(clampedSeason);
    setDisplayedChapter(clampedEp);
    setEditSeason(String(clampedSeason));
    setEditChapter(String(clampedEp));
    scheduleProgressSync(clampedEp, clampedSeason);
  };

  const handleIncrement = async () => {
    if (!progress) return;
    if (isMovie) {
      try {
        const updated = await api.incrementChapter(progress._id);
        setProgress(updated);
      } catch (error: any) {
        showToast({ message: error.message, type: 'error' });
      }
      return;
    }

    let nextChapter = displayedChapterRef.current + 1;
    let nextSeason = displayedSeasonRef.current;

    if (isEpisodic && currentSeasonEpisodeCap && nextChapter > currentSeasonEpisodeCap) {
      const hasNextSeason = nextSeasonMeta || (!seasonList.length && story?.totalSeasons && nextSeason < story.totalSeasons);
      if (hasNextSeason) {
        nextChapter = 1;
        nextSeason += 1;
      }
      // Otherwise allow incrementing freely beyond the DB cap (user-only ReadingProgress)
    }

    displayedChapterRef.current = nextChapter;
    displayedSeasonRef.current = nextSeason;
    setDisplayedChapter(nextChapter);
    setDisplayedSeason(nextSeason);
    setEditChapter(String(nextChapter));
    setEditSeason(String(nextSeason));
    scheduleProgressSync(nextChapter, nextSeason);
  };

  const handleDecrement = async () => {
    if (!progress) return;
    if (isMovie) {
      if ((progress.rewatchCount || 0) <= 0) return;
      try {
        const updated = await api.decrementChapter(progress._id);
        setProgress(updated);
      } catch (error: any) {
        showToast({ message: error.message, type: 'error' });
      }
      return;
    }

    const curChapter = displayedChapterRef.current;
    const curSeason = displayedSeasonRef.current;
    if (curChapter === 0 && curSeason === 1) return;

    let nextChapter = curChapter - 1;
    let nextSeason = curSeason;

    if (curChapter <= 1 && isEpisodic && curSeason > 1) {
      nextSeason -= 1;
      nextChapter = prevSeasonMeta?.episodeCount || story?.totalChapters || 1;
    } else if (curChapter === 0) {
      return;
    }

    displayedChapterRef.current = nextChapter;
    displayedSeasonRef.current = nextSeason;
    setDisplayedChapter(nextChapter);
    setDisplayedSeason(nextSeason);
    setEditChapter(String(nextChapter));
    setEditSeason(String(nextSeason));
    scheduleProgressSync(nextChapter, nextSeason);
  };

  const handleSaveMovieMinute = async () => {
    if (!progress) return;
    const mins = Math.max(0, parseInt(editMinute, 10) || 0);
    try {
      const updated = await api.updateProgress({
        storyId: story?._id || id,
        currentMinute: mins,
        status: mins > 0 && progress.status === 'Plan to Read' ? 'Reading' : undefined,
      });
      setProgress(updated);
      setIsEditingProgress(false);
      showToast({ message: `Saved timestamp (${mins}m)`, type: 'success' });
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    }
  };

  const handleSeasonIncrement = async () => {
    if (!progress) return;
    const nextSeason = displayedSeasonRef.current + 1;
    const curChapter = displayedChapterRef.current;
    displayedSeasonRef.current = nextSeason;
    setDisplayedSeason(nextSeason);
    setEditSeason(String(nextSeason));
    scheduleProgressSync(curChapter, nextSeason);
  };

  const handleSeasonDecrement = async () => {
    if (!progress || displayedSeasonRef.current <= 1) return;
    const nextSeason = displayedSeasonRef.current - 1;
    const curChapter = displayedChapterRef.current;
    displayedSeasonRef.current = nextSeason;
    setDisplayedSeason(nextSeason);
    setEditSeason(String(nextSeason));
    scheduleProgressSync(curChapter, nextSeason);
  };

  const syncHoldValue = async (finalValue: number) => {
    if (!progress || finalValue === progress.currentChapter) return;
    try {
      const p = await api.updateProgress({
        storyId: story._id || id,
        currentChapter: finalValue
      });
      setProgress(p);
    } catch (error: any) {
      setDisplayedChapter(progress.currentChapter);
      showToast({ message: 'Sync failed: ' + error.message, type: 'error' });
    }
  };

  const startHold = (direction: 'up' | 'down') => {
    if (!progress) return;
    initialChapterRef.current = displayedChapter;
    holdTimer.current = setTimeout(() => {
      holdInterval.current = setInterval(() => {
        setDisplayedChapter(prev => {
          const next = direction === 'up' ? prev + 1 : prev - 1;
          return Math.max(0, next);
        });
      }, 100);
    }, 400);
  };

  const stopHold = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (holdInterval.current) {
      clearInterval(holdInterval.current);
      // Only sync if we actually held long enough to start the interval
      syncHoldValue(displayedChapter);
    }
    holdTimer.current = null;
    holdInterval.current = null;
  };

  const handleSaveNotes = async () => {
    if (!progress || isSavingNotes) return;
    setIsSavingNotes(true);
    try {
      const updated = await api.updateProgress({
        storyId: story?._id || id,
        notes: editNotes.trim(),
      });
      setProgress(updated);
      setIsEditingNotes(false);
      showToast({ message: 'Personal notes saved', type: 'success' });
    } catch (error: any) {
      showToast({ message: error.message || 'Failed to save notes', type: 'error' });
    } finally {
      setIsSavingNotes(false);
    }
  };

  const handleSubmitReview = async () => {
    if (isSubmittingReview) return;
    try {
      if (reviewRating === 0) {
        showToast({ message: 'Please select a rating', type: 'error' });
        return;
      }
      setIsSubmittingReview(true);
      const wasEditing = !!editingReviewId;
      await api.createReview({
        storyId: story?._id || id,
        rating: reviewRating,
        title: reviewTitle.trim() || undefined,
        text: reviewText.trim(),
        spoiler: reviewSpoiler,
      });
      setShowReviewForm(false);
      setReviewTitle('');
      setReviewText('');
      setReviewSpoiler(false);
      setReviewRating(5);
      setEditingReviewId(null);
      await loadData();
      showToast({ message: wasEditing ? 'Review updated' : 'Review submitted', type: 'success' });
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleEditReview = (review: any) => {
    setReviewRating(review.rating);
    setReviewTitle(review.title || '');
    setReviewText(review.text || '');
    setReviewSpoiler(Boolean(review.spoiler));
    setEditingReviewId(review._id);
    setShowReviewForm(true);
  };

  const handleDeleteReview = async () => {
    if (!reviewToDelete) return;
    try {
      await api.deleteReview(reviewToDelete);
      setShowDeleteConfirm(false);
      setReviewToDelete(null);
      await loadData();
      showToast({ message: 'Review deleted', type: 'success' });
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    }
  };

  const handleLikeReview = async (reviewId: string) => {
    try {
      const updatedReview = await api.likeReview(reviewId);
      setReviews(prev =>
        prev.map(r =>
          r._id === reviewId
            ? { ...updatedReview, user: typeof updatedReview.user === 'object' ? updatedReview.user : r.user }
            : r
        )
      );
    } catch (error: any) {
      showToast({ message: 'Action failed', type: 'error' });
    }
  };

  const handleDislikeReview = async (reviewId: string) => {
    try {
      const updatedReview = await api.dislikeReview(reviewId);
      setReviews(prev =>
        prev.map(r =>
          r._id === reviewId
            ? { ...updatedReview, user: typeof updatedReview.user === 'object' ? updatedReview.user : r.user }
            : r
        )
      );
    } catch (error: any) {
      showToast({ message: 'Action failed', type: 'error' });
    }
  };

  const handleReplySubmit = async (reviewId: string) => {
    const trimmed = replyText.trim();
    if (!trimmed || isSubmittingReply) return;
    try {
      setIsSubmittingReply(true);
      const updatedReview = await api.replyToReview(reviewId, trimmed);
      setReviews(prev =>
        prev.map(r =>
          r._id === reviewId
            ? { ...updatedReview, user: typeof updatedReview.user === 'object' ? updatedReview.user : r.user }
            : r
        )
      );
      setReplyText('');
      setReplyingToReviewId(null);
      setExpandedThreads(prev => new Set(prev).add(reviewId));
    } catch (error: any) {
      showToast({ message: error.message || 'Reply failed', type: 'error' });
    } finally {
      setIsSubmittingReply(false);
    }
  };

  const handleDeleteReply = async (reviewId: string, replyId: string) => {
    try {
      const updatedReview = await api.deleteReviewReply(reviewId, replyId);
      setReviews(prev =>
        prev.map(r =>
          r._id === reviewId
            ? { ...updatedReview, user: typeof updatedReview.user === 'object' ? updatedReview.user : r.user }
            : r
        )
      );
    } catch (error: any) {
      showToast({ message: error.message || 'Delete failed', type: 'error' });
    }
  };

  const handleLikeReply = async (reviewId: string, replyId: string) => {
    try {
      const updatedReview = await api.likeReviewReply(reviewId, replyId);
      setReviews(prev =>
        prev.map(r =>
          r._id === reviewId
            ? { ...updatedReview, user: typeof updatedReview.user === 'object' ? updatedReview.user : r.user }
            : r
        )
      );
    } catch (error: any) {
      showToast({ message: 'Action failed', type: 'error' });
    }
  };

  const handleDislikeReply = async (reviewId: string, replyId: string) => {
    try {
      const updatedReview = await api.dislikeReviewReply(reviewId, replyId);
      setReviews(prev =>
        prev.map(r =>
          r._id === reviewId
            ? { ...updatedReview, user: typeof updatedReview.user === 'object' ? updatedReview.user : r.user }
            : r
        )
      );
    } catch (error: any) {
      showToast({ message: 'Action failed', type: 'error' });
    }
  };

  const handleAddToCollection = async (collectionId: string) => {
    try {
      let storyId = story?._id;
      const targetColl = collections.find(c => c._id === collectionId);
      const isAlreadyIn = targetColl?.stories?.some((s: any) => s._id === storyId);

      if (isAlreadyIn) {
        setConfirmModal({
          visible: true,
          title: "Remove from Collection",
          message: `Are you sure you want to remove "${story.title}" from "${targetColl.name}"?`,
          onConfirm: async () => {
            setConfirmModal(prev => ({ ...prev, visible: false }));
            try {
              await api.removeFromCollection(collectionId, storyId);
              setCollections(prev => prev.map(c =>
                c._id === collectionId
                  ? { ...c, stories: c.stories.filter((s: any) => s._id !== storyId) }
                  : c
              ));
              showToast({ message: 'Removed from collection', type: 'info' });
            } catch (err: any) {
              showToast({ message: err.message, type: 'error' });
            }
          },
          isDestructive: true
        });
        return;
      }

      // If it's a MangaDex story without a local ID, clone first
      if (!storyId && isMangaDex) {
        const result = await api.cloneMangaDex({
          mangadexId: story.mangadexId || id,
          title: story.title,
          description: story.description,
          coverImage: story.coverImage,
          author: story.author,
          status: story.status,
          totalChapters: story.totalChapters ? String(story.totalChapters) : undefined,
          genres: story.genres,
          year: story.year,
        });
        storyId = result.story._id;
        setStory(result.story);
        setIsMangaDex(false);
      }
      await api.addToCollection(collectionId, storyId);
      setCollections(prev => prev.map(c =>
        c._id === collectionId
          ? { ...c, stories: [...(c.stories || []), { _id: storyId }] }
          : c
      ));
      setShowCollPicker(false);
      showToast({ message: 'Added to collection!', type: 'success' });
    } catch (error: any) {
      showToast({ message: error.message || 'Error updating collection', type: 'error' });
    }
  };

  const handleLike = async () => {
    if (!story || isMangaDex) return;
    try {
      const result = await api.likeStory(story._id);
      setStory({
        ...story,
        likes: result.isLiked
          ? [...(story.likes || []), user?._id]
          : (story.likes || []).filter((id: any) => id !== user?._id),
        dislikes: (story.dislikes || []).filter((id: any) => id !== user?._id)
      });
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    }
  };

  const handleDislike = async () => {
    if (!story || isMangaDex) return;
    try {
      const result = await api.dislikeStory(story._id);
      setStory({
        ...story,
        dislikes: result.isDisliked
          ? [...(story.dislikes || []), user?._id]
          : (story.dislikes || []).filter((id: any) => id !== user?._id),
        likes: (story.likes || []).filter((id: any) => id !== user?._id)
      });
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    }
  };

  const handleToggleFavorite = async () => {
    let storyId = story?._id;
    if (!storyId && isMangaDex) {
      // Clone if it's MangaDex
      try {
        setIsLoading(true);
        const result = await api.cloneMangaDex({
          mangadexId: story.mangadexId || id,
          title: story.title,
          description: story.description,
          coverImage: story.coverImage,
          author: story.author,
          status: story.status,
          totalChapters: story.totalChapters ? String(story.totalChapters) : undefined,
          genres: story.genres,
          year: story.year,
        });
        storyId = result.story._id;
        setStory(result.story);
        setIsMangaDex(false);
      } catch (e: any) {
        showToast({ message: e.message || 'Failed to clone story', type: 'error' });
        return;
      } finally {
        setIsLoading(false);
      }
    }

    if (!storyId) return;

    try {
      const result = await api.toggleFavorite(storyId);
      setProgress(progress ? { ...progress, isFavorite: result.isFavorite } : { isFavorite: result.isFavorite, status: 'Plan to Read', currentChapter: 0 });
      showToast({
        message: result.isFavorite ? 'Added to favorites' : 'Removed from favorites',
        type: 'success'
      });
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    }
  };

  const handleRecommend = async () => {
    let storyId = story?._id;
    if (!storyId && isMangaDex) {
      try {
        setIsLoading(true);
        const result = await api.cloneMangaDex({
          mangadexId: story.mangadexId || id,
          title: story.title,
          description: story.description,
          coverImage: story.coverImage,
          author: story.author,
          status: story.status,
          totalChapters: story.totalChapters ? String(story.totalChapters) : undefined,
          genres: story.genres,
          year: story.year,
        });
        storyId = result.story._id;
        setStory(result.story);
        setIsMangaDex(false);
      } catch (e: any) {
        showToast({ message: e.message || 'Failed to clone story', type: 'error' });
      } finally {
        setIsLoading(false);
      }
    }
    if (!storyId) return;
    try {
      const result = await api.recommendStory(storyId, recoMessage);
      setIsRecommended(result.isRecommended);
      setShowRecoInput(false);
      setRecoMessage('');
      showToast({ message: result.message, type: 'success' });
    } catch (error: any) {
      showToast({ message: error.message, type: 'error' });
    }
  };

  const confirmRecommend = () => {
    if (isRecommended) {
      setConfirmModal({
        visible: true,
        title: "Remove Recommendation",
        message: "Are you sure you want to remove this recommendation?",
        isDestructive: true,
        onConfirm: () => {
          setConfirmModal(prev => ({ ...prev, visible: false }));
          handleRecommend();
        }
      });
    } else {
      setShowRecoInput(!showRecoInput);
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: surface.canvas }]}>
        <ActivityIndicator size="large" color={MatureTones.mineral.highlight} style={{ marginTop: 100 }} />
      </SafeAreaView>
    );
  }

  if (!story) return null;

  const statusLabel = story.status
    ? story.status.charAt(0).toUpperCase() + story.status.slice(1)
    : 'Ongoing';

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
      <Head>
        <title>{`${story.title} (${story.type || 'Story'}) — ChrolloMark`}</title>
        <meta
          name="description"
          content={
            story.description
              ? story.description.slice(0, 155)
              : `Track ${story.title} on ChrolloMark — reviews, progress, and collections.`
          }
        />
      </Head>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        {/* ─── Soft-Brutalist Flush Header ─── */}
        <View style={styles.topHeaderWrap}>
          <View
            style={[
              styles.brutalTopBar,
              {
                backgroundColor: surface.deckBlock,
                borderColor: surface.borderStrong,
                shadowColor: surface.cardSlab,
              },
            ]}>
            <TouchableOpacity
              style={[styles.topBarIconCell, { borderRightColor: surface.borderStrong }]}
              onPress={() => router.back()}>
              <IconSymbol name="arrow.left" size={18} color={surface.ink} />
            </TouchableOpacity>

            <View style={styles.topBarCenter}>
              <View style={[styles.statusDotSmall, { backgroundColor: StatusColors[statusLabel] || MatureTones.mineral.highlight }]} />
              <Text style={[styles.topBarEyebrow, { color: surface.inkMuted }]} numberOfLines={1}>
                {(story.type || 'MANGA').toUpperCase()} · {statusLabel.toUpperCase()}
                {story.year ? ` · ${story.year}` : ''}
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.topBarIconCellRight, { borderLeftColor: surface.borderStrong }]}
              onPress={() => setShowManageModal(true)}>
              <IconSymbol name="ellipsis" size={18} color={surface.ink} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* ─── Unified Soft-Brutalist Hero Card ─── */}
          <View
            style={[
              styles.brutalHeroCard,
              {
                backgroundColor: surface.block,
                borderColor: surface.borderStrong,
                shadowColor: surface.cardSlab,
              },
            ]}>
            <View style={styles.heroTopSection}>
              <View style={[styles.coverFrame, { borderColor: surface.borderStrong, backgroundColor: surface.blockElevated }]}>
                {story.coverImage ? (
                  <Image source={{ uri: api.resolveImageUrl(story.coverImage) }} style={styles.mainCover} contentFit="cover" />
                ) : (
                  <View style={styles.coverFallback}>
                    <IconSymbol name="book.fill" size={36} color={surface.inkDim} />
                  </View>
                )}
              </View>

              <View style={styles.heroMetaCol}>
                <View style={styles.heroTitleRow}>
                  <Text style={[styles.mainTitle, { color: surface.ink }]} numberOfLines={3}>
                    {story.title}
                  </Text>
                  {progress?.isPrivate && (
                    <IconSymbol name="lock.fill" size={14} color={MatureTones.umber.highlight} />
                  )}
                </View>

                <Text style={[styles.mainAuthor, { color: surface.inkMuted }]} numberOfLines={1}>
                  {story.author || 'Unknown Author'}
                </Text>

                {story.genres && story.genres.length > 0 && (
                  <Text style={[styles.heroGenresLine, { color: surface.inkDim }]} numberOfLines={2}>
                    {story.genres.slice(0, 4).join(' · ')}
                  </Text>
                )}
              </View>
            </View>

            {/* Flush Action Band */}
            <View style={[styles.heroActionBand, { borderTopColor: surface.borderStrong }]}>
              <TouchableOpacity
                style={[
                  styles.heroPrimaryCell,
                  {
                    backgroundColor: progress ? MatureTones.mineral.base : MatureTones.terracotta.accent,
                  },
                ]}
                onPress={() => handleAddToLibrary(false)}
                disabled={!!progress}>
                <IconSymbol
                  name={progress ? 'checkmark.circle.fill' : 'plus'}
                  size={16}
                  color={progress ? MatureTones.mineral.text : MatureTones.terracotta.text}
                />
                <Text
                  style={[
                    styles.heroPrimaryCellText,
                    { color: progress ? MatureTones.mineral.text : MatureTones.terracotta.text },
                  ]}>
                  {progress ? 'In Library' : 'Add to Library'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.heroIconCell,
                  {
                    borderLeftColor: surface.borderStrong,
                    backgroundColor: progress?.isFavorite ? MatureTones.crimson.base : surface.blockRecessed,
                  },
                ]}
                onPress={handleToggleFavorite}>
                <IconSymbol
                  name={progress?.isFavorite ? 'heart.fill' : 'heart'}
                  size={18}
                  color={progress?.isFavorite ? MatureTones.crimson.highlight : surface.inkMuted}
                />
              </TouchableOpacity>

              {progress && (
                <TouchableOpacity
                  style={[
                    styles.heroIconCell,
                    {
                      borderLeftColor: surface.borderStrong,
                      backgroundColor: progress.isPrivate ? MatureTones.umber.base : surface.blockRecessed,
                    },
                  ]}
                  onPress={handleTogglePrivacy}>
                  <IconSymbol
                    name={progress.isPrivate ? 'eye.slash.fill' : 'eye.fill'}
                    size={18}
                    color={progress.isPrivate ? MatureTones.umber.highlight : surface.inkMuted}
                  />
                </TouchableOpacity>
              )}

              <AnimatedTouchableOpacity
                style={[
                  styles.heroIconCell,
                  { borderLeftColor: surface.borderStrong },
                  animToggleButtonStyle,
                ]}
                onPress={() => setShowCollPicker(!showCollPicker)}>
                <IconSymbol
                  name="square.grid.2x2.fill"
                  size={18}
                  color={showCollPicker ? '#FFF' : surface.inkMuted}
                />
              </AnimatedTouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.heroIconCell,
                  {
                    borderLeftColor: surface.borderStrong,
                    backgroundColor: surface.blockRecessed,
                  },
                ]}
                onPress={() =>
                  setReportTarget({
                    targetType: 'story',
                    targetId: String(story?._id || id),
                    targetLabel: story?.title || 'Media',
                  })
                }>
                <IconSymbol
                  name="exclamationmark.triangle"
                  size={17}
                  color={surface.inkMuted}
                />
              </TouchableOpacity>
            </View>

            {!progress && (
              <TouchableOpacity
                style={[
                  styles.incognitoBand,
                  {
                    borderTopColor: surface.borderStrong,
                    backgroundColor: surface.blockRecessed,
                  },
                ]}
                onPress={() => handleAddToLibrary(true)}>
                <IconSymbol name="eye.slash.fill" size={14} color={MatureTones.umber.highlight} />
                <Text style={[styles.incognitoBandText, { color: surface.ink }]}>
                  Add Privately (Incognito)
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Integrated Collection Picker Drawer */}
          {showCollPicker && (
            <View style={styles.section}>
              <View
                style={[
                  styles.brutalCard,
                  {
                    backgroundColor: surface.block,
                    borderColor: surface.borderStrong,
                    shadowColor: surface.cardSlab,
                  },
                ]}>
                <View style={[styles.drawerHeader, { borderBottomColor: surface.borderStrong }]}>
                  <IconSymbol name="square.grid.2x2.fill" size={14} color={surface.inkMuted} />
                  <Text style={[styles.drawerHeaderTitle, { color: surface.inkMuted }]}>
                    MANAGE COLLECTIONS
                  </Text>
                </View>

                <View style={styles.collGridWrap}>
                  <TouchableOpacity
                    style={[
                      styles.collTile,
                      styles.collTileDashed,
                      { borderColor: surface.borderStrong, backgroundColor: surface.blockRecessed },
                    ]}
                    onPress={() => router.push('/collection/create' as any)}>
                    <IconSymbol name="plus" size={20} color={MatureTones.mineral.highlight} />
                    <Text style={[styles.collTileName, { color: surface.ink }]}>New List</Text>
                  </TouchableOpacity>

                  {(() => {
                    const visibleColls = collections.slice(0, collections.length > 3 ? 2 : 3);
                    const showSeeMore = collections.length > 3;

                    return (
                      <>
                        {visibleColls.map((coll) => {
                          const isAlreadyIn = coll.stories?.some((s: any) => s._id === (story?._id || id));
                          return (
                            <TouchableOpacity
                              key={coll._id}
                              style={[
                                styles.collTile,
                                {
                                  backgroundColor: surface.blockElevated,
                                  borderColor: isAlreadyIn ? (coll.color || MatureTones.mineral.highlight) : surface.borderStrong,
                                },
                              ]}
                              onPress={() => handleAddToCollection(coll._id)}>
                              <IconSymbol
                                name={isAlreadyIn ? 'checkmark.circle.fill' : 'folder.fill'}
                                size={20}
                                color={coll.color || MatureTones.mineral.highlight}
                              />
                              <Text style={[styles.collTileName, { color: surface.ink }]} numberOfLines={1}>
                                {coll.name}
                              </Text>
                              <Text style={[styles.collTileCount, { color: surface.inkMuted }]}>
                                {coll.stories?.length || 0} items
                              </Text>
                            </TouchableOpacity>
                          );
                        })}

                        {showSeeMore && (
                          <TouchableOpacity
                            style={[
                              styles.collTile,
                              { backgroundColor: surface.blockRecessed, borderColor: surface.borderStrong },
                            ]}
                            onPress={() => setShowFullCollModal(true)}>
                            <IconSymbol name="ellipsis" size={20} color={surface.inkMuted} />
                            <Text style={[styles.collTileName, { color: surface.inkMuted }]}>See All</Text>
                          </TouchableOpacity>
                        )}
                      </>
                    );
                  })()}
                </View>
              </View>
            </View>
          )}

          {/* ─── Flush Vote & Recommend Bar ─── */}
          <View style={styles.section}>
            <View
              style={[
                styles.voteGroupBar,
                {
                  backgroundColor: surface.block,
                  borderColor: surface.borderStrong,
                  shadowColor: surface.cardSlab,
                },
              ]}>
              <TouchableOpacity
                style={[
                  styles.voteBtn,
                  story.likes?.includes(user?._id) && { backgroundColor: MatureTones.mineral.base },
                ]}
                onPress={handleLike}>
                <IconSymbol
                  name={story.likes?.includes(user?._id) ? 'hand.thumbsup.fill' : 'hand.thumbsup'}
                  size={15}
                  color={story.likes?.includes(user?._id) ? MatureTones.mineral.highlight : surface.inkMuted}
                />
                <Text
                  style={[
                    styles.voteText,
                    { color: story.likes?.includes(user?._id) ? MatureTones.mineral.text : surface.inkMuted },
                  ]}>
                  {story.likes?.length || 0}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.voteBtn,
                  { borderLeftWidth: 1.5, borderLeftColor: surface.borderStrong },
                  story.dislikes?.includes(user?._id) && { backgroundColor: MatureTones.crimson.base },
                ]}
                onPress={handleDislike}>
                <IconSymbol
                  name={story.dislikes?.includes(user?._id) ? 'hand.thumbsdown.fill' : 'hand.thumbsdown'}
                  size={15}
                  color={story.dislikes?.includes(user?._id) ? MatureTones.crimson.highlight : surface.inkMuted}
                />
                <Text
                  style={[
                    styles.voteText,
                    { color: story.dislikes?.includes(user?._id) ? MatureTones.crimson.text : surface.inkMuted },
                  ]}>
                  {story.dislikes?.length || 0}
                </Text>
              </TouchableOpacity>

              {!isMangaDex && (
                <TouchableOpacity
                  style={[
                    styles.voteBtn,
                    { flex: 1.4, borderLeftWidth: 1.5, borderLeftColor: surface.borderStrong },
                    isRecommended && { backgroundColor: MatureTones.umber.base },
                  ]}
                  onPress={confirmRecommend}>
                  <IconSymbol
                    name={isRecommended ? 'star.fill' : 'star'}
                    size={15}
                    color={isRecommended ? MatureTones.umber.highlight : surface.inkMuted}
                  />
                  <Text
                    style={[
                      styles.voteText,
                      { color: isRecommended ? MatureTones.umber.text : surface.ink },
                    ]}>
                    {isRecommended ? 'Recommended' : 'Recommend'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {!isMangaDex && showRecoInput && (
              <View
                style={[
                  styles.recoInputContainer,
                  { backgroundColor: surface.block, borderColor: surface.borderStrong },
                ]}>
                <TextInput
                  style={[styles.recoTextInput, { color: surface.ink }]}
                  placeholder="Add a message (optional)..."
                  placeholderTextColor={surface.inkMuted}
                  value={recoMessage}
                  onChangeText={setRecoMessage}
                  multiline
                />
                <View style={styles.recoActionRow}>
                  <TouchableOpacity
                    style={[styles.recoCancelBtn, { borderColor: surface.borderStrong }]}
                    onPress={() => setShowRecoInput(false)}>
                    <Text style={{ color: surface.inkMuted, fontWeight: '700' }}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.recoConfirmBtn, { backgroundColor: MatureTones.umber.accent }]}
                    onPress={() => handleRecommend()}>
                    <Text style={{ color: MatureTones.umber.text, fontWeight: '800' }}>Confirm</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          {/* Friends' Progress Section */}
          {!isMangaDex && friendsProgress.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionEyebrow, { color: surface.inkMuted }]}>FRIENDS PROGRESS</Text>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.friendsProgressScroll}>
                {friendsProgress.map((fp) => {
                  return (
                    <TouchableOpacity
                      key={fp._id}
                      activeOpacity={0.85}
                      onPress={() => fp.user?._id && router.push(`/user/${fp.user._id}` as any)}
                      style={[
                        styles.friendProgressCard,
                        { backgroundColor: surface.block, borderColor: surface.borderStrong },
                      ]}>
                      {fp.user?.avatar ? (
                        <Image source={{ uri: api.resolveImageUrl(fp.user.avatar) }} style={styles.friendAvatar} contentFit="cover" />
                      ) : (
                        <View style={[styles.friendAvatar, { backgroundColor: MatureTones.mineral.base }]}>
                          <Text style={[styles.avatarLetter, { color: MatureTones.mineral.text, fontSize: 13 }]}>
                            {fp.user?.username?.[0]?.toUpperCase() || '?'}
                          </Text>
                        </View>
                      )}
                      <View style={styles.friendMeta}>
                        <Text style={[styles.friendName, { color: surface.ink }]} numberOfLines={1}>
                          {fp.user?.username || 'Reader'}
                        </Text>
                        <Text style={[styles.friendProgressText, { color: MatureTones.mineral.highlight }]}>
                          {isMovie
                            ? (fp.rewatchCount > 0 ? `Watched ×${fp.rewatchCount}` : formatStatusLabel(fp.status))
                            : isEpisodic
                              ? `S${fp.currentSeason || 1} E${fp.currentChapter}`
                              : `${unitLabel[0]}. ${fp.currentChapter}`}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* Description */}
          {story.description ? (
            <View style={styles.section}>
              <Text style={[styles.sectionEyebrow, { color: surface.inkMuted }]}>SYNOPSIS</Text>
              <View
                style={[
                  styles.descriptionCard,
                  { backgroundColor: surface.block, borderColor: surface.borderStrong },
                ]}>
                <Text style={[styles.descriptionText, { color: surface.inkMuted }]}>
                  {story.description}
                </Text>
              </View>
            </View>
          ) : null}

          {/* Seasons Breakdown (for TV / Anime Series with TMDB seasons) */}
          {isEpisodic && Array.isArray(story.seasons) && story.seasons.length > 0 && (
            <View style={styles.section}>
              <Text style={[styles.sectionEyebrow, { color: surface.inkMuted }]}>
                SEASONS ({story.seasons.length})
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 10, paddingVertical: 2 }}>
                {story.seasons.map((s: any) => {
                  const isCurrentSeason = Boolean(progress && displayedSeason === s.seasonNumber);
                  const seasonThumb = s.posterUrl || story.coverImage;
                  const airYear = s.airDate ? String(s.airDate).slice(0, 4) : '';
                  return (
                    <TouchableOpacity
                      key={`season-${s.seasonNumber}`}
                      activeOpacity={progress ? 0.8 : 1}
                      disabled={!progress}
                      onPress={() => {
                        if (!progress) return;
                        displayedSeasonRef.current = s.seasonNumber;
                        displayedChapterRef.current = 1;
                        setDisplayedSeason(s.seasonNumber);
                        setDisplayedChapter(1);
                        setEditSeason(String(s.seasonNumber));
                        setEditChapter('1');
                        scheduleProgressSync(1, s.seasonNumber);
                      }}
                      style={{
                        width: 148,
                        borderRadius: 10,
                        borderWidth: 1.5,
                        borderColor: isCurrentSeason ? MatureTones.mineral.highlight : surface.borderStrong,
                        backgroundColor: isCurrentSeason ? surface.blockElevated : surface.block,
                        overflow: 'hidden',
                        shadowColor: surface.cardSlab,
                        shadowOffset: { width: 3, height: 3 },
                        shadowOpacity: 1,
                        shadowRadius: 0,
                        elevation: 3,
                      }}>
                      {seasonThumb ? (
                        <Image
                          source={{ uri: api.resolveImageUrl(seasonThumb) }}
                          style={{ width: '100%', height: 92 }}
                          contentFit="cover"
                        />
                      ) : (
                        <View
                          style={{
                            width: '100%',
                            height: 92,
                            backgroundColor: surface.blockElevated,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                          <Text style={{ color: surface.inkMuted, fontWeight: '800', fontSize: 16 }}>
                            S{s.seasonNumber}
                          </Text>
                        </View>
                      )}
                      <View style={{ padding: 10, gap: 4 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                          <View
                            style={{
                              paddingHorizontal: 6,
                              paddingVertical: 2,
                              borderRadius: 4,
                              backgroundColor: isCurrentSeason ? MatureTones.mineral.base : surface.blockElevated,
                            }}>
                            <Text
                              style={{
                                fontSize: 10,
                                fontWeight: '800',
                                letterSpacing: 0.6,
                                color: isCurrentSeason ? MatureTones.mineral.text : surface.inkMuted,
                              }}>
                              {isCurrentSeason ? `S${s.seasonNumber} · NOW` : `SEASON ${s.seasonNumber}`}
                            </Text>
                          </View>
                        </View>
                        <Text
                          style={{ color: surface.ink, fontSize: 13, fontWeight: '700' }}
                          numberOfLines={2}>
                          {s.name || `Season ${s.seasonNumber}`}
                        </Text>
                        <Text style={{ color: surface.inkMuted, fontSize: 11, fontWeight: '600' }} numberOfLines={1}>
                          {s.episodeCount > 0 ? `${s.episodeCount} eps` : 'TBA'}
                          {airYear ? ` · ${airYear}` : ''}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* Reading Progress Dashboard */}
          {!isMangaDex && (
            <View style={styles.section}>
              <Text style={[styles.sectionEyebrow, { color: surface.inkMuted }]}>MY PROGRESS</Text>

              {!progress ? (
                <View style={[styles.emptyBox, { backgroundColor: surface.block, borderColor: surface.borderStrong }]}>
                  <Text style={[styles.noReviews, { color: surface.inkMuted }]}>Add to library to track your progress</Text>
                </View>
              ) : (
                <View
                  style={[
                    styles.managementCard,
                    {
                      backgroundColor: surface.block,
                      borderColor: surface.borderStrong,
                      shadowColor: surface.cardSlab,
                    },
                  ]}>
                  {/* Top Flush Bar: Status & Edit Toggle */}
                  <View style={[styles.cardHeader, { borderBottomColor: surface.borderStrong }]}>
                    <TouchableOpacity
                      style={styles.statusDropdownCell}
                      onPress={() => setShowStatusPicker(!showStatusPicker)}>
                      <View style={[styles.statusIndicator, { backgroundColor: StatusColors[progress.status] || MatureTones.mineral.highlight }]} />
                      <Text style={[styles.currentStatusText, { color: surface.ink }]}>{formatStatusLabel(progress.status)}</Text>
                      <IconSymbol name={showStatusPicker ? 'chevron.up' : 'chevron.down'} size={14} color={surface.inkMuted} />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[
                        styles.miniEditCell,
                        { borderLeftColor: surface.borderStrong },
                        isEditingProgress && { backgroundColor: MatureTones.mineral.base },
                      ]}
                      onPress={() => setIsEditingProgress(!isEditingProgress)}>
                      <IconSymbol
                        name={isEditingProgress ? 'xmark' : 'pencil'}
                        size={15}
                        color={isEditingProgress ? MatureTones.mineral.text : surface.inkMuted}
                      />
                    </TouchableOpacity>
                  </View>

                  {showStatusPicker && (
                    <View style={[styles.statusPickerGrid, { borderBottomColor: surface.borderStrong }]}>
                      {['Reading', 'Completed', 'Plan to Read', 'On Hold', 'Dropped'].map((s) => {
                        const active = progress.status === s;
                        const sColor = StatusColors[s] || MatureTones.mineral.highlight;
                        return (
                          <TouchableOpacity
                            key={s}
                            style={[
                              styles.statusPickerItem,
                              { borderColor: active ? sColor : surface.border },
                              active && { backgroundColor: surface.blockElevated },
                            ]}
                            onPress={() => { handleStatusChange(s); setShowStatusPicker(false); }}>
                            <View style={[styles.statusItemSmallDot, { backgroundColor: sColor }]} />
                            <Text style={[styles.statusPickerText, { color: active ? surface.ink : surface.inkMuted }]}>{formatStatusLabel(s)}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  )}

                  <View style={styles.counterBody}>
                    {isMovie ? (
                      <View style={{ gap: 12 }}>
                        {(progress.rewatchCount || 0) === 0 ? (
                          <View
                            style={{
                              borderWidth: 1.5,
                              borderColor: surface.borderStrong,
                              borderRadius: 10,
                              overflow: 'hidden',
                              shadowColor: surface.cardSlab,
                              shadowOffset: { width: 3, height: 3 },
                              shadowOpacity: 1,
                              shadowRadius: 0,
                              elevation: 3,
                            }}>
                            <View
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                paddingHorizontal: 14,
                                paddingVertical: 11,
                                backgroundColor: surface.blockElevated,
                                borderBottomWidth: 1.5,
                                borderBottomColor: surface.borderStrong,
                              }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                <View
                                  style={{
                                    width: 8,
                                    height: 8,
                                    borderRadius: 2,
                                    backgroundColor: (progress.currentMinute || 0) > 0 ? MatureTones.umber.highlight : surface.inkDim,
                                  }}
                                />
                                <Text style={{ fontSize: 12, fontWeight: '900', letterSpacing: 0.7, color: surface.ink }}>
                                  {(progress.currentMinute || 0) > 0 ? `PAUSED AT ${progress.currentMinute} MIN` : 'NOT YET WATCHED'}
                                </Text>
                              </View>
                              <Text style={{ fontSize: 11, fontWeight: '800', color: surface.inkMuted }}>
                                0 WATCHES
                              </Text>
                            </View>

                            <TouchableOpacity
                              activeOpacity={0.85}
                              onPress={handleIncrement}
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 8,
                                paddingVertical: 15,
                                backgroundColor: MatureTones.plum.highlight,
                              }}>
                              <IconSymbol name="play.fill" size={16} color="#fff5ff" />
                              <Text style={{ fontSize: 14, fontWeight: '900', letterSpacing: 0.8, color: '#fff5ff' }}>
                                MARK AS WATCHED
                              </Text>
                            </TouchableOpacity>
                          </View>
                        ) : (
                          <View style={{ gap: 14 }}>
                            <View
                              style={{
                                flexDirection: 'row',
                                alignItems: 'stretch',
                                borderWidth: 1.5,
                                borderColor: surface.borderStrong,
                                borderRadius: 10,
                                overflow: 'hidden',
                                shadowColor: surface.cardSlab,
                                shadowOffset: { width: 3, height: 3 },
                                shadowOpacity: 1,
                                shadowRadius: 0,
                                elevation: 3,
                              }}>
                              <View
                                style={{
                                  flex: 1,
                                  flexDirection: 'row',
                                  alignItems: 'center',
                                  gap: 8,
                                  paddingHorizontal: 14,
                                  paddingVertical: 10,
                                  backgroundColor: MatureTones.mineral.base,
                                }}>
                                <IconSymbol name="checkmark.circle.fill" size={16} color={MatureTones.mineral.highlight} />
                                <Text style={{ fontSize: 12.5, fontWeight: '900', letterSpacing: 0.8, color: MatureTones.mineral.text }}>
                                  WATCHED
                                </Text>
                              </View>
                              <View
                                style={{
                                  paddingHorizontal: 14,
                                  paddingVertical: 10,
                                  justifyContent: 'center',
                                  backgroundColor: surface.blockElevated,
                                  borderLeftWidth: 1.5,
                                  borderLeftColor: surface.borderStrong,
                                }}>
                                <Text style={{ fontSize: 11.5, fontWeight: '900', letterSpacing: 0.5, color: surface.inkMuted }}>
                                  {progress.rewatchCount}× TOTAL
                                </Text>
                              </View>
                            </View>

                            <View style={styles.counterSection}>
                              <TouchableOpacity
                                style={[styles.stepperBtn, { borderColor: surface.borderStrong, backgroundColor: surface.blockRecessed }]}
                                onPress={handleDecrement}>
                                <IconSymbol name="minus" size={22} color={surface.ink} />
                              </TouchableOpacity>

                              <View style={styles.chapterCenter}>
                                <Text style={[styles.bigChapterNumber, { color: surface.ink }]}>
                                  ×{progress.rewatchCount}
                                </Text>
                                <Text style={[styles.counterUnit, { color: surface.inkMuted }]}>
                                  {progress.rewatchCount === 1 ? 'WATCH' : 'REWATCHES'}
                                </Text>
                              </View>

                              <TouchableOpacity
                                style={[styles.stepperBtnPrimary, { backgroundColor: MatureTones.mineral.highlight, borderColor: surface.borderStrong }]}
                                onPress={handleIncrement}>
                                <IconSymbol name="plus" size={22} color="#fff5ff" />
                              </TouchableOpacity>
                            </View>
                          </View>
                        )}

                        <View
                          style={{
                            flexDirection: 'row',
                            alignItems: 'stretch',
                            borderWidth: 1.5,
                            borderColor: surface.border,
                            borderRadius: 8,
                            overflow: 'hidden',
                          }}>
                          <View
                            style={{
                              flex: 1,
                              justifyContent: 'center',
                              paddingHorizontal: 12,
                              paddingVertical: 8,
                              backgroundColor: surface.blockElevated,
                              borderRightWidth: 1.5,
                              borderRightColor: surface.border,
                            }}>
                            <Text style={{ fontSize: 11, fontWeight: '900', letterSpacing: 0.6, color: surface.inkMuted }}>
                              PAUSED AT (MIN)
                            </Text>
                            <Text style={{ fontSize: 9.5, fontWeight: '700', color: surface.inkDim, marginTop: 1 }}>
                              OPTIONAL · IF MID-MOVIE
                            </Text>
                          </View>
                          <TextInput
                            style={{
                              width: 72,
                              textAlign: 'center',
                              fontSize: 15,
                              fontWeight: '900',
                              color: (progress.currentMinute || 0) > 0 ? MatureTones.umber.highlight : surface.inkMuted,
                              backgroundColor: surface.blockRecessed,
                              paddingVertical: 6,
                            }}
                            placeholder="0m"
                            placeholderTextColor={surface.inkDim}
                            value={editMinute}
                            onChangeText={setEditMinute}
                            keyboardType="numeric"
                            returnKeyType="done"
                            onSubmitEditing={handleSaveMovieMinute}
                            onBlur={handleSaveMovieMinute}
                          />
                          <TouchableOpacity
                            activeOpacity={0.85}
                            onPress={handleSaveMovieMinute}
                            style={{
                              justifyContent: 'center',
                              paddingHorizontal: 14,
                              backgroundColor: surface.blockElevated,
                              borderLeftWidth: 1.5,
                              borderLeftColor: surface.border,
                            }}>
                            <Text style={{ fontSize: 11, fontWeight: '900', color: surface.ink }}>
                              SAVE
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ) : (
                      <View style={{ gap: 12 }}>
                        {/* Season Control (Anime & Series) */}
                        {isEpisodic && !isEditingProgress && (
                          seasonList.length > 0 ? (
                            <View style={{ gap: 8 }}>
                              <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={{ gap: 6 }}>
                                {(() => {
                                  const maxKnown = Math.max(...seasonList.map((s) => Number(s.seasonNumber)));
                                  const extraCount = Math.max(0, Number(displayedSeason) - maxKnown);
                                  const extraSeasons = Array.from({ length: extraCount }, (_, i) => ({
                                    seasonNumber: maxKnown + i + 1,
                                    episodeCount: 0,
                                    isCustom: true,
                                  }));
                                  const nextAddSeason = Math.max(maxKnown, Number(displayedSeason)) + 1;
                                  return (
                                    <>
                                      {[...seasonList, ...extraSeasons].map((s: any) => {
                                        const active = Number(s.seasonNumber) === Number(displayedSeason);
                                        return (
                                          <TouchableOpacity
                                            key={`prog-s-${s.seasonNumber}`}
                                            activeOpacity={0.8}
                                            onPress={() => handleJumpToSeason(s.seasonNumber, 1)}
                                            style={{
                                              paddingHorizontal: 10,
                                              paddingVertical: 6,
                                              borderRadius: 8,
                                              borderWidth: 1.5,
                                              borderColor: active ? MatureTones.mineral.highlight : surface.borderStrong,
                                              backgroundColor: active ? MatureTones.mineral.base : surface.blockRecessed,
                                              flexDirection: 'row',
                                              alignItems: 'center',
                                              gap: 5,
                                            }}>
                                            <Text
                                              style={{
                                                fontSize: 12,
                                                fontWeight: '900',
                                                color: active ? MatureTones.mineral.text : surface.ink,
                                              }}>
                                              S{s.seasonNumber}
                                            </Text>
                                            {s.episodeCount > 0 && (
                                              <Text
                                                style={{
                                                  fontSize: 10.5,
                                                  fontWeight: '700',
                                                  color: active ? MatureTones.mineral.highlight : surface.inkMuted,
                                                }}>
                                                {s.episodeCount}ep
                                              </Text>
                                            )}
                                          </TouchableOpacity>
                                        );
                                      })}
                                      <TouchableOpacity
                                        activeOpacity={0.8}
                                        onPress={() => handleJumpToSeason(nextAddSeason, 1)}
                                        style={{
                                          paddingHorizontal: 10,
                                          paddingVertical: 6,
                                          borderRadius: 8,
                                          borderWidth: 1.5,
                                          borderStyle: 'dashed',
                                          borderColor: surface.borderStrong,
                                          backgroundColor: surface.blockRecessed,
                                          flexDirection: 'row',
                                          alignItems: 'center',
                                          gap: 3,
                                        }}>
                                        <Text style={{ fontSize: 12, fontWeight: '900', color: surface.inkMuted }}>
                                          + S{nextAddSeason}
                                        </Text>
                                      </TouchableOpacity>
                                    </>
                                  );
                                })()}
                              </ScrollView>
                              {currentSeasonMeta?.name ? (
                                <Text
                                  style={{
                                    fontSize: 11.5,
                                    fontWeight: '700',
                                    color: surface.inkMuted,
                                    textAlign: 'center',
                                  }}
                                  numberOfLines={1}>
                                  {currentSeasonMeta.name}
                                </Text>
                              ) : null}
                            </View>
                          ) : (
                            <View style={styles.seasonRow}>
                              <TouchableOpacity
                                style={[styles.seasonBtn, { borderColor: surface.borderStrong, backgroundColor: surface.blockRecessed }]}
                                onPress={handleSeasonDecrement}>
                                <IconSymbol name="chevron.left" size={14} color={surface.ink} />
                              </TouchableOpacity>
                              <Text style={[styles.seasonLabel, { color: surface.ink }]}>
                                SEASON {displayedSeason}{story.totalSeasons ? ` / ${story.totalSeasons}` : ''}
                              </Text>
                              <TouchableOpacity
                                style={[styles.seasonBtn, { borderColor: surface.borderStrong, backgroundColor: surface.blockRecessed }]}
                                onPress={handleSeasonIncrement}>
                                <IconSymbol name="chevron.right" size={14} color={surface.ink} />
                              </TouchableOpacity>
                            </View>
                          )
                        )}

                        <View style={styles.counterSection}>
                          <TouchableOpacity
                            style={[styles.stepperBtn, { borderColor: surface.borderStrong, backgroundColor: surface.blockRecessed }]}
                            onPress={handleDecrement}
                            onPressIn={() => startHold('down')}
                            onPressOut={stopHold}>
                            <IconSymbol name="minus" size={22} color={surface.ink} />
                          </TouchableOpacity>

                          <View style={styles.chapterCenter}>
                            {isEditingProgress ? (
                              <View style={{ alignItems: 'center', gap: 8 }}>
                                <View style={styles.inlineEditWrapper}>
                                  {isEpisodic && (
                                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                      <Text style={[styles.editPrefix, { color: surface.inkMuted }]}>S</Text>
                                      <TextInput
                                        style={[styles.centeredChapterInput, { color: MatureTones.mineral.highlight, width: 45 }]}
                                        value={editSeason}
                                        onChangeText={setEditSeason}
                                        keyboardType="numeric"
                                        selectTextOnFocus
                                      />
                                      <Text style={[styles.editPrefix, { color: surface.inkMuted, marginLeft: 8 }]}>E</Text>
                                    </View>
                                  )}
                                  <TextInput
                                    style={[styles.centeredChapterInput, { color: MatureTones.mineral.highlight }]}
                                    value={editChapter}
                                    onChangeText={setEditChapter}
                                    keyboardType="numeric"
                                    returnKeyType="done"
                                    autoFocus
                                    selectTextOnFocus
                                    onSubmitEditing={handleUpdateManualProgress}
                                  />
                                </View>
                                <TouchableOpacity
                                  activeOpacity={0.85}
                                  onPress={handleUpdateManualProgress}
                                  style={{
                                    paddingHorizontal: 14,
                                    paddingVertical: 5,
                                    borderRadius: 6,
                                    borderWidth: 1.5,
                                    borderColor: surface.borderStrong,
                                    backgroundColor: MatureTones.mineral.base,
                                  }}>
                                  <Text style={{ fontSize: 11, fontWeight: '900', letterSpacing: 0.6, color: MatureTones.mineral.text }}>
                                    SAVE
                                  </Text>
                                </TouchableOpacity>
                              </View>
                            ) : (
                              <TouchableOpacity activeOpacity={0.7} onPress={() => setIsEditingProgress(true)} style={{ alignItems: 'center' }}>
                                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
                                  <Text style={[styles.bigChapterNumber, { color: surface.ink }]}>{displayedChapter}</Text>
                                  {currentSeasonEpisodeCap ? (
                                    <Text style={{ fontSize: 15, fontWeight: '800', color: surface.inkMuted }}>
                                      / {currentSeasonEpisodeCap}
                                    </Text>
                                  ) : null}
                                </View>
                                <Text style={[styles.counterUnit, { color: surface.inkMuted }]}>
                                  {isEpisodic ? `S${displayedSeason} · EPISODE` : unitLabel.toUpperCase()}
                                </Text>
                              </TouchableOpacity>
                            )}
                          </View>

                          <TouchableOpacity
                            style={[styles.stepperBtnPrimary, { backgroundColor: MatureTones.mineral.accent, borderColor: surface.borderStrong }]}
                            onPress={handleIncrement}
                            onPressIn={() => startHold('up')}
                            onPressOut={stopHold}>
                            <IconSymbol name="plus" size={22} color={MatureTones.mineral.text} />
                          </TouchableOpacity>
                        </View>

                        {/* Quick Season Transition / Finish Actions */}
                        {isEpisodic && !isEditingProgress && currentSeasonEpisodeCap ? (
                          <View style={{ flexDirection: 'row', gap: 8 }}>
                            {displayedChapter >= currentSeasonEpisodeCap && nextSeasonMeta ? (
                              <TouchableOpacity
                                activeOpacity={0.85}
                                onPress={() => handleJumpToSeason(nextSeasonMeta.seasonNumber, 1)}
                                style={{
                                  flex: 1,
                                  paddingVertical: 9,
                                  borderRadius: 8,
                                  borderWidth: 1.5,
                                  borderColor: surface.borderStrong,
                                  backgroundColor: MatureTones.mineral.base,
                                  alignItems: 'center',
                                }}>
                                <Text style={{ fontSize: 12, fontWeight: '900', letterSpacing: 0.5, color: MatureTones.mineral.text }}>
                                  START SEASON {nextSeasonMeta.seasonNumber} →
                                </Text>
                              </TouchableOpacity>
                            ) : displayedChapter >= currentSeasonEpisodeCap && !nextSeasonMeta && progress.status !== 'Completed' ? (
                              <TouchableOpacity
                                activeOpacity={0.85}
                                onPress={() => handleStatusChange('Completed')}
                                style={{
                                  flex: 1,
                                  paddingVertical: 9,
                                  borderRadius: 8,
                                  borderWidth: 1.5,
                                  borderColor: surface.borderStrong,
                                  backgroundColor: MatureTones.mineral.base,
                                  alignItems: 'center',
                                }}>
                                <Text style={{ fontSize: 12, fontWeight: '900', letterSpacing: 0.5, color: MatureTones.mineral.text }}>
                                  MARK SERIES COMPLETED ✓
                                </Text>
                              </TouchableOpacity>
                            ) : displayedChapter < currentSeasonEpisodeCap ? (
                              <TouchableOpacity
                                activeOpacity={0.85}
                                onPress={() => handleJumpToSeason(displayedSeason, currentSeasonEpisodeCap)}
                                style={{
                                  flex: 1,
                                  paddingVertical: 8,
                                  borderRadius: 8,
                                  borderWidth: 1.5,
                                  borderColor: surface.border,
                                  backgroundColor: surface.blockRecessed,
                                  alignItems: 'center',
                                }}>
                                <Text style={{ fontSize: 11, fontWeight: '800', letterSpacing: 0.5, color: surface.inkMuted }}>
                                  FINISH SEASON {displayedSeason} (E{currentSeasonEpisodeCap})
                                </Text>
                              </TouchableOpacity>
                            ) : null}
                          </View>
                        ) : null}

                        {currentSeasonEpisodeCap && currentSeasonEpisodeCap > 0 && (
                          <View style={{ gap: 6 }}>
                            <View style={[styles.progressBarBg, { backgroundColor: surface.blockRecessed, borderColor: surface.border }]}>
                              <View
                                style={[
                                  styles.progressBarFill,
                                  {
                                    backgroundColor: MatureTones.mineral.highlight,
                                    width: `${Math.min((displayedChapter / currentSeasonEpisodeCap) * 100, 100)}%`,
                                  },
                                ]}
                              />
                            </View>
                            {isEpisodic && story.totalChapters > currentSeasonEpisodeCap ? (
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                                <Text style={{ fontSize: 10.5, fontWeight: '700', color: surface.inkMuted }}>
                                  Season {displayedSeason}: {Math.min(Math.round((displayedChapter / currentSeasonEpisodeCap) * 100), 100)}%
                                </Text>
                                <Text style={{ fontSize: 10.5, fontWeight: '700', color: surface.inkMuted }}>
                                  Series total: {Math.min(overallWatchedEpisodes, story.totalChapters)} / {story.totalChapters} eps
                                </Text>
                              </View>
                            ) : null}
                          </View>
                        )}
                      </View>
                    )}
                  </View>

                  {/* Personal Notes Cell */}
                  <View style={[styles.notesSection, { borderTopColor: surface.borderStrong }]}>
                    <View style={styles.notesHeaderRow}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                        <IconSymbol name="doc.text.fill" size={14} color={MatureTones.plum.highlight} />
                        <Text style={[styles.notesLabel, { color: surface.inkMuted }]}>
                          PERSONAL NOTES
                        </Text>
                      </View>
                      {!isEditingNotes && (
                        <TouchableOpacity
                          activeOpacity={0.8}
                          onPress={() => {
                            setEditNotes(progress.notes || '');
                            setIsEditingNotes(true);
                          }}
                          style={[
                            styles.notesEditBtn,
                            { backgroundColor: surface.blockRecessed, borderColor: surface.border },
                          ]}>
                          <IconSymbol name="pencil" size={11} color={surface.ink} />
                          <Text style={[styles.notesEditBtnText, { color: surface.ink }]}>
                            {progress.notes ? 'Edit' : 'Add Note'}
                          </Text>
                        </TouchableOpacity>
                      )}
                    </View>

                    {isEditingNotes ? (
                      <View style={{ gap: 8 }}>
                        <TextInput
                          value={editNotes}
                          onChangeText={setEditNotes}
                          placeholder="Private thoughts, bookmark note, where you stopped..."
                          placeholderTextColor={surface.inkDim}
                          multiline
                          style={[
                            styles.notesInput,
                            {
                              backgroundColor: surface.blockRecessed,
                              borderColor: surface.border,
                              color: surface.ink,
                            },
                          ]}
                        />
                        <View style={styles.notesActionRow}>
                          <TouchableOpacity
                            activeOpacity={0.8}
                            onPress={() => {
                              setEditNotes(progress.notes || '');
                              setIsEditingNotes(false);
                            }}
                            style={[
                              styles.notesActionBtn,
                              { backgroundColor: surface.blockRecessed, borderColor: surface.border },
                            ]}>
                            <Text style={[styles.notesActionText, { color: surface.inkMuted }]}>Cancel</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            activeOpacity={0.85}
                            disabled={isSavingNotes}
                            onPress={handleSaveNotes}
                            style={[
                              styles.notesActionBtn,
                              { backgroundColor: MatureTones.plum.highlight, borderColor: MatureTones.plum.highlight },
                            ]}>
                            {isSavingNotes ? (
                              <ActivityIndicator size="small" color="#fff5ff" />
                            ) : (
                              <Text style={[styles.notesActionText, { color: '#fff5ff' }]}>Save Note</Text>
                            )}
                          </TouchableOpacity>
                        </View>
                      </View>
                    ) : progress.notes ? (
                      <Text style={[styles.notesBodyText, { color: surface.ink }]}>
                        {progress.notes}
                      </Text>
                    ) : (
                      <Text style={[styles.notesEmptyText, { color: surface.inkDim }]}>
                        No personal notes yet.
                      </Text>
                    )}
                  </View>

                  {/* Flush Privacy Footer */}
                  <View style={[styles.privacyFooter, { borderTopColor: surface.borderStrong }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <IconSymbol
                        name={progress.isPrivate ? 'eye.slash.fill' : 'eye.fill'}
                        size={16}
                        color={progress.isPrivate ? MatureTones.umber.highlight : surface.inkMuted}
                      />
                      <View>
                        <Text style={{ fontSize: 13, fontWeight: '800', color: progress.isPrivate ? MatureTones.umber.highlight : surface.ink }}>
                          {progress.isPrivate ? 'Hidden Story' : 'Public Story'}
                        </Text>
                        <Text style={{ fontSize: 10.5, color: surface.inkMuted }}>
                          {progress.isPrivate ? 'Invisible on your profile' : 'Visible to your friends'}
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      style={[
                        styles.privacySwitch,
                        {
                          backgroundColor: progress.isPrivate ? MatureTones.umber.accent : surface.blockRecessed,
                          borderColor: surface.borderStrong,
                        },
                      ]}
                      activeOpacity={0.8}
                      onPress={handleTogglePrivacy}>
                      <View
                        style={[
                          styles.privacyThumb,
                          { alignSelf: progress.isPrivate ? 'flex-end' : 'flex-start' },
                        ]}
                      />
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>
          )}

          {/* Reviews Section */}
          {!isMangaDex && (
            <View style={styles.section}>
              {(() => {
                const myReview = reviews.find(r => r.user?._id === user?._id);
                const totalReviews = reviews.length;
                const avgRating = totalReviews > 0
                  ? reviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0) / totalReviews
                  : 0;
                const ratingLabels = ['', 'Poor', 'Fair', 'Good', 'Great', 'Masterpiece'];

                const filtered = reviewStarFilter
                  ? reviews.filter(r => Math.round(r.rating) === reviewStarFilter)
                  : reviews;

                const otherReviews = filtered
                  .filter(r => r.user?._id !== user?._id)
                  .sort((a, b) => {
                    if (reviewSort === 'helpful') {
                      const diff = (b.likes?.length || 0) - (a.likes?.length || 0);
                      if (diff !== 0) return diff;
                    } else if (reviewSort === 'highest') {
                      const diff = (b.rating || 0) - (a.rating || 0);
                      if (diff !== 0) return diff;
                    }
                    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
                  });

                const showMyReview = myReview && (!reviewStarFilter || Math.round(myReview.rating) === reviewStarFilter);
                const sortedReviews = showMyReview ? [myReview, ...otherReviews] : otherReviews;

                return (
                  <>
                    <Text style={[styles.sectionEyebrow, { color: surface.inkMuted }]}>
                      REVIEWS {totalReviews > 0 ? `(${totalReviews})` : ''}
                    </Text>

                    {/* Rating Summary & Distribution Card */}
                    {totalReviews > 0 && (
                      <View
                        style={[
                          styles.reviewSummaryCard,
                          {
                            backgroundColor: surface.block,
                            borderColor: surface.borderStrong,
                            shadowColor: surface.cardSlab,
                          },
                        ]}>
                        <View style={[styles.reviewSummaryLeft, { borderRightColor: surface.borderStrong }]}>
                          <Text style={[styles.reviewAvgBig, { color: surface.ink }]}>
                            {avgRating.toFixed(1)}
                          </Text>
                          <View style={styles.summaryStarsMini}>
                            {[1, 2, 3, 4, 5].map((s) => (
                              <IconSymbol
                                key={s}
                                name={s <= Math.round(avgRating) ? 'star.fill' : 'star'}
                                size={11}
                                color={s <= Math.round(avgRating) ? MatureTones.umber.highlight : surface.borderStrong}
                              />
                            ))}
                          </View>
                          <Text style={[styles.summaryCountText, { color: surface.inkMuted }]}>
                            {totalReviews} {totalReviews === 1 ? 'review' : 'reviews'}
                          </Text>
                        </View>

                        <View style={styles.reviewSummaryBars}>
                          {[5, 4, 3, 2, 1].map((star) => {
                            const count = reviews.filter(r => Math.round(r.rating) === star).length;
                            const pct = totalReviews > 0 ? (count / totalReviews) * 100 : 0;
                            const isSelected = reviewStarFilter === star;
                            return (
                              <TouchableOpacity
                                key={star}
                                activeOpacity={0.75}
                                onPress={() => setReviewStarFilter(isSelected ? null : star)}
                                style={[
                                  styles.ratingBarRow,
                                  isSelected && { backgroundColor: MatureTones.umber.base, borderRadius: 4 },
                                ]}>
                                <Text style={[styles.ratingBarLabel, { color: isSelected ? MatureTones.umber.text : surface.inkMuted }]}>
                                  {star}★
                                </Text>
                                <View style={[styles.ratingBarTrack, { backgroundColor: surface.blockRecessed }]}>
                                  <View
                                    style={[
                                      styles.ratingBarFill,
                                      {
                                        width: `${pct}%`,
                                        backgroundColor: isSelected ? MatureTones.umber.highlight : MatureTones.mineral.highlight,
                                      },
                                    ]}
                                  />
                                </View>
                                <Text style={[styles.ratingBarCount, { color: isSelected ? MatureTones.umber.text : surface.inkDim }]}>
                                  {count}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                      </View>
                    )}

                    {/* Flush Composer Card */}
                    {showReviewForm ? (
                      <View
                        style={[
                          styles.reviewFormCard,
                          {
                            backgroundColor: surface.block,
                            borderColor: surface.borderStrong,
                            shadowColor: surface.cardSlab,
                          },
                        ]}>
                        <View style={[styles.reviewFormHeader, { borderBottomColor: surface.borderStrong }]}>
                          <Text style={[styles.reviewFormTitle, { color: surface.ink }]}>
                            {editingReviewId ? 'Edit Your Review' : 'Write a Review'}
                          </Text>
                          <TouchableOpacity
                            hitSlop={8}
                            onPress={() => {
                              setShowReviewForm(false);
                              setEditingReviewId(null);
                              setReviewText('');
                              setReviewRating(5);
                            }}>
                            <IconSymbol name="xmark" size={16} color={surface.inkMuted} />
                          </TouchableOpacity>
                        </View>

                        <View style={[styles.reviewStarsBand, { borderBottomColor: surface.borderStrong }]}>
                          <View style={styles.starsRow}>
                            {[1, 2, 3, 4, 5].map((s) => (
                              <TouchableOpacity key={s} onPress={() => setReviewRating(s)} hitSlop={4}>
                                <IconSymbol
                                  name={s <= reviewRating ? 'star.fill' : 'star'}
                                  size={28}
                                  color={s <= reviewRating ? MatureTones.umber.highlight : surface.borderStrong}
                                />
                              </TouchableOpacity>
                            ))}
                          </View>
                          <Text style={[styles.ratingDescText, { color: MatureTones.umber.highlight }]}>
                            {reviewRating}.0 · {ratingLabels[reviewRating]}
                          </Text>
                        </View>

                        <View style={styles.reviewInputWrap}>
                          <TextInput
                            style={[
                              styles.reviewTitleInput,
                              {
                                color: surface.ink,
                                borderColor: surface.border,
                                backgroundColor: surface.blockRecessed,
                              },
                            ]}
                            placeholder="Review headline (optional)"
                            placeholderTextColor={surface.inkDim}
                            value={reviewTitle}
                            onChangeText={setReviewTitle}
                            maxLength={100}
                          />
                          <TextInput
                            style={[
                              styles.reviewInput,
                              {
                                color: surface.ink,
                                borderColor: surface.border,
                                backgroundColor: surface.blockRecessed,
                              },
                            ]}
                            placeholder="Share your thoughts on the story, art, pacing... (optional)"
                            placeholderTextColor={surface.inkMuted}
                            value={reviewText}
                            onChangeText={setReviewText}
                            maxLength={500}
                            multiline
                          />
                          <View style={styles.reviewMetaFormRow}>
                            <TouchableOpacity
                              activeOpacity={0.85}
                              onPress={() => setReviewSpoiler(!reviewSpoiler)}
                              style={[
                                styles.spoilerToggleBtn,
                                {
                                  backgroundColor: reviewSpoiler ? MatureTones.umber.base : surface.blockRecessed,
                                  borderColor: reviewSpoiler ? MatureTones.umber.highlight : surface.border,
                                },
                              ]}>
                              <View
                                style={[
                                  styles.spoilerCheckBox,
                                  {
                                    borderColor: reviewSpoiler ? MatureTones.umber.highlight : surface.borderStrong,
                                    backgroundColor: reviewSpoiler ? MatureTones.umber.highlight : surface.block,
                                  },
                                ]}>
                                {reviewSpoiler && (
                                  <IconSymbol name="checkmark" size={10} color="#0B0B10" />
                                )}
                              </View>
                              <Text
                                style={[
                                  styles.spoilerToggleText,
                                  { color: reviewSpoiler ? MatureTones.umber.text : surface.ink },
                                ]}>
                                Contains spoilers
                              </Text>
                            </TouchableOpacity>
                            <Text style={[styles.charCountText, { color: surface.inkDim }]}>
                              {reviewText.length}/500
                            </Text>
                          </View>
                        </View>

                        <View style={[styles.reviewFormFooter, { borderTopColor: surface.borderStrong }]}>
                          <TouchableOpacity
                            style={[
                              styles.reviewFormBtn,
                              { borderRightWidth: 1.5, borderRightColor: surface.borderStrong, backgroundColor: surface.blockRecessed },
                            ]}
                            onPress={() => {
                              setShowReviewForm(false);
                              setEditingReviewId(null);
                              setReviewTitle('');
                              setReviewText('');
                              setReviewSpoiler(false);
                              setReviewRating(5);
                            }}>
                            <Text style={[styles.reviewFormBtnText, { color: surface.ink }]}>Cancel</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[
                              styles.reviewFormBtn,
                              { backgroundColor: MatureTones.mineral.accent },
                            ]}
                            disabled={isSubmittingReview}
                            onPress={handleSubmitReview}>
                            {isSubmittingReview ? (
                              <ActivityIndicator size="small" color={MatureTones.mineral.text} />
                            ) : (
                              <Text style={[styles.reviewFormBtnText, { color: MatureTones.mineral.text }]}>
                                {editingReviewId ? 'Update Review' : 'Submit Review'}
                              </Text>
                            )}
                          </TouchableOpacity>
                        </View>
                      </View>
                    ) : (
                      <TouchableOpacity
                        activeOpacity={0.85}
                        style={[
                          styles.rateStorySection,
                          {
                            backgroundColor: surface.block,
                            borderColor: surface.borderStrong,
                            shadowColor: surface.cardSlab,
                          },
                        ]}
                        onPress={() => {
                          if (myReview) {
                            handleEditReview(myReview);
                          } else {
                            setEditingReviewId(null);
                            setReviewRating(5);
                            setReviewText('');
                            setShowReviewForm(true);
                          }
                        }}>
                        <View style={styles.rateStoryLeft}>
                          <Text style={[styles.rateStoryTitle, { color: surface.ink }]}>
                            {myReview ? `Your Review (${myReview.rating.toFixed(1)} ★)` : 'Write a Review'}
                          </Text>
                          <Text style={[styles.rateStorySubtitle, { color: surface.inkMuted }]} numberOfLines={1}>
                            {myReview ? (myReview.text || 'Tap to update your rating or comment') : 'Help others discover this story'}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.rateStoryCell,
                            { borderLeftColor: surface.borderStrong, backgroundColor: MatureTones.mineral.base },
                          ]}>
                          <IconSymbol name="pencil" size={14} color={MatureTones.mineral.text} />
                          <Text style={[styles.rateStoryBtnText, { color: MatureTones.mineral.text }]}>
                            {myReview ? 'Edit' : 'Rate'}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    )}

                    {/* Sort & Filter Strip */}
                    {totalReviews > 1 && (
                      <View style={styles.reviewControlsRow}>
                        <View style={[styles.reviewSortBar, { borderColor: surface.borderStrong, backgroundColor: surface.block }]}>
                          {(
                            [
                              { key: 'helpful' as const, label: 'Helpful' },
                              { key: 'newest' as const, label: 'Newest' },
                              { key: 'highest' as const, label: 'Top Rated' },
                            ] as const
                          ).map((opt, idx) => {
                            const active = reviewSort === opt.key;
                            return (
                              <TouchableOpacity
                                key={opt.key}
                                style={[
                                  styles.reviewSortCell,
                                  idx < 2 && { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                                  active && { backgroundColor: MatureTones.mineral.base },
                                ]}
                                onPress={() => setReviewSort(opt.key)}>
                                <Text
                                  style={[
                                    styles.reviewSortText,
                                    { color: active ? MatureTones.mineral.text : surface.inkMuted },
                                  ]}>
                                  {opt.label}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>

                        {reviewStarFilter !== null && (
                          <TouchableOpacity
                            style={[styles.clearStarBtn, { borderColor: surface.borderStrong, backgroundColor: MatureTones.umber.base }]}
                            onPress={() => setReviewStarFilter(null)}>
                            <Text style={{ fontSize: 11, fontWeight: '800', color: MatureTones.umber.text }}>
                              {reviewStarFilter}★ ×
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}

                    {sortedReviews.length === 0 ? (
                      <View style={[styles.emptyBox, { backgroundColor: surface.block, borderColor: surface.borderStrong }]}>
                        <Text style={[styles.noReviews, { color: surface.inkMuted }]}>
                          {reviewStarFilter ? `No ${reviewStarFilter}-star reviews yet.` : 'No reviews yet. Be the first!'}
                        </Text>
                      </View>
                    ) : (
                      <>
                        {sortedReviews.slice(0, visibleReviewsCount).map((review: any) => {
                          const reviewerId = typeof review.user === 'object' ? review.user?._id : review.user;
                          const isMine = reviewerId === user?._id;
                          const reviewerName = (typeof review.user === 'object' ? review.user?.username : null) || (isMine ? user?.username : null) || 'Reader';
                          const reviewerAvatar = (typeof review.user === 'object' ? review.user?.avatar : null) || (isMine ? user?.avatar : null);
                          const isExpanded = expandedReviewIds.has(review._id);
                          const isLongText = (review.text?.length || 0) > 160;
                          const isLiked = review.likes?.includes(user?._id);
                          const isDisliked = review.dislikes?.includes(user?._id);

                          const sortedReplies = [...(review.replies || [])].sort((a: any, b: any) => {
                            const likeDiff = (b.likes?.length || 0) - (a.likes?.length || 0);
                            if (likeDiff !== 0) return likeDiff;
                            return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
                          });
                          const isThreadExpanded = expandedThreads.has(review._id);
                          const visibleReplyLimit = visibleRepliesMap[review._id] || 5;
                          const topReply = sortedReplies[0];
                          const hasQualifyingTopReply = !!topReply && (topReply.likes?.length || 0) >= 1;
                          const displayedReplies = isThreadExpanded
                            ? sortedReplies.slice(0, visibleReplyLimit)
                            : hasQualifyingTopReply
                            ? [topReply]
                            : [];
                          const hasMoreReplies = isThreadExpanded && sortedReplies.length > visibleReplyLimit;
                          const showThreadBox = sortedReplies.length > 0 || replyingToReviewId === review._id;

                          return (
                            <View
                              key={review._id}
                              style={[
                                styles.reviewCard,
                                {
                                  backgroundColor: surface.block,
                                  borderColor: isMine ? MatureTones.mineral.highlight : surface.borderStrong,
                                  shadowColor: surface.cardSlab,
                                },
                              ]}>
                              <View style={styles.reviewTopBody}>
                                <View style={styles.reviewHeaderRow}>
                                  <TouchableOpacity
                                    activeOpacity={0.75}
                                    disabled={!reviewerId}
                                    onPress={() => reviewerId && router.push(`/user/${reviewerId}` as any)}
                                    style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
                                    {reviewerAvatar && !failedAvatars.has(`rev-${review._id}`) ? (
                                      <Image
                                        source={{ uri: api.resolveImageUrl(reviewerAvatar) }}
                                        style={[styles.reviewAvatarImg, { borderColor: surface.borderStrong }]}
                                        contentFit="cover"
                                        onError={(e) => {
                                          if (__DEV__) console.log('Review avatar error:', api.resolveImageUrl(reviewerAvatar), e);
                                          setFailedAvatars(prev => new Set(prev).add(`rev-${review._id}`));
                                        }}
                                      />
                                    ) : (
                                      <View style={[styles.reviewAvatar, { backgroundColor: MatureTones.mineral.base, borderColor: surface.borderStrong }]}>
                                        <Text style={{ fontSize: 13, fontWeight: '900', color: MatureTones.mineral.text }}>
                                          {reviewerName?.[0]?.toUpperCase() || '?'}
                                        </Text>
                                      </View>
                                    )}

                                    <View style={{ flex: 1 }}>
                                      <Text style={{ fontSize: 13.5, fontWeight: '800', color: surface.ink }} numberOfLines={1}>
                                        {reviewerName}{isMine ? ' (You)' : ''}
                                      </Text>
                                      <Text style={{ fontSize: 10.5, fontWeight: '600', color: surface.inkMuted }}>
                                        {new Date(review.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                                      </Text>
                                    </View>
                                  </TouchableOpacity>

                                  <View style={styles.inlineStarRating}>
                                    {review.spoiler && (
                                      <View
                                        style={[
                                          styles.reviewSpoilerBadge,
                                          { backgroundColor: MatureTones.umber.base, borderColor: MatureTones.umber.highlight },
                                        ]}>
                                        <IconSymbol name="exclamationmark.triangle.fill" size={9} color={MatureTones.umber.highlight} />
                                        <Text style={[styles.reviewSpoilerBadgeText, { color: MatureTones.umber.text }]}>
                                          SPOILER
                                        </Text>
                                      </View>
                                    )}
                                    <IconSymbol name="star.fill" size={12} color={MatureTones.umber.highlight} />
                                    <Text style={{ fontSize: 13, fontWeight: '900', color: surface.ink }}>
                                      {review.rating.toFixed(1)}
                                    </Text>
                                  </View>
                                </View>

                                {review.title ? (
                                  <Text style={[styles.reviewHeadline, { color: surface.ink }]}>
                                    {review.title}
                                  </Text>
                                ) : null}

                                {review.spoiler && !revealedSpoilerIds.has(review._id) ? (
                                  <TouchableOpacity
                                    activeOpacity={0.85}
                                    onPress={() =>
                                      setRevealedSpoilerIds((prev) => new Set(prev).add(review._id))
                                    }
                                    style={[
                                      styles.spoilerCoverBox,
                                      { backgroundColor: surface.blockRecessed, borderColor: MatureTones.umber.accent },
                                    ]}>
                                    <IconSymbol name="eye.fill" size={15} color={MatureTones.umber.highlight} />
                                    <Text style={[styles.spoilerCoverText, { color: MatureTones.umber.text }]}>
                                      Contains spoilers — Tap to reveal
                                    </Text>
                                  </TouchableOpacity>
                                ) : review.text ? (
                                  <View style={{ gap: 4 }}>
                                    <Text
                                      style={{ fontSize: 13, lineHeight: 19, color: surface.ink }}
                                      numberOfLines={isExpanded ? undefined : 4}>
                                      {review.text}
                                    </Text>
                                    {isLongText && (
                                      <TouchableOpacity
                                        onPress={() =>
                                          setExpandedReviewIds((prev) => {
                                            const next = new Set(prev);
                                            if (next.has(review._id)) next.delete(review._id);
                                            else next.add(review._id);
                                            return next;
                                          })
                                        }>
                                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: MatureTones.mineral.highlight }}>
                                          {isExpanded ? 'Show less' : 'Read more'}
                                        </Text>
                                      </TouchableOpacity>
                                    )}
                                  </View>
                                ) : (
                                  <Text style={{ fontSize: 12, fontStyle: 'italic', color: surface.inkDim }}>
                                    Rated {review.rating} stars without comment.
                                  </Text>
                                )}
                              </View>

                              <View style={[styles.reviewFooterBar, { borderTopColor: surface.borderStrong }]}>
                                <TouchableOpacity
                                  activeOpacity={0.8}
                                  style={[
                                    styles.reviewFooterActionCell,
                                    {
                                      borderRightColor: surface.borderStrong,
                                      backgroundColor: isLiked ? MatureTones.mineral.base : surface.blockRecessed,
                                    },
                                  ]}
                                  onPress={() => handleLikeReview(review._id)}>
                                  <IconSymbol
                                    name={isLiked ? 'hand.thumbsup.fill' : 'hand.thumbsup'}
                                    size={14}
                                    color={isLiked ? MatureTones.mineral.highlight : surface.inkMuted}
                                  />
                                  <Text
                                    style={{
                                      fontSize: 12,
                                      fontWeight: '800',
                                      color: isLiked ? MatureTones.mineral.text : surface.inkMuted,
                                    }}>
                                    Helpful{review.likes?.length ? ` (${review.likes.length})` : ''}
                                  </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                  activeOpacity={0.8}
                                  style={[
                                    styles.reviewFooterActionCell,
                                    {
                                      borderRightColor: surface.borderStrong,
                                      backgroundColor: isDisliked ? MatureTones.crimson.base : surface.blockRecessed,
                                    },
                                  ]}
                                  onPress={() => handleDislikeReview(review._id)}>
                                  <IconSymbol
                                    name={isDisliked ? 'hand.thumbsdown.fill' : 'hand.thumbsdown'}
                                    size={14}
                                    color={isDisliked ? MatureTones.crimson.highlight : surface.inkMuted}
                                  />
                                  {!!review.dislikes?.length && (
                                    <Text
                                      style={{
                                        fontSize: 12,
                                        fontWeight: '800',
                                        color: isDisliked ? MatureTones.crimson.text : surface.inkMuted,
                                      }}>
                                      {review.dislikes.length}
                                    </Text>
                                  )}
                                </TouchableOpacity>

                                <TouchableOpacity
                                  activeOpacity={0.8}
                                  style={[
                                    styles.reviewFooterReplyCell,
                                    {
                                      backgroundColor: replyingToReviewId === review._id ? MatureTones.mineral.base : surface.block,
                                    },
                                  ]}
                                  onPress={() => {
                                    setReplyingToReviewId(prev => prev === review._id ? null : review._id);
                                    setReplyText('');
                                  }}>
                                  <IconSymbol
                                    name="bubble.left.fill"
                                    size={13}
                                    color={replyingToReviewId === review._id ? MatureTones.mineral.highlight : surface.inkMuted}
                                  />
                                  <Text
                                    style={{
                                      fontSize: 12,
                                      fontWeight: '800',
                                      color: replyingToReviewId === review._id ? MatureTones.mineral.text : surface.inkMuted,
                                    }}>
                                    Reply
                                  </Text>
                                </TouchableOpacity>

                                {isMine ? (
                                  <View style={styles.reviewOwnerCells}>
                                    <TouchableOpacity
                                      activeOpacity={0.8}
                                      style={[
                                        styles.reviewOwnerCell,
                                        { borderLeftColor: surface.borderStrong, backgroundColor: MatureTones.mineral.base },
                                      ]}
                                      onPress={() => handleEditReview(review)}>
                                      <IconSymbol name="pencil" size={16} color={MatureTones.mineral.highlight} />
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                      activeOpacity={0.8}
                                      style={[
                                        styles.reviewOwnerCell,
                                        { borderLeftColor: surface.borderStrong, backgroundColor: MatureTones.crimson.base },
                                      ]}
                                      onPress={() => { setReviewToDelete(review._id); setShowDeleteConfirm(true); }}>
                                      <IconSymbol name="trash" size={16} color={MatureTones.crimson.highlight} />
                                    </TouchableOpacity>
                                  </View>
                                ) : (
                                  <TouchableOpacity
                                    activeOpacity={0.8}
                                    style={[
                                      styles.reviewOwnerCell,
                                      { borderLeftColor: surface.borderStrong, backgroundColor: surface.blockRecessed },
                                    ]}
                                    onPress={() =>
                                      setReportTarget({
                                        targetType: 'review',
                                        targetId: review._id,
                                        parentId: String(story?._id || id),
                                        targetLabel: `${reviewerName}'s review`,
                                      })
                                    }>
                                    <IconSymbol name="exclamationmark.triangle" size={15} color={surface.inkMuted} />
                                  </TouchableOpacity>
                                )}
                              </View>

                              {/* ─── Review Thread (Soft-Brutalist Flush-Grid Bands) ─── */}
                              {showThreadBox && (
                                <View style={[styles.threadBox, { borderTopColor: surface.borderStrong, backgroundColor: surface.blockRecessed }]}>
                                  {replyingToReviewId === review._id && (
                                    <View
                                      style={[
                                        styles.replyComposerBand,
                                        displayedReplies.length > 0 && { borderBottomWidth: 1.5, borderBottomColor: surface.borderStrong },
                                        { backgroundColor: surface.blockElevated },
                                      ]}>
                                      <View style={styles.replyComposerTopRow}>
                                        {user?.avatar && !failedAvatars.has('me-reply') ? (
                                          <Image
                                            source={{ uri: api.resolveImageUrl(user.avatar) }}
                                            style={[styles.replyAvatarImg, { borderColor: surface.borderStrong }]}
                                            contentFit="cover"
                                            onError={() => setFailedAvatars(prev => new Set(prev).add('me-reply'))}
                                          />
                                        ) : (
                                          <View style={[styles.replyAvatar, { backgroundColor: MatureTones.mineral.base, borderColor: surface.borderStrong }]}>
                                            <Text style={{ fontSize: 10, fontWeight: '900', color: MatureTones.mineral.text }}>
                                              {user?.username?.[0]?.toUpperCase() || '?'}
                                            </Text>
                                          </View>
                                        )}

                                        <TextInput
                                          style={[styles.replyComposerInput, { color: surface.ink }]}
                                          placeholder="Add a reply..."
                                          placeholderTextColor={surface.inkMuted}
                                          value={replyText}
                                          onChangeText={setReplyText}
                                          maxLength={500}
                                          autoFocus
                                          returnKeyType="send"
                                          onSubmitEditing={() => handleReplySubmit(review._id)}
                                        />
                                      </View>

                                      <View style={[styles.replyComposerFooter, { borderTopColor: surface.borderStrong }]}>
                                        <TouchableOpacity
                                          style={[styles.replyComposerBtn, { borderRightWidth: 1.5, borderRightColor: surface.borderStrong, backgroundColor: surface.blockRecessed }]}
                                          onPress={() => {
                                            setReplyingToReviewId(null);
                                            setReplyText('');
                                          }}>
                                          <Text style={{ fontSize: 12, fontWeight: '800', color: surface.inkMuted }}>
                                            Cancel
                                          </Text>
                                        </TouchableOpacity>

                                        <TouchableOpacity
                                          style={[
                                            styles.replyComposerBtn,
                                            { backgroundColor: replyText.trim() ? MatureTones.mineral.accent : surface.block },
                                          ]}
                                          disabled={isSubmittingReply || !replyText.trim()}
                                          onPress={() => handleReplySubmit(review._id)}>
                                          {isSubmittingReply ? (
                                            <ActivityIndicator size="small" color={MatureTones.mineral.text} />
                                          ) : (
                                            <Text
                                              style={{
                                                fontSize: 12,
                                                fontWeight: '900',
                                                color: replyText.trim() ? MatureTones.mineral.text : surface.inkDim,
                                              }}>
                                              Reply
                                            </Text>
                                          )}
                                        </TouchableOpacity>
                                      </View>
                                    </View>
                                  )}

                                  {displayedReplies.length > 0 && (
                                    <View style={[styles.replySpineContainer, { borderLeftColor: MatureTones.mineral.highlight }]}>
                                      {displayedReplies.map((reply: any) => {
                                        const replyUserId = typeof reply.user === 'object' ? reply.user?._id : reply.user;
                                        const isMyReply = replyUserId === user?._id;
                                        const replyUserName = (typeof reply.user === 'object' ? reply.user?.username : null) || (isMyReply ? user?.username : null) || 'Reader';
                                        const replyUserAvatar = (typeof reply.user === 'object' ? reply.user?.avatar : null) || (isMyReply ? user?.avatar : null);
                                        const isReplyLiked = reply.likes?.includes(user?._id);
                                        const isReplyDisliked = reply.dislikes?.includes(user?._id);

                                        return (
                                          <View
                                            key={reply._id}
                                            style={[
                                              styles.replyCard,
                                              {
                                                backgroundColor: surface.block,
                                                borderColor: isMyReply ? MatureTones.mineral.highlight : surface.borderStrong,
                                              },
                                            ]}>
                                            <View style={styles.replyBandBody}>
                                              <TouchableOpacity
                                                activeOpacity={0.75}
                                                disabled={!replyUserId}
                                                onPress={() => replyUserId && router.push(`/user/${replyUserId}` as any)}
                                                style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                                                {replyUserAvatar && !failedAvatars.has(`rep-${reply._id}`) ? (
                                                  <Image
                                                    source={{ uri: api.resolveImageUrl(replyUserAvatar) }}
                                                    style={[styles.replyAvatarImg, { borderColor: surface.borderStrong }]}
                                                    contentFit="cover"
                                                    onError={() => setFailedAvatars(prev => new Set(prev).add(`rep-${reply._id}`))}
                                                  />
                                                ) : (
                                                  <View style={[styles.replyAvatar, { backgroundColor: MatureTones.mineral.base, borderColor: surface.borderStrong }]}>
                                                    <Text style={{ fontSize: 10, fontWeight: '900', color: MatureTones.mineral.text }}>
                                                      {replyUserName?.[0]?.toUpperCase() || '?'}
                                                    </Text>
                                                  </View>
                                                )}
                                                <Text style={{ fontSize: 12.5, fontWeight: '800', color: surface.ink }} numberOfLines={1}>
                                                  {replyUserName}{isMyReply ? ' (You)' : ''}
                                                </Text>
                                                <Text style={{ fontSize: 10, fontWeight: '600', color: surface.inkDim }}>
                                                  · {new Date(reply.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                                </Text>
                                              </TouchableOpacity>

                                              <Text style={{ fontSize: 12.5, lineHeight: 18, color: surface.ink }}>
                                                {reply.text}
                                              </Text>
                                            </View>

                                            <View style={[styles.replyActionBar, { borderTopColor: surface.borderStrong }]}>
                                              <TouchableOpacity
                                                activeOpacity={0.8}
                                                style={[
                                                  styles.replyActionCell,
                                                  {
                                                    borderRightColor: surface.borderStrong,
                                                    backgroundColor: isReplyLiked ? MatureTones.mineral.base : surface.blockRecessed,
                                                  },
                                                ]}
                                                onPress={() => handleLikeReply(review._id, reply._id)}>
                                                <IconSymbol
                                                  name={isReplyLiked ? 'hand.thumbsup.fill' : 'hand.thumbsup'}
                                                  size={14}
                                                  color={isReplyLiked ? MatureTones.mineral.highlight : surface.inkMuted}
                                                />
                                                {!!reply.likes?.length && (
                                                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: isReplyLiked ? MatureTones.mineral.text : surface.inkMuted }}>
                                                    {reply.likes.length}
                                                  </Text>
                                                )}
                                              </TouchableOpacity>

                                              <TouchableOpacity
                                                activeOpacity={0.8}
                                                style={[
                                                  styles.replyActionCell,
                                                  {
                                                    borderRightColor: surface.borderStrong,
                                                    backgroundColor: isReplyDisliked ? MatureTones.crimson.base : surface.blockRecessed,
                                                  },
                                                ]}
                                                onPress={() => handleDislikeReply(review._id, reply._id)}>
                                                <IconSymbol
                                                  name={isReplyDisliked ? 'hand.thumbsdown.fill' : 'hand.thumbsdown'}
                                                  size={14}
                                                  color={isReplyDisliked ? MatureTones.crimson.highlight : surface.inkMuted}
                                                />
                                                {!!reply.dislikes?.length && (
                                                  <Text style={{ fontSize: 11.5, fontWeight: '800', color: isReplyDisliked ? MatureTones.crimson.text : surface.inkMuted }}>
                                                    {reply.dislikes.length}
                                                  </Text>
                                                )}
                                              </TouchableOpacity>

                                              <View style={{ flex: 1 }} />

                                              {isMyReply ? (
                                                <TouchableOpacity
                                                  activeOpacity={0.8}
                                                  style={[
                                                    styles.replyDeleteCell,
                                                    { borderLeftColor: surface.borderStrong, backgroundColor: MatureTones.crimson.base },
                                                  ]}
                                                  onPress={() => handleDeleteReply(review._id, reply._id)}>
                                                  <IconSymbol name="trash" size={15} color={MatureTones.crimson.highlight} />
                                                </TouchableOpacity>
                                              ) : (
                                                <TouchableOpacity
                                                  activeOpacity={0.8}
                                                  style={[
                                                    styles.replyDeleteCell,
                                                    { borderLeftColor: surface.borderStrong, backgroundColor: surface.blockRecessed },
                                                  ]}
                                                  onPress={() =>
                                                    setReportTarget({
                                                      targetType: 'reply',
                                                      targetId: reply._id,
                                                      parentId: review._id,
                                                      targetLabel: `${replyUserName}'s reply`,
                                                    })
                                                  }>
                                                  <IconSymbol name="exclamationmark.triangle" size={14} color={surface.inkMuted} />
                                                </TouchableOpacity>
                                              )}
                                            </View>
                                          </View>
                                        );
                                      })}
                                    </View>
                                  )}

                                  {hasMoreReplies && (
                                    <TouchableOpacity
                                      style={[styles.showMoreRepliesBand, { borderTopColor: surface.borderStrong, backgroundColor: surface.block }]}
                                      onPress={() =>
                                        setVisibleRepliesMap(m => ({
                                          ...m,
                                          [review._id]: (m[review._id] || 5) + 5,
                                        }))
                                      }>
                                      <Text style={{ fontSize: 11.5, fontWeight: '800', color: MatureTones.mineral.highlight }}>
                                        Show more ({sortedReplies.length - visibleReplyLimit} remaining)
                                      </Text>
                                    </TouchableOpacity>
                                  )}

                                  {sortedReplies.length > 0 && (isThreadExpanded || !hasQualifyingTopReply || sortedReplies.length > 1) && (
                                    <TouchableOpacity
                                      style={[
                                        styles.threadToggleFooterBand,
                                        (displayedReplies.length > 0 || replyingToReviewId === review._id) && { borderTopWidth: 1.5, borderTopColor: surface.borderStrong },
                                        { backgroundColor: surface.blockElevated },
                                      ]}
                                      onPress={() => {
                                        setExpandedThreads(prev => {
                                          const next = new Set(prev);
                                          if (next.has(review._id)) {
                                            next.delete(review._id);
                                          } else {
                                            next.add(review._id);
                                            setVisibleRepliesMap(m => ({ ...m, [review._id]: m[review._id] || 5 }));
                                          }
                                          return next;
                                        });
                                      }}>
                                      <Text style={{ fontSize: 11.5, fontWeight: '900', color: MatureTones.mineral.highlight, letterSpacing: 0.3 }}>
                                        {isThreadExpanded
                                          ? 'HIDE REPLIES'
                                          : `${sortedReplies.length} ${sortedReplies.length === 1 ? 'REPLY' : 'REPLIES'}`}
                                      </Text>
                                      <IconSymbol
                                        name={isThreadExpanded ? 'chevron.up' : 'chevron.down'}
                                        size={12}
                                        color={MatureTones.mineral.highlight}
                                      />
                                    </TouchableOpacity>
                                  )}
                                </View>
                              )}
                            </View>
                          );
                        })}

                        {sortedReviews.length > visibleReviewsCount && (
                          <TouchableOpacity
                            style={[styles.showMoreReviewsBtn, { borderColor: surface.borderStrong, backgroundColor: surface.block }]}
                            onPress={() => setVisibleReviewsCount(c => c + 5)}>
                            <Text style={{ fontSize: 12.5, fontWeight: '900', color: MatureTones.mineral.highlight }}>
                              Show more reviews ({sortedReviews.length - visibleReviewsCount} remaining)
                            </Text>
                          </TouchableOpacity>
                        )}
                      </>
                    )}
                  </>
                );
              })()}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Management Options Modal */}
      {showManageModal && (
        <View style={StyleSheet.absoluteFill}>
          <TouchableOpacity
            activeOpacity={1}
            style={styles.modalOverlay}
            onPress={() => setShowManageModal(false)}
          />
          <View style={[styles.optionsMenu, { backgroundColor: surface.canvas, borderColor: surface.borderStrong }]}>
            <View style={[styles.optionsHeader, { borderBottomColor: surface.borderStrong }]}>
              <Text style={[styles.optionsTitle, { color: surface.ink }]}>Manage Story</Text>
              <TouchableOpacity onPress={() => setShowManageModal(false)} hitSlop={8}>
                <IconSymbol name="xmark" size={20} color={surface.ink} />
              </TouchableOpacity>
            </View>

            <View style={styles.optionsBody}>
              {progress && (
                <TouchableOpacity
                  style={styles.optionItem}
                  onPress={() => { setShowManageModal(false); handleRemoveFromLibrary(); }}>
                  <IconSymbol name="minus.circle.fill" size={20} color={MatureTones.crimson.highlight} />
                  <Text style={[styles.optionText, { color: MatureTones.crimson.highlight }]}>Remove from Library</Text>
                </TouchableOpacity>
              )}

              {user?.role === 'admin' && !isMangaDex && (
                <>
                  <TouchableOpacity
                    style={styles.optionItem}
                    onPress={() => {
                      setShowManageModal(false);
                      router.push(`/story/add?id=${story._id}` as any);
                    }}>
                    <IconSymbol name="pencil" size={20} color={MatureTones.mineral.highlight} />
                    <Text style={[styles.optionText, { color: surface.ink }]}>Edit Story Data</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.optionItem}
                    onPress={handleDeleteStory}>
                    <IconSymbol name="list.bullet.rectangle.portrait" size={20} color={MatureTones.crimson.highlight} />
                    <Text style={[styles.optionText, { color: MatureTones.crimson.highlight }]}>Delete (Permanent)</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        </View>
      )}

      {/* Full Collections Modal */}
      {showFullCollModal && (
        <View style={StyleSheet.absoluteFill}>
          <TouchableOpacity
            activeOpacity={1}
            style={styles.modalOverlay}
            onPress={() => setShowFullCollModal(false)}
          />
          <View style={[styles.optionsMenu, { backgroundColor: surface.canvas, borderColor: surface.borderStrong, maxHeight: '80%' }]}>
            <View style={[styles.optionsHeader, { borderBottomColor: surface.borderStrong }]}>
              <Text style={[styles.optionsTitle, { color: surface.ink }]}>All Collections</Text>
              <TouchableOpacity onPress={() => setShowFullCollModal(false)} hitSlop={8}>
                <IconSymbol name="xmark" size={20} color={surface.ink} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.fullCollGrid}>
              {collections.map((coll) => {
                const isAlreadyIn = coll.stories?.some((s: any) => s._id === story._id);
                return (
                  <TouchableOpacity
                    key={coll._id}
                    style={[
                      styles.collTile,
                      {
                        backgroundColor: surface.block,
                        borderColor: isAlreadyIn ? (coll.color || MatureTones.mineral.highlight) : surface.borderStrong,
                      },
                    ]}
                    onPress={() => handleAddToCollection(coll._id)}>
                    <IconSymbol
                      name={isAlreadyIn ? 'checkmark.circle.fill' : 'folder.fill'}
                      size={22}
                      color={coll.color || MatureTones.mineral.highlight}
                    />
                    <Text style={[styles.collTileName, { color: surface.ink }]} numberOfLines={1}>{coll.name}</Text>
                    <Text style={[styles.collTileCount, { color: surface.inkMuted }]}>{coll.stories?.length || 0} stories</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      )}

      <ConfirmModal
        visible={confirmModal.visible}
        title={confirmModal.title}
        message={confirmModal.message}
        onConfirm={confirmModal.onConfirm}
        onCancel={() => setConfirmModal(prev => ({ ...prev, visible: false }))}
        isDestructive={confirmModal.isDestructive}
      />
      <ConfirmModal
        visible={showDeleteConfirm}
        title="Delete Review"
        message="Are you sure you want to delete your review?"
        onConfirm={handleDeleteReview}
        onCancel={() => { setShowDeleteConfirm(false); setReviewToDelete(null); }}
        isDestructive={true}
      />
      <ReportModal
        target={reportTarget}
        onClose={() => setReportTarget(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    maxWidth: 1080,
    width: '100%',
    alignSelf: 'center',
    paddingBottom: 60,
  },

  // ─── Top Header ───
  topHeaderWrap: {
    maxWidth: 1080,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: 6,
    paddingBottom: 10,
  },
  brutalTopBar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 46,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  topBarIconCell: {
    width: 44,
    borderRightWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarCenter: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  statusDotSmall: {
    width: 7,
    height: 7,
    borderRadius: 2,
  },
  topBarEyebrow: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  topBarIconCellRight: {
    width: 44,
    borderLeftWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ─── Unified Hero Card ───
  brutalHeroCard: {
    marginHorizontal: Spacing.md,
    marginBottom: 18,
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  heroTopSection: {
    flexDirection: 'row',
    padding: 14,
    gap: 14,
  },
  coverFrame: {
    width: 112,
    height: 164,
    borderRadius: 10,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  mainCover: { width: '100%', height: '100%' },
  coverFallback: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  heroMetaCol: {
    flex: 1,
    justifyContent: 'center',
    gap: 6,
  },
  heroTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mainTitle: {
    fontSize: 19,
    fontWeight: '900',
    letterSpacing: -0.4,
    lineHeight: 23,
    flexShrink: 1,
  },
  mainAuthor: {
    fontSize: 13,
    fontWeight: '700',
  },
  heroGenresLine: {
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 16,
    marginTop: 2,
  },
  heroActionBand: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
    height: 48,
  },
  heroPrimaryCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  heroPrimaryCellText: {
    fontSize: 13.5,
    fontWeight: '900',
  },
  heroIconCell: {
    width: 48,
    borderLeftWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  incognitoBand: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    height: 38,
    borderTopWidth: 1.5,
  },
  incognitoBandText: {
    fontSize: 12,
    fontWeight: '800',
  },

  // ─── Collection Drawer ───
  brutalCard: {
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
  },
  drawerHeaderTitle: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  collGridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    padding: 12,
    justifyContent: 'space-between',
  },
  collTile: {
    width: '48%',
    height: 88,
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 10,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  collTileDashed: {
    borderStyle: 'dashed',
  },
  collTileName: { fontSize: 12.5, fontWeight: '800', textAlign: 'center' },
  collTileCount: { fontSize: 10, fontWeight: '700' },

  // ─── Sections ───
  section: { paddingHorizontal: Spacing.md, marginBottom: 18 },
  sectionEyebrow: { fontSize: 10, fontWeight: '900', letterSpacing: 1.1, marginBottom: 8 },
  descriptionCard: {
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 14,
  },
  descriptionText: { fontSize: 13.5, lineHeight: 21 },

  // ─── Vote & Recommend Bar ───
  voteGroupBar: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    height: 46,
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  voteBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  voteText: { fontSize: 13, fontWeight: '800' },
  recoInputContainer: { marginTop: 10, padding: 12, borderRadius: 12, borderWidth: 1.5 },
  recoTextInput: { fontSize: 13.5, minHeight: 60, textAlignVertical: 'top', marginBottom: 10 },
  recoActionRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },
  recoCancelBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, borderWidth: 1.5 },
  recoConfirmBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },

  // ─── Friends Progress ───
  friendsProgressScroll: { gap: 10 },
  friendProgressCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    width: 156,
    gap: 10,
  },
  friendAvatar: { width: 34, height: 34, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  avatarLetter: { fontWeight: '900' },
  friendMeta: { flex: 1 },
  friendName: { fontSize: 12.5, fontWeight: '800' },
  friendProgressText: { fontSize: 11, fontWeight: '800', marginTop: 1 },

  // ─── Progress Card ───
  managementCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 44,
    borderBottomWidth: 1.5,
  },
  statusDropdownCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 8,
  },
  statusIndicator: { width: 8, height: 8, borderRadius: 2 },
  currentStatusText: { fontSize: 12, fontWeight: '900', textTransform: 'uppercase', flex: 1 },
  miniEditCell: {
    width: 48,
    borderLeftWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusPickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: 12,
    borderBottomWidth: 1.5,
  },
  statusPickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    gap: 6,
  },
  statusItemSmallDot: { width: 6, height: 6, borderRadius: 2 },
  statusPickerText: { fontSize: 11, fontWeight: '800' },
  counterBody: { padding: 16, gap: 14 },
  seasonRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 },
  seasonBtn: { width: 32, height: 32, borderRadius: 8, borderWidth: 1.5, justifyContent: 'center', alignItems: 'center' },
  seasonLabel: { fontSize: 12, fontWeight: '900', letterSpacing: 1.2 },
  counterSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  stepperBtn: {
    width: 52,
    height: 52,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepperBtnPrimary: {
    width: 56,
    height: 56,
    borderRadius: 12,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
  },
  centeredChapterInput: { fontSize: 44, fontWeight: '900', textAlign: 'center' },
  inlineEditWrapper: { flexDirection: 'row', alignItems: 'center' },
  editPrefix: { fontSize: 22, fontWeight: '900' },
  chapterCenter: { alignItems: 'center', minWidth: 80 },
  bigChapterNumber: { fontSize: 52, fontWeight: '900', letterSpacing: -2 },
  counterUnit: { fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  progressBarBg: { height: 7, borderRadius: 4, borderWidth: 1, overflow: 'hidden' },
  progressBarFill: { height: '100%' },
  privacyFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: 1.5,
  },
  privacySwitch: {
    width: 46,
    height: 26,
    borderRadius: 8,
    padding: 3,
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  privacyThumb: {
    width: 18,
    height: 18,
    borderRadius: 5,
    backgroundColor: '#FFF',
  },

  // ─── Reviews ───
  reviewSummaryCard: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1.5,
    marginBottom: 14,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  reviewSummaryLeft: {
    width: 108,
    borderRightWidth: 1.5,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  reviewAvgBig: { fontSize: 30, fontWeight: '900', letterSpacing: -1 },
  summaryStarsMini: { flexDirection: 'row', gap: 2 },
  summaryCountText: { fontSize: 10.5, fontWeight: '700', marginTop: 2 },
  reviewSummaryBars: { flex: 1, padding: 10, justifyContent: 'center', gap: 4 },
  ratingBarRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4, paddingVertical: 1.5 },
  ratingBarLabel: { fontSize: 10.5, fontWeight: '800', width: 22 },
  ratingBarTrack: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  ratingBarFill: { height: '100%', borderRadius: 3 },
  ratingBarCount: { fontSize: 10, fontWeight: '800', width: 18, textAlign: 'right' },

  reviewFormCard: {
    borderRadius: 14,
    borderWidth: 1.5,
    marginBottom: 14,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  reviewFormHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1.5,
  },
  reviewFormTitle: { fontSize: 14, fontWeight: '900' },
  reviewStarsBand: {
    alignItems: 'center',
    paddingVertical: 12,
    gap: 6,
    borderBottomWidth: 1.5,
  },
  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 10 },
  ratingDescText: { fontSize: 11.5, fontWeight: '900', letterSpacing: 0.4 },
  reviewInputWrap: { padding: 12, gap: 4 },
  reviewInput: { padding: 11, borderRadius: 10, borderWidth: 1, minHeight: 88, textAlignVertical: 'top', fontSize: 13.5 },
  charCountText: { fontSize: 10, fontWeight: '700', alignSelf: 'flex-end' },
  reviewFormFooter: { flexDirection: 'row', borderTopWidth: 1.5 },
  reviewFormBtn: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' },
  reviewFormBtnText: { fontSize: 13.5, fontWeight: '900' },

  reviewControlsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  reviewSortBar: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: 1.5,
    overflow: 'hidden',
    height: 36,
  },
  reviewSortCell: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  reviewSortText: { fontSize: 11.5, fontWeight: '800' },
  clearStarBtn: {
    height: 36,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },

  rateStorySection: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: 14,
    borderWidth: 1.5,
    marginBottom: 14,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  rateStoryLeft: { flex: 1, padding: 13, justifyContent: 'center' },
  rateStoryTitle: { fontSize: 14.5, fontWeight: '900' },
  rateStorySubtitle: { fontSize: 11.5, marginTop: 2 },
  rateStoryCell: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderLeftWidth: 1.5,
    gap: 6,
  },
  rateStoryBtnText: { fontSize: 13, fontWeight: '900' },
  reviewCard: {
    borderRadius: 14,
    borderWidth: 1.5,
    marginBottom: 12,
    overflow: 'hidden',
    shadowOffset: { width: 2, height: 3 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 3,
  },
  reviewTopBody: { padding: 14, gap: 10 },
  reviewHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  reviewAvatar: { width: 34, height: 34, borderRadius: 10, borderWidth: 1.5, justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  reviewAvatarImg: { width: 34, height: 34, borderRadius: 10, borderWidth: 1 },
  inlineStarRating: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reviewFooterBar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderTopWidth: 1.5,
    minHeight: 42,
  },
  reviewFooterActionCell: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 12,
    borderRightWidth: 1.5,
  },
  reviewFooterReplyCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  reviewOwnerCells: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  reviewOwnerCell: {
    width: 44,
    borderLeftWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  threadBox: {
    borderTopWidth: 1.5,
  },
  replySpineContainer: {
    marginLeft: 14,
    marginRight: 12,
    marginVertical: 10,
    paddingLeft: 10,
    borderLeftWidth: 2,
    gap: 10,
  },
  replyCard: {
    borderRadius: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
  },
  replyComposerBand: {
    overflow: 'hidden',
  },
  replyComposerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  replyComposerInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 4,
  },
  replyComposerFooter: {
    flexDirection: 'row',
    borderTopWidth: 1.5,
    height: 38,
  },
  replyComposerBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  replyBandBody: {
    paddingHorizontal: 12,
    paddingTop: 10,
    paddingBottom: 8,
    gap: 6,
  },
  replyActionBar: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderTopWidth: 1.5,
    minHeight: 36,
  },
  replyActionCell: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 12,
    borderRightWidth: 1.5,
  },
  replyDeleteCell: {
    width: 40,
    borderLeftWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  showMoreRepliesBand: {
    height: 38,
    borderTopWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  threadToggleFooterBand: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  showMoreReviewsBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  replyAvatar: {
    width: 26,
    height: 26,
    borderRadius: 7,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  replyAvatarImg: {
    width: 26,
    height: 26,
    borderRadius: 7,
    borderWidth: 1,
  },
  emptyBox: { padding: 24, borderRadius: 14, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  noReviews: { fontSize: 13, fontWeight: '700' },
  notesSection: {
    borderTopWidth: 1.5,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 8,
  },
  notesHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  notesLabel: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  notesEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
  },
  notesEditBtnText: {
    fontSize: 11,
    fontWeight: '800',
  },
  notesInput: {
    minHeight: 72,
    borderRadius: 8,
    borderWidth: 1.5,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
    fontWeight: '600',
    textAlignVertical: 'top',
  },
  notesActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  notesActionBtn: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  notesActionText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  notesBodyText: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
  },
  notesEmptyText: {
    fontSize: 12,
    fontStyle: 'italic',
  },
  reviewTitleInput: {
    height: 40,
    borderRadius: 8,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    fontSize: 13.5,
    fontWeight: '700',
    marginBottom: 8,
  },
  reviewMetaFormRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  spoilerToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    height: 34,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  spoilerCheckBox: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spoilerToggleText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  reviewHeadline: {
    fontSize: 14.5,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  reviewSpoilerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    marginRight: 4,
  },
  reviewSpoilerBadgeText: {
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  spoilerCoverBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  spoilerCoverText: {
    fontSize: 12,
    fontWeight: '800',
  },

  // ─── Modals ───
  modalOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(10, 8, 14, 0.72)' },
  optionsMenu: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1.5,
    borderBottomWidth: 0,
    paddingBottom: 32,
    overflow: 'hidden',
  },
  optionsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1.5,
  },
  optionsTitle: { fontSize: 17, fontWeight: '900' },
  optionsBody: { paddingHorizontal: 20, paddingTop: 8 },
  optionItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 14 },
  optionText: { fontSize: 15, fontWeight: '800' },
  fullCollGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, padding: 16, justifyContent: 'space-between' },
});
