import { useSyncExternalStore } from 'react';
import { VexorStore } from './VexorStore';

export const vexorStore = new VexorStore({ persist: true });

export function useVexorStore() {
  return useSyncExternalStore(vexorStore.subscribe, vexorStore.getSnapshot);
}
