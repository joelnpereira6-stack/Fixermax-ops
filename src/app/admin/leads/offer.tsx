import { useLocalSearchParams } from 'expo-router';
import { can } from '@/domain/roles';
import { useMe } from '@/session/SessionProvider';
import { SendOffer } from '@/features/offers/SendOffer';
import { NoAccess } from '@/features/NoAccess';

export default function AdminSendOffer() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const me = useMe();
  if (!can(me, 'view', 'leads')) return <NoAccess />;
  return <SendOffer initialTab={tab} />;
}
