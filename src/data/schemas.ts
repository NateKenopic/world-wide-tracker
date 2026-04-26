import { z } from 'zod'

const coordinatesSchema = z.tuple([z.number(), z.number()])

export const mapLayerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  visible: z.boolean(),
  type: z.enum(['markers', 'line']),
  source: z.string().min(1),
  color: z.string().min(1).optional(),
})

export const cameraSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  country: z.string().min(1),
  region: z.string().min(1),
  status: z.enum(['active', 'offline', 'maintenance']),
  coordinates: coordinatesSchema,
  feedLabel: z.string().min(1),
  notes: z.string().min(1),
})

const lineFeatureSchema = z.object({
  type: z.literal('Feature'),
  properties: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
  }),
  geometry: z.object({
    type: z.literal('LineString'),
    coordinates: z.array(coordinatesSchema).min(2),
  }),
})

export const lineCollectionSchema = z.object({
  type: z.literal('FeatureCollection'),
  features: z.array(lineFeatureSchema),
})

export const layerCollectionSchema = z.array(mapLayerSchema).min(4)

export type MapLayer = z.infer<typeof mapLayerSchema>
export type Camera = z.infer<typeof cameraSchema>
export type LineCollection = z.infer<typeof lineCollectionSchema>
