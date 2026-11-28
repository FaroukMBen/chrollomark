import { useRouter } from 'expo-router';
import { useState } from 'react';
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
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { IconSymbol } from '@/components/ui/icon-symbol';
import { Bento, MatureTones, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { api } from '@/services/api';
import { useToast } from '@/store/ToastContext';

const CATEGORIES = [
  { value: 'General', label: 'General' },
  { value: 'UI/Design', label: 'UI' },
  { value: 'Features', label: 'Features' },
  { value: 'Content', label: 'Content' },
  { value: 'Other', label: 'Other' },
] as const;

export default function FeedbackScreen() {
  const colorScheme = useColorScheme();
  const surface = Bento[colorScheme ?? 'dark'];
  const router = useRouter();
  const { showToast } = useToast();
  
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('General');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!content.trim()) {
      showToast({ message: 'Please enter your feedback', type: 'error' });
      return;
    }

    setIsSubmitting(true);
    try {
      await api.submitFeedback({ content: content.trim(), category });
      showToast({ message: 'Thank you for your feedback!', type: 'success' });
      router.back();
    } catch (error: any) {
      showToast({ message: error.message || 'Failed to submit feedback', type: 'error' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const canSubmit = content.trim().length > 0 && !isSubmitting;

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
              <Text style={[styles.headerTitle, { color: surface.ink }]}>Give Feedback</Text>
            </View>

            <View
              style={[
                styles.topBarIconCellRight,
                { borderLeftColor: surface.borderStrong, backgroundColor: MatureTones.mineral.base },
              ]}>
              <IconSymbol name="bubble.left.fill" size={17} color={MatureTones.mineral.highlight} />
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
            {/* Band 0: Intro */}
            <View style={[styles.introBand, { borderBottomColor: surface.borderStrong, backgroundColor: surface.blockRecessed }]}>
              <Text style={[styles.infoText, { color: surface.inkMuted }]}>
                Your feedback helps us make Chrollomark better for everyone. Tell us what you like or what we can improve!
              </Text>
            </View>

            {/* Band 1: Flush Category Strip */}
            <View style={[styles.categoryStrip, { borderBottomColor: surface.borderStrong }]}>
              {CATEGORIES.map((cat, idx) => {
                const active = category === cat.value;
                return (
                  <TouchableOpacity
                    key={cat.value}
                    activeOpacity={0.85}
                    style={[
                      styles.categoryCell,
                      idx < CATEGORIES.length - 1 && { borderRightWidth: 1.5, borderRightColor: surface.borderStrong },
                      active
                        ? { backgroundColor: MatureTones.mineral.accent }
                        : { backgroundColor: surface.blockRecessed },
                    ]}
                    onPress={() => setCategory(cat.value)}>
                    <Text style={[styles.categoryText, { color: active ? MatureTones.mineral.text : surface.inkMuted }]}>
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Band 2: Message */}
            <View style={[styles.formBand, { borderBottomColor: surface.borderStrong }]}>
              <View style={styles.labelRow}>
                <Text style={[styles.label, { color: surface.inkMuted }]}>YOUR MESSAGE *</Text>
                <Text style={[styles.counterText, { color: surface.inkDim }]}>{content.length}/1000</Text>
              </View>
              <TextInput
                style={[styles.input, { color: surface.ink }]}
                placeholder="What's on your mind?"
                placeholderTextColor={surface.inkDim}
                value={content}
                onChangeText={setContent}
                maxLength={1000}
                multiline
                numberOfLines={6}
                textAlignVertical="top"
              />
            </View>

            {/* Band 3: Flush Submit Footer */}
            <TouchableOpacity
              activeOpacity={0.85}
              style={[
                styles.submitBand,
                {
                  backgroundColor: canSubmit ? MatureTones.mineral.accent : surface.blockElevated,
                  opacity: isSubmitting ? 0.75 : 1,
                },
              ]}
              onPress={handleSubmit}
              disabled={!canSubmit}>
              {isSubmitting ? (
                <ActivityIndicator color={MatureTones.mineral.text} size="small" />
              ) : (
                <Text style={[styles.submitBtnText, { color: canSubmit ? MatureTones.mineral.text : surface.inkDim }]}>
                  Submit Feedback
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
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
  introBand: {
    padding: 14,
    borderBottomWidth: 1.5,
  },
  infoText: { fontSize: 13, lineHeight: 19, fontWeight: '600' },
  formBand: {
    padding: 14,
    borderBottomWidth: 1.5,
    gap: 10,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: { fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  counterText: { fontSize: 10, fontWeight: '800' },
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
  categoryText: { fontSize: 11, fontWeight: '900' },
  input: { fontSize: 14.5, minHeight: 140, paddingVertical: 4, fontWeight: '600' },
  submitBand: {
    height: 50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  submitBtnText: { fontSize: 14.5, fontWeight: '900', letterSpacing: 0.2 },
});
