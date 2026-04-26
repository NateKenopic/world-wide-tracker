import maplibregl, { type Map, type Marker, type Popup } from 'maplibre-gl'
import type { UserMapMarker } from '../../state/layersStore'

type UserMarkerRegistry = globalThis.Map<string, { marker: Marker; popup: Popup }>
export type CustomUserMarkerRegistry = UserMarkerRegistry

const markerCoordsText = (lng: number, lat: number): string =>
  `${lat.toFixed(6)}, ${lng.toFixed(6)}`

const createUserMarkerPopupContent = (
  marker: UserMapMarker,
  onGoTo: (marker: UserMapMarker) => void,
  onDelete: (marker: UserMapMarker) => void,
): HTMLElement => {
  const container = document.createElement('section')
  container.className = 'user-marker-popup'

  const title = document.createElement('h3')
  title.className = 'user-marker-popup__title'
  title.textContent = marker.name
  container.appendChild(title)

  const coords = document.createElement('p')
  coords.className = 'user-marker-popup__coords'
  coords.textContent = markerCoordsText(marker.lng, marker.lat)
  container.appendChild(coords)

  const buttonRow = document.createElement('div')
  buttonRow.className = 'user-marker-popup__actions'

  const goToButton = document.createElement('button')
  goToButton.className = 'user-marker-popup__button'
  goToButton.type = 'button'
  goToButton.textContent = 'Go To'
  goToButton.addEventListener('click', () => onGoTo(marker))

  const deleteButton = document.createElement('button')
  deleteButton.className = 'user-marker-popup__button user-marker-popup__button--danger'
  deleteButton.type = 'button'
  deleteButton.textContent = 'Delete'
  deleteButton.addEventListener('click', () => onDelete(marker))

  buttonRow.append(goToButton, deleteButton)
  container.appendChild(buttonRow)

  return container
}

export const syncUserMarkers = (
  map: Map,
  markers: UserMapMarker[],
  visible: boolean,
  onGoTo: (marker: UserMapMarker) => void,
  onDelete: (marker: UserMapMarker) => void,
  registry: UserMarkerRegistry,
): void => {
  const markerIds = new Set(markers.map((marker) => marker.id))

  for (const [id, existing] of registry.entries()) {
    if (!markerIds.has(id) || !visible) {
      existing.popup.remove()
      existing.marker.remove()
      registry.delete(id)
    }
  }

  if (!visible) {
    return
  }

  markers.forEach((marker) => {
    if (registry.has(marker.id)) {
      return
    }

    const markerElement = document.createElement('button')
    markerElement.className = 'user-map-marker'
    markerElement.type = 'button'
    markerElement.title = marker.name

    const popup = new maplibregl.Popup({
      closeButton: true,
      closeOnClick: false,
      maxWidth: '320px',
    }).setDOMContent(createUserMarkerPopupContent(marker, onGoTo, onDelete))

    const mapMarker = new maplibregl.Marker({ element: markerElement })
      .setLngLat([marker.lng, marker.lat])
      .setPopup(popup)
      .addTo(map)

    registry.set(marker.id, { marker: mapMarker, popup })
  })
}
