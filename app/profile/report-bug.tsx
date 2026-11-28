import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, MatureTones, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { api } from '@/services/api';
import { useToast } from '@/store/ToastContext';

interface AttachedImage {
  uri: string;
  name?: string | null;
  mimeType?: string | null;
}

export default function ReportBugScreen() {
  const colorScheme = useColorScheme();
  const surface = Bento[colorScheme ?? 'dark'];
  const router = useRouter();
  const { showToast } = useToast();
  
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<'UI' | 'Crash' | 'Sync' | 'Other'>('UI');
  const [images, setImages] = useState<AttachedImage[]>([]);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const pickImage = async () => {
    if (images.length >= 2) {
      showToast({ message: 'Maximum 2 images allowed', type: 'error' });
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.75,
    });

    if (!result.canceled && result.assets?.[0]) {
      const asset = result.assets[0];
      setImages((prev) => [
        ...prev,
        {
          uri: asset.uri,
          name: asset.fileName,
          mimeType: asset.mimeType,
        },
      ]);
    }
  };

  const removeImage = (uri: string) => {
    setImages((prev) => prev.filter((item) => item.uri !== uri));
  };

  const handleSubmit = async () => {
    if (!title.trim() || !description.trim()) {
      showToast({ message: 'Please fill in all required fields', type: 'error' });
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      const formattedTitle = `[${category}] ${title.trim()}`;
      formData.append('title', formattedTitle);
      formData.append('description', description.trim());
      formData.append('deviceInfo', `${Platform.OS} ${Platform.Version}`);

      for (let i = 0; i < images.length; i++) {
        const img = images[i];
        if (Platform.OS === 'web' && (img.uri.startsWith('blob:') || img.uri.startsWith('data:'))) {
          const blob = await fetch(img.uri).then((r) => r.blob());
          const ext = (blob.type && blob.type.split('/')[1]) || 'jpeg';
          formData.append('images', blob, img.name || `bug-${i + 1}.${ext}`);
        } else {
          const rawName = img.name || img.uri.split('/').pop() || `bug-${i + 1}.jpg`;
          const match = /\.(\w+)$/.exec(rawName);
          let fileType = img.mimeType || (match ? `image/${match[1].toLowerCase()}` : 'image/jpeg');
          if (fileType === 'image/jpg') fileType = 'image/jpeg';
          if (!fileType.startsWith('image/')) fileType = 'image/jpeg';
          const filename = match ? rawName : `${rawName}.jpg`;
          formData.append('images', { uri: img.uri, name: filename, type: fileType } as any);
        }
      }

      await api.submitBugReport(formData);
      showToast({ message: 'Bug reported successfully. We will look into it!', type: 'success' });
      router.back();
    } catch (error: any) {
      showToast({ message: error.message || 'Failed to report bug', type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}>
        {/* ─── Flush Soft-Brutalist Top Header ─── */}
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
              <Text style={[styles.headerTitle, { color: surface.ink }]}>Report a Bug</Text>
            </View>

            <View
              style={[
                styles.topBarIconCellRight,
                { borderLeftColor: surface.borderStrong, backgroundColor: MatureTones.crimson.base },
              ]}>
              <IconSymbol name="exclamationmark.shield.fill" size={18} color={MatureTones.crimson.highlight} />
            </View>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View
            style={[
              styles.brutalFormCard,
              {
                backgroundColor: surface.block,
                borderColor: surface.borderStrong,
                shadowColor: surface.cardSlab,
              },
            ]}>
            {/* Band 0: Flush Category Strip */}
            <View style={[styles.categoryStrip, { borderBottomColor: surface.borderStrong }]}>
              {(['UI', 'Crash', 'Sync', 'Other'] as const).map((cat, idx) => {
                const active = category === cat;
                return (
                  <TouchableOpacity
                    key={cat}
                    activeOpacity={0.85}
                    onPress={() => setCategory(cat)}
                    style={[
                      styles.categoryCell,
                      idx < 3 && { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                      active
                        ? { backgroundColor: MatureTones.crimson.accent }
                        : { backgroundColor: surface.blockRecessed },
                    ]}>
                    <Text
                      style={[
                        styles.categoryText,
                        { color: active ? MatureTones.crimson.text : surface.inkMuted },
                      ]}>
                      {cat.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Band 1: Bug Title */}
            <View style={[styles.formBand, { borderBottomColor: surface.borderStrong }]}>
              <View style={styles.labelRow}>
                <Text style={[styles.label, { color: surface.inkMuted }]}>BUG TITLE *</Text>
                <Text style={[styles.counterText, { color: surface.inkDim }]}>{title.length}/80</Text>
              </View>
              <TextInput
                style={[styles.input, { color: surface.ink }]}
                placeholder="Briefly describe the bug"
                placeholderTextColor={surface.inkDim}
                value={title}
                onChangeText={setTitle}
                maxLength={80}
              />
            </View>

            {/* Band 2: Description */}
            <View style={[styles.formBand, { borderBottomColor: surface.borderStrong }]}>
              <View style={styles.labelRow}>
                <Text style={[styles.label, { color: surface.inkMuted }]}>DESCRIPTION *</Text>
                <Text style={[styles.counterText, { color: surface.inkDim }]}>{description.length}/1000</Text>
              </View>
              <TextInput
                style={[styles.input, styles.textArea, { color: surface.ink }]}
                placeholder="What happened and how can we reproduce it?"
                placeholderTextColor={surface.inkDim}
                value={description}
                onChangeText={setDescription}
                maxLength={1000}
                multiline
                numberOfLines={6}
                textAlignVertical="top"
              />
            </View>

            {/* Band 3: Attachments */}
            <View style={[styles.formBand, { borderBottomColor: surface.borderStrong }]}>
              <View style={styles.labelRow}>
                <Text style={[styles.label, { color: surface.inkMuted }]}>
                  SCREENSHOTS (OPTIONAL)
                </Text>
                <Text style={[styles.counterText, { color: surface.inkDim }]}>{images.length}/2</Text>
              </View>
              <View style={styles.imageRow}>
                {images.map((img) => (
                  <TouchableOpacity
                    key={img.uri}
                    activeOpacity={0.9}
                    onPress={() => setPreviewUri(img.uri)}
                    style={[styles.imageContainer, { borderColor: surface.borderStrong, backgroundColor: surface.blockRecessed }]}>
                    <Image source={{ uri: img.uri }} style={styles.attachedImage} contentFit="cover" />
                    <TouchableOpacity
                      style={[styles.removeImageBtn, { backgroundColor: MatureTones.crimson.accent, borderColor: surface.borderStrong }]}
                      onPress={() => removeImage(img.uri)}
                      hitSlop={6}>
                      <IconSymbol name="xmark" size={12} color={MatureTones.crimson.text} />
                    </TouchableOpacity>
                  </TouchableOpacity>
                ))}
                {images.length < 2 && (
                  <TouchableOpacity
                    activeOpacity={0.85}
                    style={[
                      styles.addImageBtn,
                      { backgroundColor: surface.blockRecessed, borderColor: surface.borderStrong },
                    ]}
                    onPress={pickImage}>
                    <IconSymbol name="plus" size={22} color={surface.inkMuted} />
                    <Text style={[styles.addImageText, { color: surface.inkMuted }]}>Add Screenshot</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Band 4: System Diagnostics Strip */}
            <View style={[styles.diagBand, { borderBottomColor: surface.borderStrong, backgroundColor: surface.blockRecessed }]}>
              <IconSymbol name="checkmark.circle.fill" size={14} color={MatureTones.mineral.highlight} />
              <Text style={[styles.diagText, { color: surface.inkMuted }]}>
                System info attached: {Platform.OS} {Platform.Version}
              </Text>
            </View>

            {/* Band 5: Flush Submit Footer */}
            {(() => {
              const canSubmit = title.trim().length > 0 && description.trim().length > 0 && !isSubmitting;
              return (
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[
                    styles.submitBand,
                    {
                      backgroundColor: canSubmit ? MatureTones.crimson.accent : surface.blockElevated,
                      opacity: isSubmitting ? 0.75 : 1,
                    },
                  ]}
                  onPress={handleSubmit}
                  disabled={!canSubmit}>
                  {isSubmitting ? (
                    <ActivityIndicator color={MatureTones.crimson.text} size="small" />
                  ) : (
                    <Text style={[styles.submitBtnText, { color: canSubmit ? MatureTones.crimson.text : surface.inkDim }]}>
                      Submit Bug Report
                    </Text>
                  )}
                </TouchableOpacity>
              );
            })()}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Fullscreen Image Preview Lightbox */}
      <Modal visible={!!previewUri} transparent animationType="fade" onRequestClose={() => setPreviewUri(null)}>
        <View style={styles.lightboxOverlay}>
          <TouchableOpacity
            style={[styles.lightboxCloseBtn, { backgroundColor: surface.block, borderColor: surface.borderStrong }]}
            onPress={() => setPreviewUri(null)}>
            <IconSymbol name="xmark" size={18} color={surface.ink} />
          </TouchableOpacity>
          {previewUri && (
            <Image source={{ uri: previewUri }} style={styles.lightboxImage} contentFit="contain" />
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topHeaderWrap: {
    maxWidth: 760,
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
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  topBarIconCellRight: {
    width: 44,
    borderLeftWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 15, fontWeight: '900', letterSpacing: -0.2 },
  scrollContent: {
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: Spacing.md,
    paddingBottom: 40,
  },
  brutalFormCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    overflow: 'hidden',
    shadowOffset: { width: 3, height: 4 },
    shadowOpacity: 1,
    shadowRadius: 0,
    elevation: 4,
  },
  categoryStrip: {
    flexDirection: 'row',
    height: 40,
    borderBottomWidth: 1.5,
  },
  categoryCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryText: { fontSize: 10.5, fontWeight: '900', letterSpacing: 0.7 },
  formBand: {
    padding: 14,
    borderBottomWidth: 1.5,
    gap: 8,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: { fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  counterText: { fontSize: 10, fontWeight: '800' },
  input: { fontSize: 14.5, paddingVertical: 4, fontWeight: '600' },
  textArea: { minHeight: 120 },
  imageRow: { flexDirection: 'row', gap: 10, paddingTop: 2 },
  imageContainer: {
    flex: 1,
    height: 108,
    borderRadius: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
    position: 'relative',
  },
  attachedImage: { width: '100%', height: '100%' },
  removeImageBtn: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addImageBtn: {
    flex: 1,
    height: 108,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  addImageText: { fontSize: 11, fontWeight: '800' },
  diagBand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1.5,
  },
  diagText: { fontSize: 11.5, fontWeight: '700' },
  submitBand: {
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  submitBtnText: { fontSize: 14.5, fontWeight: '900', letterSpacing: 0.2 },
  lightboxOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10, 8, 14, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  lightboxCloseBtn: {
    position: 'absolute',
    top: 48,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  lightboxImage: { width: '100%', height: '75%' },
});
