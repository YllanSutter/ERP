import { create } from 'zustand';
import { storage } from '@/lib/storage';

type ErpState = {
  activeCollection: string | null;
  activeView: string | null;
  activeDashboard: string | null;
  setActiveCollection: (value: string | null) => void;
  setActiveView: (value: string | null) => void;
  setActiveDashboard: (value: string | null) => void;
};

export const createErpStateStore = (orgKey: string | null) => {
  const suffix = orgKey ? `_${orgKey}` : '';
  const keys = {
    collection: `erp_activeCollection${suffix}`,
    view: `erp_activeView${suffix}`,
    dashboard: `erp_activeDashboard${suffix}`,
  };

  return create<ErpState>((set) => ({
    activeCollection: storage.get(keys.collection),
    activeView: storage.get(keys.view),
    activeDashboard: storage.get(keys.dashboard),
    setActiveCollection: (value) => {
      value ? storage.set(keys.collection, value) : storage.remove(keys.collection);
      set({ activeCollection: value });
    },
    setActiveView: (value) => {
      if (!value?.startsWith('temporary-relation-')) {
        value ? storage.set(keys.view, value) : storage.remove(keys.view);
      }
      set({ activeView: value });
    },
    setActiveDashboard: (value) => {
      value ? storage.set(keys.dashboard, value) : storage.remove(keys.dashboard);
      set({ activeDashboard: value });
    },
  }));
};
