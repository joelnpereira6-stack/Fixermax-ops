import { useQuery } from '@tanstack/react-query';
import { getJob, jobEvents } from '@/api/jobs';
import { listPhotos, photoUrls } from '@/api/photos';

export function useJob(id: string) {
  const job = useQuery({ queryKey: ['job', id], queryFn: () => getJob(id) });
  const events = useQuery({ queryKey: ['job', id, 'events'], queryFn: () => jobEvents(id) });
  const photos = useQuery({
    queryKey: ['job', id, 'photos'],
    queryFn: async () => {
      const list = await listPhotos('jobs', id);
      const urls = await photoUrls(list.map((p) => p.path));
      return list.map((p) => ({ ...p, url: urls[p.path] }));
    },
  });
  return { job, events, photos };
}
