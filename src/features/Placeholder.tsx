import { Screen } from '@/ui/Screen';
import { Empty } from '@/ui/States';
export function Placeholder({ title }: { title: string }) {
  return <Screen><Empty icon="clock" title={title} text="This screen is being built." /></Screen>;
}
