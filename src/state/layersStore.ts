import { create } from 'zustand'
import { fetchLiveData } from '../data/liveData'
import { seedData } from '../data/seedData'
import type { Camera, LineCollection, MapLayer } from '../data/schemas'

export type MapStyleOption = 'streets' | 'terrain' | 'dark'
export type MapSearchTarget = {
  id: number
  lng: number
  lat: number
  zoom?: number
  label?: string
}
export type UserMapMarker = {
  id: string
  name: string
  lng: number
  lat: number
}
type LineSources = {
  shippingRoutes: LineCollection
  internetLines: LineCollection
  oceanRoutes: LineCollection
}

const mapStyleUrls: Record<MapStyleOption, string> = {
  streets: 'https://demotiles.maplibre.org/style.json',
  terrain: 'https://tiles.openfreemap.org/styles/liberty',
  dark: 'https://tiles.openfreemap.org/styles/dark',
}

type LayersState = {
  layers: MapLayer[]
  mapStyle: MapStyleOption
  isNavbarOpen: boolean
  activeCamera: Camera | null
  isFeedModalOpen: boolean
  mapSearchTarget: MapSearchTarget | null
  userMarkers: UserMapMarker[]
  cameras: Camera[]
  lineSources: LineSources
  liveDataStatus: 'idle' | 'loading' | 'loaded' | 'error'
  cameraFilterCountry: string
  cameraFilterSource: string
  cameraFilterEnvironment: string
  toggleLayer: (layerId: string) => void
  setMapStyle: (mapStyle: MapStyleOption) => void
  toggleNavbar: () => void
  centerMapOn: (target: Omit<MapSearchTarget, 'id'>) => void
  addUserMarker: (marker: Omit<UserMapMarker, 'id'>) => void
  removeUserMarker: (markerId: string) => void
  hydrateLiveData: () => Promise<void>
  setCameraFilterCountry: (country: string) => void
  setCameraFilterSource: (source: string) => void
  setCameraFilterEnvironment: (environment: string) => void
  openFeedModal: (camera: Camera) => void
  closeFeedModal: () => void
}

export const useLayersStore = create<LayersState>((set) => ({
  layers: seedData.layers,
  mapStyle: 'dark',
  isNavbarOpen: true,
  activeCamera: null,
  isFeedModalOpen: false,
  mapSearchTarget: null,
  userMarkers: [],
  cameras: seedData.cameras,
  lineSources: seedData.lineSources,
  liveDataStatus: 'idle',
  cameraFilterCountry: 'all',
  cameraFilterSource: 'all',
  cameraFilterEnvironment: 'all',
  toggleLayer: (layerId) =>
    set((state) => ({
      layers: state.layers.map((layer) =>
        layer.id === layerId ? { ...layer, visible: !layer.visible } : layer,
      ),
    })),
  setMapStyle: (mapStyle) => set({ mapStyle }),
  toggleNavbar: () => set((state) => ({ isNavbarOpen: !state.isNavbarOpen })),
  centerMapOn: (target) =>
    set(() => ({
      mapSearchTarget: { id: Date.now(), ...target },
    })),
  addUserMarker: (marker) =>
    set((state) => ({
      userMarkers: [
        ...state.userMarkers,
        {
          id:
            typeof crypto !== 'undefined' && 'randomUUID' in crypto
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          ...marker,
        },
      ],
    })),
  removeUserMarker: (markerId) =>
    set((state) => ({
      userMarkers: state.userMarkers.filter((marker) => marker.id !== markerId),
    })),
  hydrateLiveData: async () => {
    set({ liveDataStatus: 'loading' })
    try {
      const liveData = await fetchLiveData()
      set({
        cameras: liveData.cameras,
        lineSources: {
          shippingRoutes: liveData.shippingRoutes,
          internetLines: liveData.internetLines,
          oceanRoutes: liveData.oceanRoutes,
        },
        liveDataStatus: 'loaded',
      })
    } catch (error) {
      console.error('Live data fetch failed, keeping seeded data', error)
      set({ liveDataStatus: 'error' })
    }
  },
  setCameraFilterCountry: (country) => set({ cameraFilterCountry: country }),
  setCameraFilterSource: (source) => set({ cameraFilterSource: source }),
  setCameraFilterEnvironment: (environment) =>
    set({ cameraFilterEnvironment: environment }),
  openFeedModal: (camera) => set({ activeCamera: camera, isFeedModalOpen: true }),
  closeFeedModal: () => set({ isFeedModalOpen: false }),
}))

export const getMapStyleUrl = (style: MapStyleOption): string => mapStyleUrls[style]
