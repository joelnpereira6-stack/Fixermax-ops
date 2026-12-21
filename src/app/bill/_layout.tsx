import { Slot } from 'expo-router';
import { RoleGate } from '@/session/RoleGate';

export default function BillLayout() {
  return <RoleGate roles={['technician', 'manager', 'main_admin']}><Slot /></RoleGate>;
}
