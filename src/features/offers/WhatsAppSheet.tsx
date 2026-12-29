import { useEffect, useState } from 'react';
import { Switch, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { leadOffers, markOfferSent, setNoMarketing, unmarkOfferSent } from '@/api/offers';
import { toAppError } from '@/api/errors';
import type { Lead, Offer } from '@/api/types';
import { fillMessage } from '@/domain/offers';
import { fmtDay } from '@/lib/dates';
import { posterFile } from '@/lib/openWhatsApp';
import { indianMobile } from '@/lib/whatsapp';
import { colors } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { Field } from '@/ui/Field';
import { Sheet } from '@/ui/Sheet';
import { Notice } from '@/ui/States';
import { T } from '@/ui/Text';
import { useToast } from '@/ui/Toast';
import { PosterField } from './PosterField';
import { useOffers } from './useOffers';
import { useWhatsApp } from './useWhatsApp';

/** WhatsApp one lead: a saved offer, or your own poster and message. */
export function WhatsAppSheet({ lead, visible, onClose }: { lead: Lead; visible: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const wa = useWhatsApp();
  const { offers, url } = useOffers(visible);
  const history = useQuery({ queryKey: ['leads', 'offers', lead.id], queryFn: () => leadOffers(lead.id), enabled: visible });
  const [offer, setOffer] = useState<Offer | null>(null);
  const [text, setText] = useState('');
  /** A poster picked here. undefined: use the offer's own. */
  const [own, setOwn] = useState<string | null | undefined>(undefined);
  const [off, setOff] = useState(!!lead.no_marketing);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (visible) { setOffer(null); setText(''); setOwn(undefined); setOff(!!lead.no_marketing); } }, [visible, lead.id, lead.no_marketing]);
  const pick = (o: Offer) => {
    if (offer?.id === o.id) { setOffer(null); setText(''); setOwn(undefined); return; }
    setOffer(o); setText(fillMessage(o.message, lead.name)); setOwn(undefined);
  };
  const poster = own === undefined ? url(offer) : own;
  const waiting = own === undefined && !!offer?.poster_path && !poster;
  const before = offer ? history.data?.find((h) => h.offer_id === offer.id) : undefined;
  const send = async () => {
    setBusy(true);
    let marked = false;
    try {
      const image = off ? null : own !== undefined ? own : offer?.poster_path && poster ? await posterFile(offer.poster_path, poster) : null;
      const how = await wa.send({ phone: lead.phone, text: text.trim(), image }, offer && !off ? async () => { await markOfferSent(offer.id, lead.id, true); marked = !before; return true; } : undefined);
      if (!how) return;
      if (offer) await qc.invalidateQueries({ queryKey: ['leads'] });
      if (how === 'share') toast('WhatsApp not found on this phone. Pick an app to send with.', 'info');
      onClose();
    } catch (e) {
      if (marked && offer) await unmarkOfferSent(offer.id, lead.id).catch(() => undefined); // WhatsApp did not open
      toast(toAppError(e).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const toggle = async (v: boolean) => {
    setOff(v);
    if (v) { setOffer(null); setOwn(undefined); setText(''); }
    try {
      await setNoMarketing(lead.id, v);
      await qc.invalidateQueries({ queryKey: ['leads'] });
      toast(v ? 'This customer will not get offers' : 'Offers switched on again', 'ok');
    } catch (e) { setOff(!v); toast(toAppError(e).message, 'error'); }
  };
  const valid = !!indianMobile(lead.phone);
  return (
    <Sheet visible={visible} onClose={onClose} title={`WhatsApp ${lead.name}`}
      footer={<Button title={before ? 'Send again on WhatsApp' : 'Open WhatsApp'} icon="chat" onPress={() => { send(); }} loading={busy} disabled={!valid || waiting} testID="wa-send" />}>
      {!valid ? <Notice icon="phone" text="This is not a valid mobile number. Edit the lead to fix it." /> : null}
      {off ? <Notice icon="chat" text="This customer asked not to get offers. You can still send a personal message." /> : (
        <>
          {offers.data?.length ? (
            <View style={{ gap: 8 }}>
              <T v="bodyBold" style={{ fontSize: 14 }}>Saved offers</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {offers.data.map((o) => <Chip key={o.id} label={o.title} on={offer?.id === o.id} onPress={() => pick(o)} testID={`offer-${o.id}`} />)}
              </View>
            </View>
          ) : null}
          {before ? <Notice icon="clock" text={`Already sent to this number on ${fmtDay(before.at)}`} /> : null}
          <PosterField uri={poster} onChange={setOwn} />
        </>
      )}
      <Field label="Message" value={text} onChangeText={setText} multiline placeholder="Type a message" testID="wa-text" />
      <T v="small">WhatsApp opens with this ready. Press Send there.</T>
      {wa.appLabel ? <Button title={`Using ${wa.appLabel} · Change`} kind="ghost" size="md" onPress={wa.change} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ flex: 1 }}><T v="bodyBold">Don't message</T><T v="small">Leaves this number out of all offers</T></View>
        <Switch value={off} onValueChange={toggle} accessibilityLabel="Don't message" testID="wa-optout" trackColor={{ true: colors.black, false: '#D6D6D2' }} thumbColor={off ? colors.yellow : colors.white} />
      </View>
      {wa.chooser}
    </Sheet>
  );
}
