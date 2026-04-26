import maplibregl, { type Map, type Marker, type Popup } from 'maplibre-gl'
import type { Camera } from '../../data/schemas'
import { createMarkerPopupContent } from './MarkerPopup'

type MarkerRegistry = globalThis.Map<string, { marker: Marker; popup: Popup }>
export type CameraMarkerRegistry = MarkerRegistry

export const syncCameraMarkers = (
  map: Map,
  cameras: Camera[],
  visible: boolean,
  onViewFeed: (camera: Camera) => void,
  registry: MarkerRegistry,
): void => {
  const cameraIds = new Set(cameras.map((camera) => camera.id))

  for (const [id, existing] of registry.entries()) {
    if (!cameraIds.has(id) || !visible) {
      existing.popup.remove()
      existing.marker.remove()
      registry.delete(id)
    }
  }

  if (!visible) {
    return
  }

  cameras.forEach((camera) => {
    if (registry.has(camera.id)) {
      return
    }

    const markerElement = document.createElement('button')
    markerElement.className = 'camera-marker'
    markerElement.type = 'button'
    markerElement.title = camera.name

    const popup = new maplibregl.Popup({
      closeButton: true,
      closeOnClick: false,
      maxWidth: '320px',
    }).setDOMContent(createMarkerPopupContent(camera, onViewFeed))

    const marker = new maplibregl.Marker({ element: markerElement })
      .setLngLat(camera.coordinates)
      .setPopup(popup)
      .addTo(map)

    registry.set(camera.id, { marker, popup })
  })
}
