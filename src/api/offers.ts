import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { supabase } from './supabase';
import { many, one, run } from './call';
import { AppError } from './errors';
import { compressPlan, photoPath } from './photoPlan';
import type { Offer, OfferSend } from './types';
import { newId } from '@/lib/id';

const BUCKET = 'posters';

export const listOffers = () =>
  many(supabase.from('offers').select('*').is('deleted_at', null).order('created_at', { ascending: false }).returns<Offer[]>());

type OfferFields = { title: string; message: string; poster_path: string | null };
export const createOffer = (f: OfferFields) => one(supabase.from('offers').insert(f).select('*').single<Offer>());
export const updateOffer = (id: string, f: OfferFields) => one(supabase.from('offers').update(f).eq('id', id).select('*').single<Offer>());
export const removeOffer = (id: string) => run(supabase.rpc('remove_offer', { p_offer: id }));

/** Phone numbers that already got this offer. */
export async function offerPhones(offerId: string): Promise<string[]> {
  const out: string[] = [];
  for (let from = 0; ; from += 1000) {
    const page = await many(supabase.from('offer_sends').select('phone').eq('offer_id', offerId).order('phone').range(from, from + 999).returns<{ phone: string }[]>());
    out.push(...page.map((r) => r.phone));
    if (page.length < 1000) return out;
  }
}
export const leadOffers = (leadId: string) => run(supabase.rpc('lead_offers', { p_lead: leadId })) as Promise<OfferSend[]>;
/** Records the send just before WhatsApp opens. already: this number got the offer before (nothing recorded). */
export const markOfferSent = (offerId: string, leadId: string, again = false) =>
  run(supabase.rpc('mark_offer_sent', { p_offer: offerId, p_lead: leadId, p_again: again })) as Promise<{ already: boolean }>;
export const unmarkOfferSent = (offerId: string, leadId: string) => run(supabase.rpc('unmark_offer_sent', { p_offer: offerId, p_lead: leadId }));
export const setNoMarketing = (leadId: string, on: boolean) => run(supabase.rpc('set_no_marketing', { p_lead: leadId, p_on: on }));

/** Shrinks a picked picture to 1600px JPEG (sharp enough for text on a poster). Returns a file in the app's cache. */
export async function preparePoster(p: { uri: string; width: number; height: number }): Promise<string> {
  const ctx = ImageManipulator.manipulate(p.uri);
  const plan = compressPlan(p);
  if (plan) ctx.resize({ width: 'width' in plan ? plan.width : null, height: 'height' in plan ? plan.height : null });
  const out = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
  return out.uri;
}

/** Uploads a prepared poster and returns its path. */
export async function uploadPoster(uri: string): Promise<string> {
  const path = photoPath(new Date(), newId());
  let body: ArrayBuffer;
  try {
    body = await (await fetch(uri)).arrayBuffer();
  } catch {
    throw new AppError('unknown', 'Could not read the poster. Please pick it again.');
  }
  await run(supabase.storage.from(BUCKET).upload(path, body, { contentType: 'image/jpeg', upsert: false }));
  return path;
}

export async function posterUrls(paths: string[]): Promise<Record<string, string>> {
  if (!paths.length) return {};
  const data = await run(supabase.storage.from(BUCKET).createSignedUrls(paths, 3600));
  return Object.fromEntries((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path as string, d.signedUrl as string]));
}
