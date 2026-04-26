import { useEffect, useMemo, useRef, useState } from 'react'
import maplibregl, { type GeoJSONSource, type Map } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import type { LineCollection } from '../../data/schemas'
import { useLayersStore, getMapStyleUrl } from '../../state/layersStore'
import { syncCameraMarkers } from '../markers/CameraMarker'
import type { CameraMarkerRegistry } from '../markers/CameraMarker'
import { syncUserMarkers } from '../markers/UserMarker'
import type { CustomUserMarkerRegistry } from '../markers/UserMarker'
import './MapView.css'

const cameraLayerId = 'camera-layer'
const userMarkersLayerId = 'user-markers-layer'

const createCircleImageData = (
  size: number,
  fill: [number, number, number, number],
  stroke: [number, number, number, number],
  strokeWidth: number,
): ImageData => {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    return new ImageData(size, size)
  }

  const center = (size - 1) / 2
  const radius = center - strokeWidth / 2

  ctx.clearRect(0, 0, size, size)
  ctx.beginPath()
  ctx.arc(center, center, Math.max(radius, 0), 0, Math.PI * 2)
  ctx.closePath()
  ctx.fillStyle = `rgba(${fill[0]}, ${fill[1]}, ${fill[2]}, ${fill[3] / 255})`
  ctx.fill()

  if (strokeWidth > 0) {
    ctx.strokeStyle = `rgba(${stroke[0]}, ${stroke[1]}, ${stroke[2]}, ${stroke[3] / 255})`
    ctx.lineWidth = strokeWidth
    ctx.stroke()
  }

  return ctx.getImageData(0, 0, size, size)
}

const addOrUpdateLineLayer = (
  map: Map,
  layerId: string,
  sourceKey: 'shippingRoutes' | 'internetLines' | 'oceanRoutes',
  lineSources: {
    shippingRoutes: LineCollection
    internetLines: LineCollection
    oceanRoutes: LineCollection
  },
  color: string,
  visible: boolean,
) => {
  const sourceId = `source-${layerId}`
  const mapLayerId = `line-${layerId}`

  const existingSource = map.getSource(sourceId) as GeoJSONSource | undefined
  if (existingSource) {
    existingSource.setData(lineSources[sourceKey])
  } else {
    map.addSource(sourceId, {
      type: 'geojson',
      data: lineSources[sourceKey],
    })
  }

  if (!map.getLayer(mapLayerId)) {
    map.addLayer({
      id: mapLayerId,
      type: 'line',
      source: sourceId,
      paint: {
        'line-color': color,
        'line-width': 2.5,
        'line-opacity': 0.9,
      },
    })
  }

  map.setLayoutProperty(mapLayerId, 'visibility', visible ? 'visible' : 'none')
}

