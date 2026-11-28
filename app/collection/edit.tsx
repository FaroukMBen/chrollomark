import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COLLECTION_PRESET_COLORS, CollectionForm } from '@/components/ui/collection-form';
import { Bento, MatureTones } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { api } from '@/services/api';
import { useToast } from '@/store/ToastContext';

export default function EditCollectionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colorScheme = useColorScheme();
  const isDark = (colorScheme ?? 'dark') === 'dark';
  const surface = isDark ? Bento.dark : Bento.light;
  const router = useRouter();
  const { showToast } = useToast();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [selectedColor, setSelectedColor] = useState(COLLECTION_PRESET_COLORS[0]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [storyCount, setStoryCount] = useState(0);

  useEffect(() => {
    const loadData = async () => {
      try {
        const data = await api.getCollection(id);
        setName(data.name);
        setDescription(data.description || '');
        setIsPublic(data.isPublic);
        setSelectedColor(data.color || COLLECTION_PRESET_COLORS[0]);
        setStoryCount(data.stories?.length || 0);
      } catch (error: any) {
        showToast({ message: error.message || 'Failed to load collection', type: 'error' });
        router.back();
      } finally {
        setIsLoading(false);
      }
    };
    loadData();
  }, [id]);

  const handleUpdate = async () => {
    if (!name.trim()) {
      showToast({ message: 'Collection name is required', type: 'error' });
      return;
    }
    setIsSaving(true);
    try {
      await api.updateCollection(id, {
        name: name.trim(),
        description: description.trim(),
        isPublic,
        color: selectedColor,
      });
      showToast({ message: 'Collection updated!', type: 'success' });
      router.back();
    } catch (error: any) {
      showToast({ message: error.message || 'Failed to update collection', type: 'error' });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: surface.canvas }]}>
        <ActivityIndicator size="large" color={MatureTones.plum.highlight} style={{ marginTop: 100 }} />
      </SafeAreaView>
    );
  }

  return (
    <CollectionForm
      mode="edit"
      name={name}
      onChangeName={setName}
      description={description}
      onChangeDescription={setDescription}
      isPublic={isPublic}
      onChangePublic={setIsPublic}
      selectedColor={selectedColor}
      onChangeColor={setSelectedColor}
      storyCount={storyCount}
      isSubmitting={isSaving}
      onSubmit={handleUpdate}
      onClose={() => router.back()}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
});
