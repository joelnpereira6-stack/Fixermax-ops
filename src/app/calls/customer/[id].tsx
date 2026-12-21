import { useLocalSearchParams } from 'expo-router';
import { CustomerProfile } from '@/features/customers/CustomerProfile';

export default function CallerCustomer() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CustomerProfile id={id} />;
}
