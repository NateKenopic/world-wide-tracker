import type { Camera, LineCollection } from './schemas'

type ShippingLaneFeature = {
  type: 'Feature'
  properties?: { Type?: string; Name?: string; name?: string }
  geometry?: {
    type?: 'LineString' | 'MultiLineString'
    coordinates?: number[][] | number[][][]
  }
}

type GeoJsonFeatureCollection = {
  type: 'FeatureCollection'
  features?: ShippingLaneFeature[]
}

type OpenTrafficCamMap = Record<string, Record<string, Array<Record<string, unknown>>>>
type StreamFeatureCollection = {
  type: 'FeatureCollection'
  features?: Array<{
    type?: string
    geometry?: {
      type?: string
      coordinates?: number[]
    }
    properties?: {
      name?: string
      display_name?: string
      url?: string
      country_code?: string
      environment?: string
      source_family?: string
      scene_type?: string
    }
  }>
}

export type LiveDataPayload = {
  cameras: Camera[]
  shippingRoutes: LineCollection
  oceanRoutes: LineCollection
  internetLines: LineCollection
}

const SHIPPING_LANES_URL =
  'https://raw.githubusercontent.com/newzealandpaul/Shipping-Lanes/main/data/Shipping_Lanes_v1.geojson'
const INTERNET_LINES_URL =
  'https://raw.githubusercontent.com/lifewinning/submarine-cable-taps/master/data/submarine_cables.geojson'
const CAMERAS_URL =
  'https://raw.githubusercontent.com/AidanWelch/OpenTrafficCamMap/master/cameras/USA.json'
const GLOBAL_STREAMS_URL =
  'https://raw.githubusercontent.com/willytop8/Live-Environment-Streams/main/streams.geojson'
const LIVE_STREAMS_URLS = [
  'https://raw.githubusercontent.com/willytop8/Live-Environment-Streams/main/data/US.json',
  'https://raw.githubusercontent.com/willytop8/Live-Environment-Streams/main/data/CA.json',
  'https://raw.githubusercontent.com/willytop8/Live-Environment-Streams/main/data/GB.json',
  'https://raw.githubusercontent.com/willytop8/Live-Environment-Streams/main/data/DE.json',
  'https://raw.githubusercontent.com/willytop8/Live-Environment-Streams/main/data/JP.json',
]

const MAX_CAMERAS = 15000
const MAX_INTERNET_LINES = 1200
const SAFE_URL_SCHEMES = new Set(['http:', 'https:', 'rtsp:', 'rtmp:'])

const fetchJsonWithTimeout = async <T>(url: string, timeoutMs = 15000): Promise<T> => {
  const controller = new AbortController()
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
    if (!response.ok) {
      throw new Error(`Failed request: ${response.status} for ${url}`)
    }
    return (await response.json()) as T
  } finally {
    window.clearTimeout(timeoutId)
  }
}

const normalizeRouteFeatures = (
  collection: GeoJsonFeatureCollection,
  classify: (feature: ShippingLaneFeature) => boolean,
  idPrefix: string,
): LineCollection => {
  const toValidPairs = (coords: number[][]): [number, number][] =>
    coords
      .filter(
        (pair): pair is [number, number] =>
          Array.isArray(pair) &&
          pair.length >= 2 &&
          Number.isFinite(pair[0]) &&
          Number.isFinite(pair[1]),
      )
      .map((pair) => [pair[0], pair[1]])

  const features = (collection.features ?? []).flatMap((feature, featureIndex) => {
    if (!classify(feature)) {
      return []
    }

    const geometryType = feature.geometry?.type
    const rawCoords = feature.geometry?.coordinates
    if (!geometryType || !rawCoords) {
      return []
    }

    const name =
      feature.properties?.name ??
      feature.properties?.Name ??
      `${idPrefix.replace('-', ' ')} ${featureIndex + 1}`

    if (geometryType === 'LineString') {
      const points = toValidPairs(rawCoords as number[][])
      if (points.length < 2) {
        return []
      }
      return [
        {
          type: 'Feature' as const,
          properties: {
            id: `${idPrefix}-${featureIndex}`,
            name,
          },
          geometry: {
            type: 'LineString' as const,
            coordinates: points,
          },
        },
      ]
    }

    return (rawCoords as number[][][])
      .map((segment, segmentIndex) => {
        const points = toValidPairs(segment)
        if (points.length < 2) {
          return null
        }
        return {
          type: 'Feature' as const,
          properties: {
            id: `${idPrefix}-${featureIndex}-${segmentIndex}`,
            name: `${name} (${segmentIndex + 1})`,
          },
          geometry: {
            type: 'LineString' as const,
            coordinates: points,
          },
        }
      })
      .filter((feature): feature is NonNullable<typeof feature> => feature !== null)
  })

  return {
    type: 'FeatureCollection',
    features,
  }
}

