import { useRouter } from 'expo-router';
import React, { useState } from 'react';

import { COLLECTION_PRESET_COLORS, CollectionForm } from '@/components/ui/collection-form';
import { api } from '@/services/api';
import { useToast } from '@/store/ToastContext';

export default function CreateCollectionScreen() {
  const router = useRouter();
  const { showToast } = useToast();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [selectedColor, setSelectedColor] = useState(COLLECTION_PRESET_COLORS[0]);
  const [isLoading, setIsLoading] = useState(false);

  const handleCreate = async () => {
    if (!name.trim()) {
      showToast({ message: 'Collection name is required', type: 'error' });
      return;
    }
    setIsLoading(true);
    try {
      await api.createCollection({
        name: name.trim(),
        description: description.trim(),
        isPublic,
        color: selectedColor,
      });
      showToast({ message: 'Collection created!', type: 'success' });
      router.back();
    } catch (error: any) {
      showToast({ message: error.message || 'Failed to create collection', type: 'error' });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <CollectionForm
      mode="create"
      name={name}
      onChangeName={setName}
      description={description}
      onChangeDescription={setDescription}
      isPublic={isPublic}
      onChangePublic={setIsPublic}
      selectedColor={selectedColor}
      onChangeColor={setSelectedColor}
      isSubmitting={isLoading}
      onSubmit={handleCreate}
      onClose={() => router.back()}
    />
  );
}
