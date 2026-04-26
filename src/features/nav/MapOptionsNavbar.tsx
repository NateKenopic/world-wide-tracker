import { useState } from 'react'
import type { FormEvent } from 'react'
import { useLayersStore, type MapStyleOption } from '../../state/layersStore'
import './MapOptionsNavbar.css'

const styleOptions: Array<{ id: MapStyleOption; label: string }> = [
  { id: 'streets', label: 'Streets' },
  { id: 'terrain', label: 'Terrain' },
  { id: 'dark', label: 'Dark' },
]

const cameraLayerIds = new Set(['camera-layer'])
const markerLayerIds = new Set(['user-markers-layer'])
const routeLayerIds = new Set([
  'shipping-routes-layer',
  'internet-lines-layer',
  'ocean-routes-layer',
])

export const MapOptionsNavbar = () => {
  const layers = useLayersStore((state) => state.layers)
  const mapStyle = useLayersStore((state) => state.mapStyle)
  const liveDataStatus = useLayersStore((state) => state.liveDataStatus)
  const cameras = useLayersStore((state) => state.cameras)
  const isNavbarOpen = useLayersStore((state) => state.isNavbarOpen)
  const cameraFilterCountry = useLayersStore((state) => state.cameraFilterCountry)
  const cameraFilterSource = useLayersStore((state) => state.cameraFilterSource)
  const cameraFilterEnvironment = useLayersStore(
    (state) => state.cameraFilterEnvironment,
  )
  const toggleLayer = useLayersStore((state) => state.toggleLayer)
  const setMapStyle = useLayersStore((state) => state.setMapStyle)
  const setCameraFilterCountry = useLayersStore((state) => state.setCameraFilterCountry)
  const setCameraFilterSource = useLayersStore((state) => state.setCameraFilterSource)
  const setCameraFilterEnvironment = useLayersStore(
    (state) => state.setCameraFilterEnvironment,
  )
  const toggleNavbar = useLayersStore((state) => state.toggleNavbar)
  const centerMapOn = useLayersStore((state) => state.centerMapOn)
  const [searchText, setSearchText] = useState('')
  const [searchStatus, setSearchStatus] = useState('')

  const cameraLayers = layers.filter((l) => cameraLayerIds.has(l.id))
  const markerLayers = layers.filter((l) => markerLayerIds.has(l.id))
  const routeLayers = layers.filter((l) => routeLayerIds.has(l.id))
  const cameraCount = cameras.length
  const uniqueCountries = ['all', ...new Set(cameras.map((camera) => camera.country))]
  const uniqueSources = [
    'all',
    ...new Set(
      cameras.map((camera) => {
        const normalized = camera.feedLabel.toLowerCase()
        if (normalized.includes('skyline')) return 'skylinewebcams'
        if (normalized.includes('youtube')) return 'youtube'
        if (normalized.includes('m3u8')) return 'm3u8'
        if (normalized.includes('rtsp')) return 'rtsp'
        if (normalized.includes('otc')) return 'opentrafficcammap'
        return camera.feedLabel.split(' ')[0].toLowerCase()
      }),
    ),
  ]
  const uniqueEnvironments = [
    'all',
    ...new Set(
      cameras
        .map((camera) => {
          const label = camera.feedLabel.toLowerCase()
          const known = [
            'traffic',
            'urban',
            'coastal',
            'marina',
            'harbor',
            'lake',
            'river',
            'landmark',
            'nature',
            'beach',
          ].find((candidate) => label.includes(candidate))
          return known ?? ''
        })
        .filter(Boolean),
    ),
  ]
  const liveStatusText =
    liveDataStatus === 'loading'
      ? `Live data: loading (${cameraCount.toLocaleString()} cams)`
      : liveDataStatus === 'loaded'
        ? `Live data: loaded (${cameraCount.toLocaleString()} cams)`
        : liveDataStatus === 'error'
          ? `Live data: fallback (${cameraCount.toLocaleString()} cams)`
          : `Live data: idle (${cameraCount.toLocaleString()} cams)`

  const onSearch = async (event: FormEvent) => {
    event.preventDefault()
    const query = searchText.trim()
    if (!query) {
      setSearchStatus('Enter a place to search.')
      return
    }

    setSearchStatus('Searching...')
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`,
        {
          headers: {
            Accept: 'application/json',
          },
        },
      )
      if (!response.ok) {
        throw new Error(`Search failed: ${response.status}`)
      }
      const results = (await response.json()) as Array<{
        lat: string
        lon: string
        display_name: string
      }>

      if (!results.length) {
        setSearchStatus('No places found.')
        return
      }

      const first = results[0]
      centerMapOn({
        lat: Number(first.lat),
        lng: Number(first.lon),
        zoom: 9,
        label: first.display_name,
      })
      setSearchStatus(`Moved to: ${first.display_name}`)
    } catch {
      setSearchStatus('Search failed. Check network and try again.')
    }
  }

  return (
    <header
      className={`map-options-navbar ${isNavbarOpen ? 'map-options-navbar--open' : 'map-options-navbar--collapsed'}`}
    >
      <div className="map-options-navbar__top-row">
        <div className="map-options-navbar__heading-wrap">
          <h1 className="map-options-navbar__title">Map Options</h1>
          <span
            className={`map-options-navbar__live-status map-options-navbar__live-status--${liveDataStatus}`}
          >
            {liveStatusText}
          </span>
        </div>
        <button
          type="button"
          className="map-options-navbar__toggle"
          onClick={toggleNavbar}
          aria-expanded={isNavbarOpen}
          aria-label={isNavbarOpen ? 'Collapse map options' : 'Expand map options'}
        >
          <span className="map-options-navbar__toggle-icon" aria-hidden />
        </button>
      </div>

      <div className="map-options-navbar__controls">
        <form className="map-options-navbar__field map-options-navbar__search" onSubmit={onSearch}>
          <span className="map-options-navbar__label">Search place</span>
          <div className="map-options-navbar__search-row">
            <input
              className="map-options-navbar__input"
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Address, city, or country"
            />
            <button type="submit" className="map-options-navbar__search-btn">
              Go
            </button>
          </div>
          {searchStatus ? (
            <span className="map-options-navbar__status">{searchStatus}</span>
          ) : null}
        </form>

        <label className="map-options-navbar__field">
          <span className="map-options-navbar__label">Map style</span>
          <select
            className="map-options-navbar__select"
            value={mapStyle}
            onChange={(e) => setMapStyle(e.target.value as MapStyleOption)}
            aria-label="Map style"
          >
            {styleOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>

        <label className="map-options-navbar__field">
          <span className="map-options-navbar__label">Camera country</span>
          <select
            className="map-options-navbar__select"
            value={cameraFilterCountry}
            onChange={(e) => setCameraFilterCountry(e.target.value)}
          >
            {uniqueCountries.map((country) => (
              <option key={country} value={country}>
                {country === 'all' ? 'All countries' : country}
              </option>
            ))}
          </select>
        </label>

        <label className="map-options-navbar__field">
          <span className="map-options-navbar__label">Camera source</span>
          <select
            className="map-options-navbar__select"
            value={cameraFilterSource}
            onChange={(e) => setCameraFilterSource(e.target.value)}
          >
            {uniqueSources.map((source) => (
              <option key={source} value={source}>
                {source === 'all' ? 'All sources' : source}
              </option>
            ))}
          </select>
        </label>

        <label className="map-options-navbar__field">
          <span className="map-options-navbar__label">Camera environment</span>
          <select
            className="map-options-navbar__select"
            value={cameraFilterEnvironment}
            onChange={(e) => setCameraFilterEnvironment(e.target.value)}
          >
            {uniqueEnvironments.map((environment) => (
              <option key={environment} value={environment}>
                {environment === 'all' ? 'All environments' : environment}
              </option>
            ))}
          </select>
        </label>

        <div className="map-options-navbar__field map-options-navbar__layers">
          <span className="map-options-navbar__label">Layers</span>
          <details className="map-options-navbar__details">
            <summary className="map-options-navbar__summary">
              Choose layers…
            </summary>
            <div className="map-options-navbar__dropdown">
              <div className="map-options-navbar__group">
                <div className="map-options-navbar__group-title">Cameras</div>
                <ul className="map-options-navbar__checkbox-list">
                  {cameraLayers.map((layer) => (
                    <li key={layer.id}>
                      <label className="map-options-navbar__check">
                        <input
                          type="checkbox"
                          checked={layer.visible}
                          onChange={() => toggleLayer(layer.id)}
                        />
                        <span>{layer.name}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="map-options-navbar__group">
                <div className="map-options-navbar__group-title">Markers</div>
                <ul className="map-options-navbar__checkbox-list">
                  {markerLayers.map((layer) => (
                    <li key={layer.id}>
                      <label className="map-options-navbar__check">
                        <input
                          type="checkbox"
                          checked={layer.visible}
                          onChange={() => toggleLayer(layer.id)}
                        />
                        <span>{layer.name}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="map-options-navbar__group">
                <div className="map-options-navbar__group-title">Routes</div>
                <ul className="map-options-navbar__checkbox-list">
                  {routeLayers.map((layer) => (
                    <li key={layer.id}>
                      <label className="map-options-navbar__check">
                        <input
                          type="checkbox"
                          checked={layer.visible}
                          onChange={() => toggleLayer(layer.id)}
                        />
                        <span>{layer.name}</span>
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </details>
        </div>
      </div>
    </header>
  )
}
