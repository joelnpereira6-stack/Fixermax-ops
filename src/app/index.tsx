import { Redirect } from 'expo-router';
import { useSession } from '@/session/SessionProvider';
import { routeFor } from '@/session/routeFor';

export default function Index() {
  const { profile } = useSession();
  return <Redirect href={routeFor(profile)} />;
}
