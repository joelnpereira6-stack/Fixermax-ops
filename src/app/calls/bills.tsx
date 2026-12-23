import { useState } from 'react';
import { View } from 'react-native';
import { useMe } from '@/session/SessionProvider';
import { DocList } from '@/features/billing/DocList';
import { Segmented } from '@/ui/Segmented';

/** Telecallers can make bills and quotations; the office sends them to customers. */
export default function CallerBills() {
  const me = useMe();
  const [kind, setKind] = useState<'invoice' | 'quotation'>('invoice');
  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 12 }}>
        <Segmented value={kind} onChange={setKind} options={[{ key: 'invoice', label: 'Bills' }, { key: 'quotation', label: 'Quotes' }]} />
      </View>
      <DocList key={kind} kind={kind} title={kind === 'invoice' ? 'My bills' : 'My quotes'} createdBy={me.id} canCreate />
    </View>
  );
}
