import { useState } from 'react';
import { Linking, RefreshControl, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useQuery } from '@tanstack/react-query';
import { integrations, type IntegrationStatus } from '@/api/integrations';
import { toAppError } from '@/api/errors';
import { ago } from '@/lib/ago';
import { readFileBytes } from '@/lib/readFile';
import { useMe } from '@/session/SessionProvider';
import { colors } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Field } from '@/ui/Field';
import { Button } from '@/ui/Button';
import { Pill } from '@/ui/Pill';
import { ErrorBox, Notice, Skeleton } from '@/ui/States';
import { useToast } from '@/ui/Toast';
import { NoAccess } from '@/features/NoAccess';

/** Main admin: connect Meta lead ads (Facebook / Instagram) and phone notifications. */
export default function Integrations() {
  const me = useMe();
  const toast = useToast();
  const ok = me.role === 'main_admin';
  const st = useQuery({ queryKey: ['integrations'], queryFn: () => integrations<IntegrationStatus>({ op: 'status' }), enabled: ok });
  const [f, setF] = useState({ meta_app_id: '', meta_app_secret: '', meta_page_id: '', meta_token: '', firebase_sa: '' });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!ok) return <NoAccess />;
  const s = st.data;
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  const run = async (key: string, fn: () => Promise<string>) => {
    setError(null);
    setBusy(key);
    try { toast(await fn(), 'ok'); await st.refetch(); } catch (e) { setError(toAppError(e).message); } finally { setBusy(null); }
  };
  const save = () => run('save', async () => {
    await integrations({ op: 'save', ...f });
    setF({ meta_app_id: '', meta_app_secret: '', meta_page_id: '', meta_token: '', firebase_sa: '' });
    return 'Saved';
  });
  const pickKey = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['application/json', '*/*'], copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.[0]) return;
    set('firebase_sa')(new TextDecoder().decode(await readFileBytes(r.assets[0].uri)));
    toast('Key file loaded. Tap Save.', 'info');
  };

  const metaReady = !!(s?.meta.app_id && s.meta.page_id && s.meta.has_secret && s.meta.has_token);
  return (
    <Screen back title="Integrations" contentStyle={{ maxWidth: 820 }} refreshControl={<RefreshControl refreshing={st.isRefetching} onRefresh={() => { st.refetch(); }} />}>
      {st.isLoading ? <Skeleton h={200} /> : st.error ? <ErrorBox message={toAppError(st.error).message} onRetry={() => st.refetch()} /> : null}

      <Card pad={18}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T v="heading">Meta lead ads</T>
          <Pill text={s?.meta.last_ok ? 'Connected' : metaReady ? 'Ready to connect' : 'Not set up'} bg={s?.meta.last_ok ? colors.successBg : colors.warnBg} fg={s?.meta.last_ok ? colors.success : colors.warnText} />
        </View>
        <T v="small">New leads from Fixermax's Facebook and Instagram lead forms come straight into Leads, rotated between telecallers, and the telecaller gets a notification.</T>
        {s?.meta.last_ok ? <T v="small">Last checked with Meta {ago(s.meta.last_ok)}.</T> : null}
        {s?.meta.last_error ? <Notice icon="x" text={`Last problem: ${s.meta.last_error}`} /> : null}
        <Field label={`App ID${s?.meta.app_id ? ` (saved: ${s.meta.app_id})` : ''}`} value={f.meta_app_id} onChangeText={set('meta_app_id')} keyboardType="number-pad" />
        <Field label={`App secret${s?.meta.has_secret ? ' (saved, hidden)' : ''}`} value={f.meta_app_secret} onChangeText={set('meta_app_secret')} autoCapitalize="none" secureTextEntry />
        <Field label={`Facebook Page ID${s?.meta.page_id ? ` (saved: ${s.meta.page_id})` : ''}`} value={f.meta_page_id} onChangeText={set('meta_page_id')} keyboardType="number-pad" />
        <Field label={`Access token${s?.meta.has_token ? ' (saved, hidden)' : ''}`} value={f.meta_token} onChangeText={set('meta_token')} autoCapitalize="none" multiline secureTextEntry />
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <Button title="Save" icon="check" size="md" onPress={save} loading={busy === 'save'} style={{ flexGrow: 1 }} />
          <Button title="Connect page" icon="refresh" kind="dark" size="md" disabled={!metaReady} loading={busy === 'connect'} style={{ flexGrow: 1 }}
            onPress={() => run('connect', async () => { const r = await integrations<{ page: string }>({ op: 'connect' }); return `Connected to ${r.page}`; })} />
        </View>
        <Button title="Bring in leads from the last 30 days" icon="download" kind="secondary" size="md" disabled={!metaReady} loading={busy === 'sync'}
          onPress={() => run('sync', async () => { const r = await integrations<{ forms: number; seen: number; added: number }>({ op: 'sync_now', days: 30 }); return `${r.added} new leads (${r.seen} checked in ${r.forms} forms)`; })} />
        {s?.webhook_url ? (
          <View style={{ gap: 2, padding: 12, borderRadius: 14, backgroundColor: colors.bg }}>
            <T v="small">If Meta asks for them (Webhooks setup):</T>
            <T v="small" selectable>Callback URL: {s.webhook_url}</T>
            {s.verify_token ? <T v="small" selectable>Verify token: {s.verify_token}</T> : <T v="small">Verify token appears after you tap Save.</T>}
          </View>
        ) : null}
      </Card>

      <Card pad={18}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T v="heading">Phone notifications</T>
          <Pill text={s?.firebase.has_key ? `On · ${s.firebase.project}` : 'Not set up'} bg={s?.firebase.has_key ? colors.successBg : colors.warnBg} fg={s?.firebase.has_key ? colors.success : colors.warnText} />
        </View>
        <T v="small">Uses Firebase (free). Upload the service account key file (.json) from Firebase.</T>
        <Button title={f.firebase_sa ? 'Key file loaded' : 'Choose key file'} icon="file" kind="secondary" size="md" onPress={pickKey} />
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <Button title="Save" icon="check" size="md" onPress={save} loading={busy === 'save'} disabled={!f.firebase_sa} style={{ flexGrow: 1 }} />
          <Button title="Send me a test" icon="phone" kind="dark" size="md" disabled={!s?.firebase.has_key} loading={busy === 'test'} style={{ flexGrow: 1 }}
            onPress={() => run('test', async () => { const r = await integrations<{ sent: number }>({ op: 'test_push' }); return r.sent ? 'Test sent. Check your notifications.' : 'No phone registered yet. Open the app on your phone and allow notifications.'; })} />
        </View>
      </Card>
      {error ? <ErrorBox message={error} /> : null}
      <T v="small" accessibilityRole="link" onPress={() => Linking.openURL('https://developers.facebook.com/apps')} style={{ textDecorationLine: 'underline' }}>Open Meta for Developers</T>
    </Screen>
  );
}
