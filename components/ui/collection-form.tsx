import React from 'react';
import {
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

export const COLLECTION_PRESET_COLORS = [
  '#9f34d8',
  '#4f8ab7',
  '#5fbaaf',
  '#e09f3e',
  '#ff631f',
  '#d12300',
  '#EC4899',
  '#7C3AED',
];

type CollectionFormProps = {
  mode: 'create' | 'edit';
  name: string;
  onChangeName: (v: string) => void;
  description: string;
  onChangeDescription: (v: string) => void;
  isPublic: boolean;
  onChangePublic: (v: boolean) => void;
  selectedColor: string;
  onChangeColor: (c: string) => void;
  storyCount?: number;
  isSubmitting: boolean;
  onSubmit: () => void;
  onClose: () => void;
};

export function CollectionForm({
  mode,
  name,
  onChangeName,
  description,
  onChangeDescription,
  isPublic,
  onChangePublic,
  selectedColor,
  onChangeColor,
  storyCount = 0,
  isSubmitting,
  onSubmit,
  onClose,
}: CollectionFormProps) {
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;

  const titleText = mode === 'create' ? 'NEW COLLECTION' : 'EDIT COLLECTION';
  const submitLabel =
    mode === 'create'
      ? isSubmitting
        ? 'CREATING...'
        : 'CREATE'
      : isSubmitting
      ? 'SAVING...'
      : 'SAVE';

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={[styles.container, { backgroundColor: surface.canvas }]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        <View style={styles.innerColumn}>
          {/* ─── HEADER BENTO BAR ─── */}
          <View
            style={[
              styles.brutalCard,
              { backgroundColor: surface.deckSurface, borderColor: surface.border, shadowColor: surface.cardSlab },
            ]}>
            <View style={styles.headerRow}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={onClose}
                style={[styles.closeCell, { backgroundColor: surface.blockElevated, borderRightColor: surface.border }]}>
                <IconSymbol name="xmark" size={17} color={surface.ink} />
              </TouchableOpacity>

              <View style={styles.headerTitleCell}>
                <View style={[styles.headerDot, { backgroundColor: selectedColor }]} />
                <Text style={[styles.headerTitle, { color: surface.ink }]} numberOfLines={1}>
                  {titleText}
                </Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={onSubmit}
                disabled={isSubmitting}
                style={[
                  styles.submitCell,
                  { backgroundColor: selectedColor, borderLeftColor: surface.border, opacity: isSubmitting ? 0.6 : 1 },
                ]}>
                <IconSymbol name="checkmark" size={14} color="#fff5ff" />
                <Text style={styles.submitText}>{submitLabel}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* ─── LIVE PREVIEW BENTO CARD ─── */}
          <View
            style={[
              styles.brutalCard,
              { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
            ]}>
            <View style={[styles.previewAccentBar, { backgroundColor: selectedColor, borderBottomColor: surface.border }]} />
            <View style={styles.previewBodyRow}>
              <View style={[styles.previewIconBox, { backgroundColor: surface.blockRecessed, borderColor: surface.border }]}>
                <IconSymbol name="folder.fill" size={24} color={selectedColor} />
              </View>
              <View style={styles.previewTextCol}>
                <Text style={[styles.previewName, { color: surface.ink }]} numberOfLines={1}>
                  {name.trim() || 'Collection Name'}
                </Text>
                <Text style={[styles.previewDesc, { color: surface.inkMuted }]} numberOfLines={1}>
                  {description.trim() || 'Curated collection preview'}
                </Text>
              </View>
            </View>
            <View style={[styles.previewFooter, { borderTopColor: surface.border }]}>
              <View style={[styles.previewStatCell, { borderRightColor: surface.border }]}>
                <Text style={[styles.previewStatText, { color: surface.inkMuted }]}>
                  {storyCount} {storyCount === 1 ? 'STORY' : 'STORIES'}
                </Text>
              </View>
              <View style={[styles.previewStatCell, { backgroundColor: surface.blockElevated }]}>
                <IconSymbol name={isPublic ? 'globe' : 'lock.fill'} size={12} color={selectedColor} />
                <Text style={[styles.previewStatText, { color: surface.ink }]}>
                  {isPublic ? 'PUBLIC' : 'PRIVATE'}
                </Text>
              </View>
            </View>
          </View>

          {/* ─── FORM BENTO BOX ─── */}
          <View
            style={[
              styles.brutalCard,
              { backgroundColor: surface.block, borderColor: surface.border, shadowColor: surface.cardSlab },
            ]}>
            {/* Name Field */}
            <View style={[styles.fieldCell, { borderBottomColor: surface.border }]}>
              <Text style={[styles.fieldLabel, { color: surface.inkMuted }]}>COLLECTION NAME *</Text>
              <TextInput
                style={[
                  styles.input,
                  { backgroundColor: surface.blockRecessed, borderColor: surface.border, color: surface.ink },
                ]}
                placeholder="My Awesome Collection"
                placeholderTextColor={surface.inkDim}
                value={name}
                onChangeText={onChangeName}
              />
            </View>

            {/* Description Field */}
            <View style={[styles.fieldCell, { borderBottomColor: surface.border }]}>
              <Text style={[styles.fieldLabel, { color: surface.inkMuted }]}>DESCRIPTION</Text>
              <TextInput
                style={[
                  styles.input,
                  styles.textArea,
                  { backgroundColor: surface.blockRecessed, borderColor: surface.border, color: surface.ink },
                ]}
                placeholder="What's this collection about?"
                placeholderTextColor={surface.inkDim}
                value={description}
                onChangeText={onChangeDescription}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
              />
            </View>

            {/* Color Swatches */}
            <View style={[styles.fieldCell, { borderBottomColor: surface.border }]}>
              <Text style={[styles.fieldLabel, { color: surface.inkMuted }]}>ACCENT COLOR</Text>
              <View style={styles.colorRow}>
                {COLLECTION_PRESET_COLORS.map((color) => {
                  const isSelected = selectedColor === color;
                  return (
                    <TouchableOpacity
                      key={color}
                      activeOpacity={0.85}
                      onPress={() => onChangeColor(color)}
                      style={[
                        styles.colorSwatch,
                        { backgroundColor: color, borderColor: isSelected ? '#fff5ff' : surface.border },
                        isSelected && styles.colorSwatchSelected,
                      ]}>
                      {isSelected && <IconSymbol name="checkmark" size={14} color="#fff5ff" />}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Visibility Segmented Flush Control */}
            <View style={styles.fieldCell}>
              <Text style={[styles.fieldLabel, { color: surface.inkMuted }]}>VISIBILITY</Text>
              <Text style={[styles.visibilityHint, { color: surface.inkDim }]}>
                {isPublic ? 'Friends and visitors can view this collection.' : 'Only visible to you in your library.'}
              </Text>
              <View style={[styles.visRow, { borderColor: surface.border }]}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => onChangePublic(false)}
                  style={[
                    styles.visCell,
                    {
                      backgroundColor: !isPublic ? MatureTones.umber.base : surface.blockRecessed,
                      borderRightColor: surface.border,
                    },
                  ]}>
                  <IconSymbol
                    name="lock.fill"
                    size={13}
                    color={!isPublic ? MatureTones.umber.highlight : surface.inkMuted}
                  />
                  <Text style={[styles.visText, { color: !isPublic ? MatureTones.umber.text : surface.inkMuted }]}>
                    PRIVATE
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => onChangePublic(true)}
                  style={[
                    styles.visCell,
                    {
                      backgroundColor: isPublic ? MatureTones.mineral.base : surface.blockRecessed,
                    },
                  ]}>
                  <IconSymbol
                    name="globe"
                    size={13}
                    color={isPublic ? MatureTones.mineral.highlight : surface.inkMuted}
                  />
                  <Text style={[styles.visText, { color: isPublic ? MatureTones.mineral.text : surface.inkMuted }]}>
                    PUBLIC
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: {
    paddingHorizontal: Spacing.md,
    paddingTop: 12,
    paddingBottom: 50,
  },
  innerColumn: {
    maxWidth: 640,
    width: '100%',
    alignSelf: 'center',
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

  // Header
  headerRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    height: 48,
  },
  closeCell: {
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRightWidth: 1.5,
  },
  headerTitleCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  headerDot: { width: 8, height: 8, borderRadius: 4 },
  headerTitle: { fontSize: 13, fontWeight: '900', letterSpacing: 0.7 },
  submitCell: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
    borderLeftWidth: 1.5,
  },
  submitText: { color: '#fff5ff', fontSize: 12, fontWeight: '900', letterSpacing: 0.5 },

  // Live Preview
  previewAccentBar: {
    height: 5,
    borderBottomWidth: 1.5,
  },
  previewBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    gap: 12,
  },
  previewIconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewTextCol: { flex: 1, gap: 3 },
  previewName: { fontSize: 16, fontWeight: '900' },
  previewDesc: { fontSize: 12, fontWeight: '600' },
  previewFooter: {
    flexDirection: 'row',
    height: 34,
    borderTopWidth: 1.5,
  },
  previewStatCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRightWidth: 1.5,
  },
  previewStatText: { fontSize: 10, fontWeight: '900', letterSpacing: 0.5 },

  // Form Cells
  fieldCell: {
    padding: 16,
    borderBottomWidth: 1.5,
    gap: 8,
  },
  fieldLabel: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  input: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1.5,
    fontSize: 14.5,
    fontWeight: '700',
  },
  textArea: { minHeight: 84 },
  colorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 2,
  },
  colorSwatch: {
    width: 34,
    height: 34,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorSwatchSelected: {
    borderWidth: 2.5,
  },
  visibilityHint: {
    fontSize: 12,
    fontWeight: '600',
  },
  visRow: {
    flexDirection: 'row',
    height: 42,
    borderRadius: 10,
    borderWidth: 1.5,
    overflow: 'hidden',
    marginTop: 2,
  },
  visCell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRightWidth: 1.5,
  },
  visText: { fontSize: 11.5, fontWeight: '900', letterSpacing: 0.5 },
});
