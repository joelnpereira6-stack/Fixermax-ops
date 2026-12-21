import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { addLeads } from '@/api/leads';
import { listStaff } from '@/api/users';
import { toAppError } from '@/api/errors';
import { parseLeads } from '@/domain/parseLeads';
import { can } from '@/domain/roles';
import { useMe } from '@/session/SessionProvider';
import { colors, fonts } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Field } from '@/ui/Field';
import { Button } from '@/ui/Button';
import { ErrorBox, Notice } from '@/ui/States';
import { useToast } from '@/ui/Toast';
import { NoAccess } from '@/features/NoAccess';

export default function ImportLeads() {
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const callers = useQuery({ queryKey: ['staff', 'telecaller'], queryFn: () => listStaff('telecaller') });
  const [text, setText] = useState('');
  const [source, setSource] = useState('');
  const [who, setWho] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!can(me, 'edit', 'leads')) return <NoAccess />;
  const parsed = parseLeads(text);

  const save = async () => {
    setError(null);
    if (!parsed.leads.length) { setError('Paste at least one lead with a phone number'); return; }
    if (!who) { setError('Choose who will call these leads'); return; }
    setBusy(true);
    try {
      await addLeads(parsed.leads.map((l) => ({ ...l, source: source.trim() || null, telecaller_id: who })));
      await qc.invalidateQueries({ queryKey: ['leads'] });
      toast(`${parsed.leads.length} leads added`, 'ok');
      router.replace('/admin/leads');
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen back title="Add leads" footer={<Button title={`Add ${parsed.leads.length || ''} leads`.replace('  ', ' ')} onPress={save} loading={busy} />}>
      <T v="muted">One lead per line: name, phone, area. Example: Anil, 98470 12345, Kowdiar</T>
      <Field label="Leads" value={text} onChangeText={setText} multiline style={{ minHeight: 180 }} placeholder={'Anil, 98470 12345, Kowdiar\nMeera Nair 9847012346'} />
      {text.trim() ? <Notice icon="check" tone={parsed.errors.length ? 'warn' : 'ok'} text={`${parsed.leads.length} ready${parsed.errors.length ? ` · ${parsed.errors.length} skipped: ${parsed.errors.slice(0, 3).join('; ')}` : ''}`} /> : null}
      <Field label="Source (optional)" value={source} onChangeText={setSource} placeholder="e.g. Instagram ad, JustDial" />
      <Card pad={18}>
        <T v="bodyBold" style={{ fontSize: 14 }}>Telecaller</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(callers.data ?? []).map((c) => {
            const on = c.id === who;
            return (
              <Pressable key={c.id} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setWho(c.id)}
                style={{ height: 40, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: on ? colors.black : colors.white, borderWidth: 1.5, borderColor: on ? colors.black : colors.line }}>
                <T style={{ fontFamily: fonts.bodyMedium, color: on ? colors.white : colors.black }}>{c.full_name}</T>
              </Pressable>
            );
          })}
          {!callers.data?.length ? <T v="small">No telecallers yet. Add one in Users.</T> : null}
        </View>
      </Card>
      {error ? <ErrorBox message={error} /> : null}
    </Screen>
  );
}
