import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { findContacts, type Contact } from '@/api/edits';
import { colors, fonts } from '@/theme/tokens';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';

/** Type a name or number: matching open leads and customers show up live. Tap one to fill the form. */
export function ContactSearch({ onPick }: { onPick: (c: Contact) => void }) {
  const [q, setQ] = useState('');
  const [term, setTerm] = useState('');
  useEffect(() => { const t = setTimeout(() => setTerm(q.trim()), 250); return () => clearTimeout(t); }, [q]);
  const r = useQuery({ queryKey: ['contacts', term], queryFn: () => findContacts(term), enabled: term.length >= 2 });
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, paddingHorizontal: 12, borderRadius: 12, backgroundColor: colors.bg }}>
        <Icon name="search" size={18} />
        <TextInput value={q} onChangeText={setQ} placeholder="Find a lead or customer (name or number)" placeholderTextColor={colors.grey} autoCorrect={false}
          style={{ flex: 1, fontFamily: fonts.body, fontSize: 15, color: colors.black }} accessibilityLabel="Find a lead or customer" testID="contact-search" />
      </View>
      {term.length >= 2 && r.data ? (
        r.data.length ? r.data.map((c) => (
          <Pressable key={`${c.kind}-${c.id}`} accessibilityRole="button" accessibilityLabel={`Use ${c.name}, ${c.phone}`} testID={`contact-${c.id}`}
            onPress={() => { onPick(c); setQ(''); setTerm(''); }}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 12, backgroundColor: pressed ? colors.bg : colors.white, borderWidth: 1, borderColor: colors.line })}>
            <View style={{ flex: 1 }}>
              <T v="bodyBold">{c.name}</T>
              <T v="small">{c.phone}{c.address ? ` · ${c.address}` : ''}</T>
            </View>
            <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, backgroundColor: c.kind === 'lead' ? '#FFF4CC' : '#E3F6EA' }}>
              <T style={{ fontSize: 11, fontFamily: fonts.bodyBold }}>{c.kind === 'lead' ? 'Lead' : 'Customer'}</T>
            </View>
          </Pressable>
        )) : <T v="small">No match. Type the details below for a new customer.</T>
      ) : null}
    </View>
  );
}
