import camerasRaw from './layers/cameras.json'
import internetLinesRaw from './layers/internet-lines.json'
import layersRaw from './layers/layers.json'
import oceanRoutesRaw from './layers/ocean-routes.json'
import shippingRoutesRaw from './layers/shipping-routes.json'
import {
  cameraSchema,
  layerCollectionSchema,
  lineCollectionSchema,
  type Camera,
  type LineCollection,
  type MapLayer,
} from './schemas'

const cameras = cameraSchema.array().parse(camerasRaw)
const layers = layerCollectionSchema.parse(layersRaw)
const shippingRoutes = lineCollectionSchema.parse(shippingRoutesRaw)
const internetLines = lineCollectionSchema.parse(internetLinesRaw)
const oceanRoutes = lineCollectionSchema.parse(oceanRoutesRaw)

export type LayerDataKey = 'shippingRoutes' | 'internetLines' | 'oceanRoutes'

export const seedData: {
  layers: MapLayer[]
  cameras: Camera[]
  lineSources: Record<LayerDataKey, LineCollection>
} = {
  layers,
  cameras,
  lineSources: {
    shippingRoutes,
    internetLines,
    oceanRoutes,
  },
}
