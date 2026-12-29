import { useLocalSearchParams } from 'expo-router';
import { SendOffer } from '@/features/offers/SendOffer';

export default function CallsSendOffer() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  return <SendOffer initialTab={tab} />;
}
