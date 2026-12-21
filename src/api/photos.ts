import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { supabase } from './supabase';
import { many, one, run } from './call';
import { AppError } from './errors';
import { compressPlan, JPEG_QUALITY, photoPath } from './photoPlan';
import type { Photo } from './types';
import { newId } from '@/lib/id';

export type PickedPhoto = { uri: string; width: number; height: number };
const BUCKET = 'photos';

export { newId } from '@/lib/id';

/** Shrinks to 1600px / JPEG 0.6 (≈200–300 KB), uploads, and links the photo to its record. */
export async function uploadPhoto(p: PickedPhoto, owner: { table: 'attendance' | 'jobs' | 'leads' | 'documents' | 'expenses' | 'customers'; id: string; step?: string }): Promise<Photo> {
  const ctx = ImageManipulator.manipulate(p.uri);
  const plan = compressPlan(p);
  if (plan) ctx.resize({ width: 'width' in plan ? plan.width : null, height: 'height' in plan ? plan.height : null });
  const rendered = await ctx.renderAsync();
  const out = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: JPEG_QUALITY });
  const path = photoPath(new Date(), newId());
  let body: ArrayBuffer;
  try {
    body = await (await fetch(out.uri)).arrayBuffer();
  } catch {
    throw new AppError('unknown', 'Could not read the photo. Please take it again.');
  }
  await run(supabase.storage.from(BUCKET).upload(path, body, { contentType: 'image/jpeg', upsert: false }));
  return one(supabase.from('photos').insert({ owner_table: owner.table, owner_id: owner.id, step: owner.step ?? null, path }).select('*').single<Photo>());
}

export const listPhotos = (table: string, id: string) =>
  many(supabase.from('photos').select('*').eq('owner_table', table).eq('owner_id', id).order('at').returns<Photo[]>());

export async function photoUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const data = await run(supabase.storage.from(BUCKET).createSignedUrls(paths, 3600));
  return Object.fromEntries((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path as string, d.signedUrl as string]));
}

/** Photos for many records at once, with signed links. */
export async function photosFor(table: string, ids: string[]) {
  if (!ids.length) return [] as (Photo & { url?: string })[];
  const list = await many(supabase.from('photos').select('*').eq('owner_table', table).in('owner_id', ids).order('at').returns<Photo[]>());
  const urls = await photoUrls(list.map((p) => p.path));
  return list.map((p) => ({ ...p, url: urls[p.path] }));
}