const normalizeCameras = (data: OpenTrafficCamMap): Camera[] => {
  const cameras: Camera[] = []

  Object.entries(data).forEach(([state, byCity]) => {
    Object.entries(byCity).forEach(([city, entries]) => {
      entries.forEach((entry, index) => {
        if (cameras.length >= MAX_CAMERAS) {
          return
        }

        const latitude = Number(entry.latitude)
        const longitude = Number(entry.longitude)
        const rawUrl = String(entry.url ?? '')
        if (
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          latitude < -90 ||
          latitude > 90 ||
          longitude < -180 ||
          longitude > 180 ||
          !isSafeUrl(rawUrl)
        ) {
          return
        }

        const description = sanitizeLabel(String(entry.description ?? `Camera ${index + 1}`))
        const format = String(entry.format ?? 'unknown')

        cameras.push({
          id: `otc-${state}-${city}-${index}`.replace(/\s+/g, '-').toLowerCase(),
          name: description,
          country: 'United States',
          region: `${city}, ${state}`,
          status: 'active',
          coordinates: [longitude, latitude],
          feedLabel: sanitizeLabel(format),
          notes: rawUrl,
        })
      })
    })
  })

  return cameras
}

const isSafeUrl = (value: string): boolean => {
  if (!value) {
    return false
  }
  try {
    const parsed = new URL(value)
    return SAFE_URL_SCHEMES.has(parsed.protocol)
  } catch {
    return false
  }
}

const sanitizeLabel = (value: string, fallback = 'Unknown Camera'): string => {
  const cleaned = value
    .split('')
    .filter((char) => {
      const code = char.charCodeAt(0)
      return code >= 32 && code !== 127
    })
    .join('')
  const trimmed = cleaned.trim()
  if (!trimmed) {
    return fallback
  }
  return trimmed.slice(0, 140)
}

const normalizeStreamDataset = (
  collection: StreamFeatureCollection,
  sourceKey: string,
): Camera[] => {
  const cameras: Camera[] = []

  ;(collection.features ?? []).forEach((feature, index) => {
    if (cameras.length >= MAX_CAMERAS) {
      return
    }
    const coordinates = feature.geometry?.coordinates
    if (!coordinates || coordinates.length < 2) {
      return
    }
    const longitude = Number(coordinates[0])
    const latitude = Number(coordinates[1])
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < -90 ||
      latitude > 90 ||
      longitude < -180 ||
      longitude > 180
    ) {
      return
    }

    const props = feature.properties
    const rawUrl = String(props?.url ?? '')
    if (!isSafeUrl(rawUrl)) {
      return
    }

    const countryCode = sanitizeLabel(String(props?.country_code ?? 'Unknown'), 'Unknown')
    const displayName = sanitizeLabel(String(props?.display_name ?? props?.name ?? ''), 'Camera')
    const environment = sanitizeLabel(String(props?.environment ?? 'unknown'), 'unknown')
    const sourceFamily = sanitizeLabel(String(props?.source_family ?? sourceKey), sourceKey)

    cameras.push({
      id: `les-${sourceKey}-${index}`,
      name: sanitizeLabel(String(props?.name ?? displayName), 'Camera'),
      country: countryCode,
      region: displayName,
      status: 'active',
      coordinates: [longitude, latitude],
      feedLabel: `${sourceFamily} (${environment})`,
      notes: rawUrl,
    })
  })

  return cameras
}

const dedupeCameras = (items: Camera[]): Camera[] => {
  const seen = new Set<string>()
  const deduped: Camera[] = []
  for (const camera of items) {
    const key = `${camera.name.toLowerCase()}|${camera.coordinates[0].toFixed(5)}|${camera.coordinates[1].toFixed(5)}`
    if (seen.has(key)) {
      continue
    }
    seen.add(key)
    deduped.push(camera)
    if (deduped.length >= MAX_CAMERAS) {
      break
    }
  }
  return deduped
}

export const fetchLiveData = async (): Promise<LiveDataPayload> => {
  const [shippingRaw, internetRaw, camerasRaw, globalStreamsRaw] = await Promise.all([
    fetchJsonWithTimeout<GeoJsonFeatureCollection>(SHIPPING_LANES_URL),
    fetchJsonWithTimeout<GeoJsonFeatureCollection>(INTERNET_LINES_URL),
    fetchJsonWithTimeout<OpenTrafficCamMap>(CAMERAS_URL),
    fetchJsonWithTimeout<StreamFeatureCollection>(GLOBAL_STREAMS_URL, 30000).catch(
      () => null,
    ),
  ])

  const shippingRoutes = normalizeRouteFeatures(
    shippingRaw,
    (feature) => (feature.properties?.Type ?? '').toLowerCase() === 'major',
    'shipping',
  )

  const oceanRoutes = normalizeRouteFeatures(
    shippingRaw,
    (feature) => (feature.properties?.Type ?? '').toLowerCase() !== 'major',
    'ocean',
  )

  const internetLinesAll = normalizeRouteFeatures(
    internetRaw,
    () => true,
    'internet',
  )

  const streamCameras: Camera[] = globalStreamsRaw
    ? normalizeStreamDataset(globalStreamsRaw, 'global-streams')
    : (
        await Promise.all(
          LIVE_STREAMS_URLS.map(async (url) => {
            try {
              return await fetchJsonWithTimeout<StreamFeatureCollection>(url, 20000)
            } catch {
              return null
            }
          }),
        )
      ).flatMap((source, index) =>
        source ? normalizeStreamDataset(source, `stream-${index}`) : [],
      )
  const combinedCameras = dedupeCameras([...normalizeCameras(camerasRaw), ...streamCameras])

  return {
    cameras: combinedCameras,
    shippingRoutes,
    oceanRoutes,
    internetLines: {
      type: 'FeatureCollection',
      features: internetLinesAll.features.slice(0, MAX_INTERNET_LINES),
    },
  }
}
