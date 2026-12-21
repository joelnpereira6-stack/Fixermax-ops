import { uploadPhoto } from '@/api/photos';
import type { DraftPhoto } from '@/ui/PhotoPicker';

/** Uploads photos not yet uploaded; marks each as uploaded as it goes, so a retry never sends one twice. */
export async function uploadPending(
  photos: DraftPhoto[], owner: { table: 'jobs' | 'attendance' | 'leads' | 'documents' | 'expenses' | 'customers'; id: string; step?: string },
  onProgress: (p: DraftPhoto[]) => void,
): Promise<DraftPhoto[]> {
  let list = [...photos];
  for (let i = 0; i < list.length; i++) {
    if (list[i].uploaded) continue;
    await uploadPhoto(list[i], owner);
    list = list.map((p, j) => (j === i ? { ...p, uploaded: true } : p));
    onProgress(list);
  }
  return list;
}
