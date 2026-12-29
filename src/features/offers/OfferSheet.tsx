import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { createOffer, removeOffer, updateOffer, uploadPoster } from '@/api/offers';
import { toAppError } from '@/api/errors';
import type { Offer } from '@/api/types';
import { NAME_TAG } from '@/domain/offers';
import { useMe } from '@/session/SessionProvider';
import { colors } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ConfirmSheet } from '@/ui/ConfirmSheet';
import { Field } from '@/ui/Field';
import { Sheet } from '@/ui/Sheet';
import { T } from '@/ui/Text';
import { useToast } from '@/ui/Toast';
import { PosterField } from './PosterField';

/** The office saves an offer (poster and/or message) that everyone working leads can send. */
export function OfferSheet({ visible, offer, posterUrl, onClose, onSaved }: {
  visible: boolean; offer: Offer | null; posterUrl: string | null; onClose: () => void; onSaved: (o: Offer) => void;
}) {
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  /** undefined: poster not touched */
  const [poster, setPoster] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => {
    if (visible) { setTitle(offer?.title ?? ''); setMessage(offer?.message ?? `Hi ${NAME_TAG},\n`); setPoster(undefined); setError(null); }
  }, [visible, offer]);
  const shown = poster === undefined ? (offer?.poster_path ? posterUrl : null) : poster;
  const hasPoster = poster === undefined ? !!offer?.poster_path : !!poster;
  const save = async () => {
    if (!title.trim()) { setError('Give the offer a name'); return; }
    if (!hasPoster && !message.trim()) { setError('Add a poster or a message'); return; }
    setBusy(true);
    setError(null);
    try {
      const poster_path = poster === undefined ? offer?.poster_path ?? null : poster ? await uploadPoster(poster) : null;
      const f = { title: title.trim(), message: message.trim(), poster_path };
      const saved = offer ? await updateOffer(offer.id, f) : await createOffer(f);
      await qc.invalidateQueries({ queryKey: ['offers'] });
      toast('Offer saved', 'ok');
      onSaved(saved);
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={offer ? 'Edit offer' : 'New offer'} footer={<Button title="Save offer" icon="check" onPress={save} loading={busy} testID="offer-save" />}>
      <Field label="Offer name (only staff see this)" value={title} onChangeText={setTitle} maxLength={80} placeholder="e.g. New Year 20% off" testID="offer-title" />
      <PosterField uri={shown} onChange={setPoster} />
      <Field label="Message" value={message} onChangeText={setMessage} multiline maxLength={2000} testID="offer-message" />
      <Button title="Add customer's name" icon="user" kind="secondary" size="md" onPress={() => setMessage((m) => `${m}${m && !/\s$/.test(m) ? ' ' : ''}${NAME_TAG}`)} />
      <T v="small">{NAME_TAG} is replaced with each customer's name.</T>
      {error ? <T style={{ color: colors.danger }} accessibilityRole="alert">{error}</T> : null}
      {offer && me.role === 'main_admin' ? <Button title="Delete offer" icon="x" kind="ghost" size="md" onPress={() => setDeleting(true)} /> : null}
      <ConfirmSheet visible={deleting} onClose={() => setDeleting(false)} title="Delete this offer?" confirm="Delete offer" danger
        text="Staff can no longer send it. The history of who got it stays on each lead."
        onConfirm={async () => {
          try { await removeOffer(offer!.id); await qc.invalidateQueries({ queryKey: ['offers'] }); toast('Deleted', 'ok'); onClose(); }
          catch (e) { toast(toAppError(e).message, 'error'); }
        }} />
    </Sheet>
  );
}
