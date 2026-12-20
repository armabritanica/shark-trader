import type { ValueProviderId } from '../shared/settings';
import { rolimonsProvider } from './rolimons';
import type { ValueProvider } from './types';

const PROVIDERS: Record<Exclude<ValueProviderId, 'none'>, ValueProvider> = {
  rolimons: rolimonsProvider,
};

export function getProvider(id: ValueProviderId): ValueProvider | null {
  return id === 'none' ? null : (PROVIDERS[id] ?? null);
}
