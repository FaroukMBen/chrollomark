import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, MatureTones, ReadingStatuses, getMatureTone } from '@/constants/theme';
import { api } from '@/services/api';

export interface AddToLibraryPayload {
  status: string;
  currentChapter: number;
  currentSeason: number;
  rewatchCount: number;
  currentMinute: number;
  rating: number;
  notes: string;
  isFavorite: boolean;
  isPrivate: boolean;
  review?: {
    title?: string;
    text: string;
    spoiler: boolean;
  };
}

interface AddToLibraryModalProps {
  visible: boolean;
  item: any | null;
  sourceLabel?: string;
  onClose: () => void;
  onConfirm: (payload: AddToLibraryPayload) => Promise<void>;
}

export function AddToLibraryModal({
  visible,
  item,
  sourceLabel,
  onClose,
  onConfirm,
}: AddToLibraryModalProps) {
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;

  const mediaType = item?.type || 'Manga';
  const isMovie = mediaType === 'Movie';
  const isBook = mediaType === 'Book';
  const isEpisodic = mediaType === 'Anime' || mediaType === 'Series';
  const totalChapters = Number(item?.lastChapter || item?.totalChapters || 0);
  const isMature =
    item?.contentRating === 'erotica' ||
    item?.contentRating === 'pornographic' ||
    item?.contentRating === 'suggestive' ||
    Boolean(item?.genres?.includes('Hentai'));

  const [status, setStatus] = useState<string>('Plan to Read');
  const [chapterInput, setChapterInput] = useState('0');
  const [seasonInput, setSeasonInput] = useState('1');
  const [rewatchInput, setRewatchInput] = useState('0');
  const [minuteInput, setMinuteInput] = useState('0');
  const [rating, setRating] = useState(0);
  const [notes, setNotes] = useState('');
  const [isFavorite, setIsFavorite] = useState(false);
  const [isPrivate, setIsPrivate] = useState(false);

  const [showReview, setShowReview] = useState(false);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewText, setReviewText] = useState('');
  const [reviewSpoiler, setReviewSpoiler] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible || !item) return;
    setStatus('Plan to Read');
    setChapterInput('0');
    setSeasonInput('1');
    setRewatchInput('0');
    setMinuteInput('0');
    setRating(0);
    setNotes('');
    setIsFavorite(false);
    setIsPrivate(isMature);
    setShowReview(false);
    setReviewTitle('');
    setReviewText('');
    setReviewSpoiler(false);
    setSaving(false);
  }, [visible, item, isMature]);

  if (!item) return null;

  const rawCover = item.coverUrlHQ || item.coverUrl || item.coverImage;
  const coverUri = rawCover ? api.resolveImageUrl(rawCover) : '';
  const activeTone = getMatureTone(status);

  const getStatusLabel = (s: string) => {
    if (isMovie) {
      if (s === 'Reading') return 'Watching';
      if (s === 'Completed') return 'Watched';
      if (s === 'Plan to Read') return 'Plan to Watch';
    } else if (isEpisodic) {
      if (s === 'Reading') return 'Watching';
      if (s === 'Plan to Read') return 'Plan to Watch';
    }
    return s;
  };

  const handleSelectStatus = (nextStatus: string) => {
    setStatus(nextStatus);
    if (nextStatus === 'Completed') {
      if (isMovie) {
        if ((parseInt(rewatchInput, 10) || 0) === 0) setRewatchInput('1');
        setMinuteInput('0');
      } else if (totalChapters > 0) {
        setChapterInput(String(totalChapters));
      }
    }
  };

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const trimmedReview = reviewText.trim();
      const finalRating = trimmedReview && rating === 0 ? 5 : rating;
      await onConfirm({
        status,
        currentChapter: Math.max(0, parseInt(chapterInput, 10) || 0),
        currentSeason: Math.max(1, parseInt(seasonInput, 10) || 1),
        rewatchCount: Math.max(0, parseInt(rewatchInput, 10) || 0),
        currentMinute: Math.max(0, parseInt(minuteInput, 10) || 0),
        rating: finalRating,
        notes: notes.trim(),
        isFavorite,
        isPrivate,
        review: trimmedReview
          ? {
              title: reviewTitle.trim() || undefined,
              text: trimmedReview,
              spoiler: reviewSpoiler,
            }
          : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />

        <View
          style={[
            styles.dialog,
            {
              backgroundColor: surface.block,
              borderColor: surface.borderStrong,
              shadowColor: surface.cardSlab,
            },
          ]}>
          {/* Top Media Header */}
          <View
            style={[
              styles.headerBand,
              { backgroundColor: surface.deckSurface, borderBottomColor: surface.border },
            ]}>
            <View
              style={[
                styles.thumbBox,
                { backgroundColor: surface.blockRecessed, borderColor: surface.border },
              ]}>
              {coverUri ? (
                <Image source={{ uri: coverUri }} style={StyleSheet.absoluteFill} contentFit="cover" />
              ) : (
                <IconSymbol name="book.fill" size={20} color={surface.inkDim} />
              )}
            </View>

            <View style={styles.headerInfo}>
              <Text style={[styles.eyebrow, { color: activeTone.highlight }]}>
                ADD TO LIBRARY{sourceLabel ? ` // ${sourceLabel}` : ''}
              </Text>
              <Text style={[styles.title, { color: surface.ink }]} numberOfLines={2}>
                {item.title}
              </Text>
              <Text style={[styles.subtitle, { color: surface.inkMuted }]} numberOfLines={1}>
                {mediaType}
                {item.author ? ` · ${item.author}` : ''}
                {item.year ? ` · ${item.year}` : ''}
              </Text>
            </View>
          </View>

          <ScrollView
            style={styles.bodyScroll}
            contentContainerStyle={styles.bodyContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled">
            {/* 1. Status */}
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: surface.inkMuted }]}>STATUS</Text>
              <View style={styles.chipWrap}>
                {ReadingStatuses.map((s) => {
                  const active = status === s;
                  const sTone = getMatureTone(s);
                  return (
                    <TouchableOpacity
                      key={s}
                      activeOpacity={0.85}
                      onPress={() => handleSelectStatus(s)}
                      style={[
                        styles.statusChip,
                        active
                          ? { backgroundColor: sTone.highlight, borderColor: sTone.highlight }
                          : { backgroundColor: surface.blockRecessed, borderColor: surface.border },
                      ]}>
                      <Text
                        style={[
                          styles.statusChipText,
                          { color: active ? '#fff5ff' : surface.inkMuted },
                        ]}>
                        {getStatusLabel(s)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* 2. Progress */}
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: surface.inkMuted }]}>
                {isMovie ? 'WATCH DETAILS' : isEpisodic ? 'EPISODE PROGRESS' : isBook ? 'PAGE PROGRESS' : 'CHAPTER PROGRESS'}
              </Text>
              <View style={styles.progressRow}>
                {isMovie ? (
                  <>
                    <View style={styles.inputCol}>
                      <Text style={[styles.inputLabel, { color: surface.inkDim }]}>WATCH COUNT</Text>
                      <TextInput
                        value={rewatchInput}
                        onChangeText={setRewatchInput}
                        keyboardType="number-pad"
                        style={[
                          styles.numInput,
                          {
                            backgroundColor: surface.blockRecessed,
                            borderColor: surface.border,
                            color: surface.ink,
                          },
                        ]}
                      />
                    </View>
                    <View style={styles.inputCol}>
                      <Text style={[styles.inputLabel, { color: surface.inkDim }]}>PAUSED MIN</Text>
                      <TextInput
                        value={minuteInput}
                        onChangeText={setMinuteInput}
                        keyboardType="number-pad"
                        style={[
                          styles.numInput,
                          {
                            backgroundColor: surface.blockRecessed,
                            borderColor: surface.border,
                            color: surface.ink,
                          },
                        ]}
                      />
                    </View>
                  </>
                ) : (
                  <>
                    {isEpisodic && (
                      <View style={styles.inputCol}>
                        <Text style={[styles.inputLabel, { color: surface.inkDim }]}>SEASON</Text>
                        <TextInput
                          value={seasonInput}
                          onChangeText={setSeasonInput}
                          keyboardType="number-pad"
                          style={[
                            styles.numInput,
                            {
                              backgroundColor: surface.blockRecessed,
                              borderColor: surface.border,
                              color: surface.ink,
                            },
                          ]}
                        />
                      </View>
                    )}
                    <View style={styles.inputCol}>
                      <Text style={[styles.inputLabel, { color: surface.inkDim }]}>
                        {isEpisodic ? 'EPISODE' : isBook ? 'PAGE' : 'CHAPTER'}
                        {totalChapters > 0 ? ` (MAX ${totalChapters})` : ''}
                      </Text>
                      <TextInput
                        value={chapterInput}
                        onChangeText={setChapterInput}
                        keyboardType="number-pad"
                        style={[
                          styles.numInput,
                          {
                            backgroundColor: surface.blockRecessed,
                            borderColor: surface.border,
                            color: surface.ink,
                          },
                        ]}
                      />
                    </View>
                  </>
                )}
              </View>
            </View>

            {/* 3. Rating + Quick Toggles */}
            <View style={styles.section}>
              <View style={styles.ratingHeaderRow}>
                <Text style={[styles.sectionLabel, { color: surface.inkMuted }]}>RATING & FLAGS</Text>
                {isMature && (
                  <Text style={[styles.matureHint, { color: MatureTones.umber.highlight }]}>
                    18+ / Mature
                  </Text>
                )}
              </View>
              <View style={styles.flagsRow}>
                <View
                  style={[
                    styles.starsBox,
                    { backgroundColor: surface.blockRecessed, borderColor: surface.border },
                  ]}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <TouchableOpacity
                      key={star}
                      hitSlop={6}
                      onPress={() => setRating(rating === star ? 0 : star)}>
                      <IconSymbol
                        name={star <= rating ? 'star.fill' : 'star'}
                        size={18}
                        color={star <= rating ? MatureTones.umber.highlight : surface.inkDim}
                      />
                    </TouchableOpacity>
                  ))}
                </View>

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => setIsFavorite(!isFavorite)}
                  style={[
                    styles.flagToggleBtn,
                    {
                      backgroundColor: isFavorite ? MatureTones.crimson.base : surface.blockRecessed,
                      borderColor: isFavorite ? MatureTones.crimson.highlight : surface.border,
                    },
                  ]}>
                  <IconSymbol
                    name={isFavorite ? 'heart.fill' : 'heart'}
                    size={14}
                    color={isFavorite ? '#FF5C77' : surface.inkMuted}
                  />
                  <Text style={[styles.flagToggleText, { color: surface.ink }]}>Fav</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => setIsPrivate(!isPrivate)}
                  style={[
                    styles.flagToggleBtn,
                    {
                      backgroundColor: isPrivate ? MatureTones.umber.base : surface.blockRecessed,
                      borderColor: isPrivate ? MatureTones.umber.highlight : surface.border,
                    },
                  ]}>
                  <IconSymbol
                    name={isPrivate ? 'lock.fill' : 'lock.open'}
                    size={14}
                    color={isPrivate ? MatureTones.umber.highlight : surface.inkMuted}
                  />
                  <Text style={[styles.flagToggleText, { color: surface.ink }]}>Private</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* 4. Personal Notes */}
            <View style={styles.section}>
              <Text style={[styles.sectionLabel, { color: surface.inkMuted }]}>PERSONAL NOTES</Text>
              <TextInput
                value={notes}
                onChangeText={setNotes}
                placeholder="Thoughts, bookmark note, where you left off..."
                placeholderTextColor={surface.inkDim}
                multiline
                style={[
                  styles.textArea,
                  {
                    backgroundColor: surface.blockRecessed,
                    borderColor: surface.border,
                    color: surface.ink,
                  },
                ]}
              />
            </View>

            {/* 5. Optional Public Review */}
            <View style={styles.section}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => setShowReview(!showReview)}
                style={[
                  styles.reviewToggleBar,
                  {
                    backgroundColor: showReview ? MatureTones.plum.base : surface.blockElevated,
                    borderColor: surface.border,
                  },
                ]}>
                <IconSymbol
                  name="bubble.left.fill"
                  size={13}
                  color={showReview ? MatureTones.plum.highlight : surface.inkMuted}
                />
                <Text style={[styles.reviewToggleText, { color: surface.ink }]}>
                  {showReview ? 'Public Review' : 'Write a Public Review (Optional)'}
                </Text>
                <IconSymbol
                  name={showReview ? 'chevron.up' : 'chevron.down'}
                  size={13}
                  color={surface.inkMuted}
                />
              </TouchableOpacity>

              {showReview && (
                <View style={styles.reviewBox}>
                  <TextInput
                    value={reviewTitle}
                    onChangeText={setReviewTitle}
                    placeholder="Review headline (optional)"
                    placeholderTextColor={surface.inkDim}
                    style={[
                      styles.reviewTitleInput,
                      {
                        backgroundColor: surface.blockRecessed,
                        borderColor: surface.border,
                        color: surface.ink,
                      },
                    ]}
                  />
                  <TextInput
                    value={reviewText}
                    onChangeText={setReviewText}
                    placeholder="Share your review with the community..."
                    placeholderTextColor={surface.inkDim}
                    multiline
                    style={[
                      styles.textArea,
                      {
                        backgroundColor: surface.blockRecessed,
                        borderColor: surface.border,
                        color: surface.ink,
                      },
                    ]}
                  />
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => setReviewSpoiler(!reviewSpoiler)}
                    style={[
                      styles.spoilerRow,
                      {
                        backgroundColor: reviewSpoiler ? MatureTones.umber.base : surface.blockRecessed,
                        borderColor: reviewSpoiler ? MatureTones.umber.highlight : surface.border,
                      },
                    ]}>
                    <View
                      style={[
                        styles.spoilerCheckbox,
                        {
                          borderColor: reviewSpoiler ? MatureTones.umber.highlight : surface.borderStrong,
                          backgroundColor: reviewSpoiler ? MatureTones.umber.highlight : surface.block,
                        },
                      ]}>
                      {reviewSpoiler && (
                        <IconSymbol name="checkmark" size={11} color="#0B0B10" />
                      )}
                    </View>
                    <Text
                      style={[
                        styles.spoilerText,
                        { color: reviewSpoiler ? MatureTones.umber.text : surface.ink },
                      ]}>
                      Contains spoilers
                    </Text>
                    <View
                      style={[
                        styles.spoilerStatePill,
                        {
                          backgroundColor: reviewSpoiler ? MatureTones.umber.accent : surface.block,
                          borderColor: surface.border,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.spoilerStateText,
                          { color: reviewSpoiler ? MatureTones.umber.text : surface.inkDim },
                        ]}>
                        {reviewSpoiler ? 'ON' : 'OFF'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          </ScrollView>

          {/* Flush Footer */}
          <View style={[styles.footerRow, { borderTopColor: surface.border }]}>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={onClose}
              style={[
                styles.footerBtn,
                { borderRightWidth: 1.5, borderRightColor: surface.border },
              ]}>
              <Text style={[styles.footerCancelText, { color: surface.inkMuted }]}>CANCEL</Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.85}
              disabled={saving}
              onPress={handleSave}
              style={[
                styles.footerBtn,
                styles.footerSaveBtn,
                { backgroundColor: activeTone.highlight },
              ]}>
              {saving ? (
                <ActivityIndicator size="small" color="#fff5ff" />
              ) : (
                <>
                  <IconSymbol name="checkmark.circle.fill" size={15} color="#fff5ff" />
                  <Text style={styles.footerSaveText}>SAVE TO LIBRARY</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 9, 13, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  dialog: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '88%',
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 4, height: 5 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 10,
  },
  headerBand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderBottomWidth: 1.5,
  },
  thumbBox: {
    width: 48,
    height: 68,
    borderRadius: 8,
    borderWidth: 1.5,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerInfo: {
    flex: 1,
    gap: 3,
  },
  eyebrow: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 1,
  },
  title: {
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  bodyScroll: {
    flexGrow: 0,
  },
  bodyContent: {
    padding: 14,
    gap: 14,
  },
  section: {
    gap: 7,
  },
  sectionLabel: {
    fontSize: 9.5,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  statusChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  statusChipText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  progressRow: {
    flexDirection: 'row',
    gap: 10,
  },
  inputCol: {
    flex: 1,
    gap: 4,
  },
  inputLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  numInput: {
    height: 40,
    borderRadius: 8,
    borderWidth: 1.5,
    paddingHorizontal: 12,
    fontSize: 14,
    fontWeight: '900',
  },
  ratingHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  matureHint: {
    fontSize: 10,
    fontWeight: '800',
  },
  flagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  starsBox: {
    flex: 1,
    height: 38,
    borderRadius: 8,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-evenly',
    paddingHorizontal: 6,
  },
  flagToggleBtn: {
    height: 38,
    paddingHorizontal: 11,
    borderRadius: 8,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  flagToggleText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  textArea: {
    minHeight: 68,
    borderRadius: 8,
    borderWidth: 1.5,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
    fontWeight: '600',
    textAlignVertical: 'top',
  },
  reviewToggleBar: {
    height: 38,
    borderRadius: 8,
    borderWidth: 1.5,
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reviewToggleText: {
    flex: 1,
    fontSize: 11.5,
    fontWeight: '800',
  },
  reviewBox: {
    gap: 8,
    marginTop: 4,
  },
  reviewTitleInput: {
    height: 38,
    borderRadius: 8,
    borderWidth: 1.5,
    paddingHorizontal: 11,
    fontSize: 13,
    fontWeight: '700',
  },
  spoilerRow: {
    height: 38,
    borderRadius: 8,
    borderWidth: 1.5,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  spoilerCheckbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spoilerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
  },
  spoilerStatePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  spoilerStateText: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  footerRow: {
    flexDirection: 'row',
    height: 46,
    borderTopWidth: 1.5,
  },
  footerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  footerSaveBtn: {
    flex: 1.4,
  },
  footerCancelText: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  footerSaveText: {
    color: '#fff5ff',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
});
