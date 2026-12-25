import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createFamilyDocument, createMemory, saveMedication } from '@/services/family-content';

const supabaseMock = jest.requireMock<{
  supabase: { from: jest.Mock<(table: string) => unknown> };
}>('@/lib/supabase').supabase;

describe('family content', () => {
  beforeEach(() => {
    supabaseMock.from.mockReset();
  });

  it('creates a document with normalized names and safe defaults', async () => {
    const document = { id: 'document-1', name: 'Útlevél' };
    const single = jest.fn(() => Promise.resolve({ data: document, error: null }));
    const select = jest.fn(() => ({ single }));
    const insert = jest.fn(() => ({ select }));
    supabaseMock.from.mockReturnValue({ insert });

    await expect(
      createFamilyDocument({
        familyId: 'family-1',
        profileId: 'profile-1',
        name: '  Útlevél  ',
        storagePath: 'family/passport.pdf',
      }),
    ).resolves.toBe(document);

    expect(supabaseMock.from).toHaveBeenCalledWith('family_documents');
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        family_id: 'family-1',
        uploaded_by_profile_id: 'profile-1',
        name: 'Útlevél',
        document_type: 'egyeb',
        tags: [],
        restricted: false,
      }),
    );
  });

  it('normalizes medication details and defaults it to active', async () => {
    const medication = { id: 'medication-1', name: 'Vitamin' };
    const single = jest.fn(() => Promise.resolve({ data: medication, error: null }));
    const select = jest.fn(() => ({ single }));
    const insert = jest.fn(() => ({ select }));
    supabaseMock.from.mockReturnValue({ insert });

    await expect(
      saveMedication({
        familyId: 'family-1',
        profileId: 'profile-1',
        name: '  Vitamin  ',
        dosageText: '  1 tabletta  ',
        instructions: '  ',
        frequency: '  ',
      }),
    ).resolves.toBe(medication);

    expect(supabaseMock.from).toHaveBeenCalledWith('medications');
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Vitamin',
        dosage_text: '1 tabletta',
        instructions: null,
        frequency: null,
        is_active: true,
      }),
    );
  });

  it('removes the memory record if saving its media fails', async () => {
    const single = jest.fn(() => Promise.resolve({ data: { id: 'memory-1' }, error: null }));
    const select = jest.fn(() => ({ single }));
    const insertMemory = jest.fn(() => ({ select }));
    const deleteById = jest.fn(() => Promise.resolve({ error: null }));
    const deleteMemory = jest.fn(() => ({ eq: deleteById }));
    const insertMedia = jest.fn(() =>
      Promise.resolve({ error: { message: 'Media metadata failed' } }),
    );
    supabaseMock.from.mockImplementation((table) => {
      if (table === 'memories') return { insert: insertMemory, delete: deleteMemory };
      if (table === 'memory_media') return { insert: insertMedia };
      throw new Error(`Unexpected table: ${table}`);
    });

    await expect(
      createMemory({
        familyId: 'family-1',
        profileId: 'profile-1',
        title: '  Közös kirándulás  ',
        memoryDate: '2026-12-24',
        media: [{ storagePath: 'memories/photo.jpg' }],
      }),
    ).rejects.toThrow('Media metadata failed');

    expect(insertMemory).toHaveBeenCalledWith({
      family_id: 'family-1',
      created_by_profile_id: 'profile-1',
      title: 'Közös kirándulás',
      description: null,
      memory_date: '2026-12-24',
      location_name: null,
    });
    expect(insertMedia).toHaveBeenCalledWith([
      expect.objectContaining({
        memory_id: 'memory-1',
        storage_bucket: 'memories',
        storage_path: 'memories/photo.jpg',
        sort_order: 0,
      }),
    ]);
    expect(deleteById).toHaveBeenCalledWith('id', 'memory-1');
  });
});