export const MapView = () => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<Map | null>(null)
  const markerRegistryRef = useRef<CameraMarkerRegistry>(new globalThis.Map())
  const userMarkerRegistryRef = useRef<CustomUserMarkerRegistry>(new globalThis.Map())
  const lastAppliedStyleUrlRef = useRef<string | null>(null)

  const layers = useLayersStore((state) => state.layers)
  const mapStyle = useLayersStore((state) => state.mapStyle)
  const mapSearchTarget = useLayersStore((state) => state.mapSearchTarget)
  const cameras = useLayersStore((state) => state.cameras)
  const cameraFilterCountry = useLayersStore((state) => state.cameraFilterCountry)
  const cameraFilterSource = useLayersStore((state) => state.cameraFilterSource)
  const cameraFilterEnvironment = useLayersStore(
    (state) => state.cameraFilterEnvironment,
  )
  const lineSources = useLayersStore((state) => state.lineSources)
  const hydrateLiveData = useLayersStore((state) => state.hydrateLiveData)
  const userMarkers = useLayersStore((state) => state.userMarkers)
  const addUserMarker = useLayersStore((state) => state.addUserMarker)
  const removeUserMarker = useLayersStore((state) => state.removeUserMarker)
  const centerMapOn = useLayersStore((state) => state.centerMapOn)
  const openFeedModal = useLayersStore((state) => state.openFeedModal)

  const mapStyleUrl = useMemo(() => getMapStyleUrl(mapStyle), [mapStyle])
  const filteredCameras = useMemo(
    () =>
      cameras.filter((camera) => {
        const source = camera.feedLabel.toLowerCase()
        const notes = camera.notes.toLowerCase()

        const matchesCountry =
          cameraFilterCountry === 'all' || camera.country === cameraFilterCountry
        const matchesSource =
          cameraFilterSource === 'all' ||
          source.includes(cameraFilterSource.toLowerCase())
        const matchesEnvironment =
          cameraFilterEnvironment === 'all' ||
          source.includes(cameraFilterEnvironment.toLowerCase()) ||
          notes.includes(cameraFilterEnvironment.toLowerCase())

        return matchesCountry && matchesSource && matchesEnvironment
      }),
    [
      cameras,
      cameraFilterCountry,
      cameraFilterSource,
      cameraFilterEnvironment,
    ],
  )

  useEffect(() => {
    void hydrateLiveData()
  }, [hydrateLiveData])
  const [pendingMarker, setPendingMarker] = useState<{
    lng: number
    lat: number
    name: string
  } | null>(null)
  const [isStreetViewMode, setIsStreetViewMode] = useState(false)
  const [streetViewHint, setStreetViewHint] = useState('')

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) {
      return
    }

    const initialStyleUrl = getMapStyleUrl(useLayersStore.getState().mapStyle)

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: initialStyleUrl,
      center: [12.4964, 41.9028],
      zoom: 2.1,
      attributionControl: {},
    })

    lastAppliedStyleUrlRef.current = initialStyleUrl

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), 'top-right')
    mapRef.current = map
    const markerRegistry = markerRegistryRef.current
    const userMarkerRegistry = userMarkerRegistryRef.current

    const resizeMap = () => {
      map.resize()
    }

    const handleWindowResize = () => resizeMap()

    map.once('load', resizeMap)
    requestAnimationFrame(resizeMap)

    window.addEventListener('resize', handleWindowResize)

    const containerEl = mapContainerRef.current
    const resizeObserver =
      containerEl &&
      new ResizeObserver(() => {
        resizeMap()
      })
    if (containerEl && resizeObserver) {
      resizeObserver.observe(containerEl)
    }

    const handleStyleImageMissing = (event: { id: string }) => {
      if (map.hasImage(event.id)) {
        return
      }

      const imageData = createCircleImageData(
        21,
        [56, 189, 248, 255],
        [15, 23, 42, 220],
        2,
      )

      map.addImage(event.id, imageData, { pixelRatio: 2 })
    }

    map.on('styleimagemissing', handleStyleImageMissing)

    const handleContextMenu = (event: maplibregl.MapMouseEvent) => {
      setPendingMarker({
        name: '',
        lng: event.lngLat.lng,
        lat: event.lngLat.lat,
      })
    }

    map.on('contextmenu', handleContextMenu)

    return () => {
      resizeObserver?.disconnect()
      window.removeEventListener('resize', handleWindowResize)
      map.off('contextmenu', handleContextMenu)
      map.off('styleimagemissing', handleStyleImageMissing)
      markerRegistry.forEach((entry) => entry.marker.remove())
      markerRegistry.clear()
      userMarkerRegistry.forEach((entry: { marker: maplibregl.Marker }) =>
        entry.marker.remove(),
      )
      userMarkerRegistry.clear()
      map.remove()
      mapRef.current = null
      lastAppliedStyleUrlRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) {
      return
    }

    const markerElement = document.createElement('button')
    markerElement.type = 'button'
    markerElement.className = 'street-view-marker'
    markerElement.setAttribute('aria-label', 'Street View drop marker')
    markerElement.textContent = '🧍'

    const marker = new maplibregl.Marker({
      element: markerElement,
      draggable: true,
    }).setLngLat(map.getCenter())

    const openStreetViewAt = (lng: number, lat: number) => {
      const url = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat.toFixed(6)},${lng.toFixed(6)}`
      window.open(url, '_blank', 'noopener,noreferrer')
    }

    const updateMarkerVisibility = () => {
      if (isStreetViewMode) {
        marker.addTo(map)
      } else {
        marker.remove()
      }
    }

    updateMarkerVisibility()

    const handleDragEnd = () => {
      if (!isStreetViewMode) {
        return
      }
      const lngLat = marker.getLngLat()
      setStreetViewHint(
        `Opened Street View at ${lngLat.lat.toFixed(5)}, ${lngLat.lng.toFixed(5)}`,
      )
      openStreetViewAt(lngLat.lng, lngLat.lat)
    }

    const handleMapClick = (event: maplibregl.MapMouseEvent) => {
      if (!isStreetViewMode) {
        return
      }
      marker.setLngLat(event.lngLat).addTo(map)
      setStreetViewHint(
        `Opened Street View at ${event.lngLat.lat.toFixed(5)}, ${event.lngLat.lng.toFixed(5)}`,
      )
      openStreetViewAt(event.lngLat.lng, event.lngLat.lat)
    }

    marker.on('dragend', handleDragEnd)
    map.on('click', handleMapClick)
    map.getCanvas().style.cursor = isStreetViewMode ? 'crosshair' : ''

    return () => {
      marker.off('dragend', handleDragEnd)
      marker.remove()
      map.off('click', handleMapClick)
      map.getCanvas().style.cursor = ''
    }
  }, [isStreetViewMode])

  useEffect(() => {
    const map = mapRef.current
    if (!map) {
      return
    }
    if (lastAppliedStyleUrlRef.current === mapStyleUrl) {
      return
    }
    lastAppliedStyleUrlRef.current = mapStyleUrl
    map.setStyle(mapStyleUrl)
  }, [mapStyleUrl])

  useEffect(() => {
    const map = mapRef.current
    if (!map) {
      return
    }

    const applyLayers = () => {
      layers
        .filter((layer) => layer.type === 'line')
        .forEach((layer) => {
          addOrUpdateLineLayer(
            map,
            layer.id,
            layer.source as 'shippingRoutes' | 'internetLines' | 'oceanRoutes',
            lineSources,
            layer.color ?? '#22d3ee',
            layer.visible,
          )
        })

      const cameraLayer = layers.find((layer) => layer.id === cameraLayerId)
      syncCameraMarkers(
        map,
        filteredCameras,
        cameraLayer?.visible ?? false,
        openFeedModal,
        markerRegistryRef.current,
      )

      const userMarkersLayer = layers.find((layer) => layer.id === userMarkersLayerId)
      syncUserMarkers(
        map,
        userMarkers,
        userMarkersLayer?.visible ?? false,
        (marker) =>
          centerMapOn({
            lng: marker.lng,
            lat: marker.lat,
            zoom: 12,
            label: marker.name,
          }),
        (marker) => removeUserMarker(marker.id),
        userMarkerRegistryRef.current,
      )
    }

    if (map.isStyleLoaded()) {
      applyLayers()
    }

    map.on('styledata', applyLayers)
    return () => {
      map.off('styledata', applyLayers)
    }
  }, [
    layers,
    filteredCameras,
    lineSources,
    openFeedModal,
    userMarkers,
    centerMapOn,
    removeUserMarker,
  ])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapSearchTarget) {
      return
    }

    map.flyTo({
      center: [mapSearchTarget.lng, mapSearchTarget.lat],
      zoom: mapSearchTarget.zoom ?? 9,
      duration: 1200,
      essential: true,
    })
  }, [mapSearchTarget])

  return (
    <section className="map-view" ref={mapContainerRef}>
      <div className="map-view__street-view">
        <button
          type="button"
          className={`map-view__street-view-toggle ${
            isStreetViewMode ? 'map-view__street-view-toggle--active' : ''
          }`}
          onClick={() => {
            setIsStreetViewMode((current) => !current)
            setStreetViewHint('')
          }}
        >
          {isStreetViewMode ? 'Exit Street View mode' : 'Street View mode'}
        </button>
        <p className="map-view__street-view-text">
          {isStreetViewMode
            ? 'Click map or drag the person icon, then drop to open Street View.'
            : 'Enable Street View mode to jump to street-level imagery.'}
        </p>
        {streetViewHint ? (
          <p className="map-view__street-view-text map-view__street-view-text--muted">
            {streetViewHint}
          </p>
        ) : null}
      </div>
      {pendingMarker ? (
        <form
          className="map-view__marker-form"
          onSubmit={(event) => {
            event.preventDefault()
            const name = pendingMarker.name.trim()
            if (!name) {
              return
            }
            addUserMarker({
              name,
              lng: pendingMarker.lng,
              lat: pendingMarker.lat,
            })
            setPendingMarker(null)
          }}
        >
          <label className="map-view__marker-label">
            Marker name
            <input
              className="map-view__marker-input"
              value={pendingMarker.name}
              onChange={(event) =>
                setPendingMarker((current) =>
                  current
                    ? {
                        ...current,
                        name: event.target.value,
                      }
                    : current,
                )
              }
              autoFocus
              placeholder="Enter marker name"
            />
          </label>
          <p className="map-view__marker-coords">
            {pendingMarker.lat.toFixed(6)}, {pendingMarker.lng.toFixed(6)}
          </p>
          <div className="map-view__marker-actions">
            <button
              type="button"
              className="map-view__marker-cancel"
              onClick={() => setPendingMarker(null)}
            >
              Cancel
            </button>
            <button type="submit" className="map-view__marker-save">
              Save Marker
            </button>
          </div>
        </form>
      ) : null}
    </section>
  )
}
