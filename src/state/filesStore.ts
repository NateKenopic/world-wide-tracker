import { create } from 'zustand'
import { z } from 'zod'

export type StoredFile = {
  id: string
  name: string
  size: number
  mimeType: string
  uploadedAt: string
  contentText: string | null
  contentDataUrl: string | null
  contentObjectUrl: string | null
}

export type FileDirectory = {
  id: string
  name: string
  files: StoredFile[]
}

const newId = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`

const initialDirectory: FileDirectory = {
  id: newId(),
  name: 'General',
  files: [],
}

const FILES_STORAGE_KEY = 'wwt-files-state-v1'
const MAX_PREVIEW_BYTES = 1024 * 1024
const MAX_PREVIEW_TEXT_LENGTH = 200_000
const MAX_PREVIEW_PDF_BYTES = 8 * 1024 * 1024

const isLikelyTextMime = (mimeType: string): boolean =>
  mimeType.startsWith('text/') ||
  mimeType.includes('json') ||
  mimeType.includes('xml') ||
  mimeType.includes('javascript') ||
  mimeType.includes('typescript')

const isLikelyTextName = (name: string): boolean =>
  /\.(txt|md|json|csv|xml|html?|js|jsx|ts|tsx|css|yml|yaml|log)$/i.test(name)

const readFilePreviewText = async (file: File): Promise<string | null> => {
  const hasTextHint = isLikelyTextMime(file.type) || isLikelyTextName(file.name)
  if (!hasTextHint || file.size > MAX_PREVIEW_BYTES) {
    return null
  }
  try {
    const raw = await file.text()
    return raw.slice(0, MAX_PREVIEW_TEXT_LENGTH)
  } catch {
    return null
  }
}

const readPdfPreviewDataUrl = async (file: File): Promise<string | null> => {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  if (!isPdf || file.size > MAX_PREVIEW_PDF_BYTES) {
    return null
  }
  try {
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result)
          return
        }
        reject(new Error('Failed to read PDF preview data.'))
      }
      reader.onerror = () => reject(new Error('Failed to read PDF preview data.'))
      reader.readAsDataURL(file)
    })
  } catch {
    return null
  }
}

const readPdfPreviewObjectUrl = (file: File): string | null => {
  const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
  if (!isPdf) {
    return null
  }
  try {
    return URL.createObjectURL(file)
  } catch {
    return null
  }
}

type PersistedFilesState = {
  isPanelOpen: boolean
  directories: FileDirectory[]
  activeDirectoryId: string
  selectedFileId: string | null
  notesByFileId: Record<string, string>
}

const loadPersistedState = (): PersistedFilesState | null => {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    const raw = window.localStorage.getItem(FILES_STORAGE_KEY)
    if (!raw) {
      return null
    }
    const parsed = JSON.parse(raw) as Partial<PersistedFilesState>
    if (!Array.isArray(parsed.directories) || parsed.directories.length === 0) {
      return null
    }
    const normalizedDirectories = parsed.directories.map((directory) => ({
      ...directory,
      files: directory.files.map((file) => ({
        ...file,
        contentText: typeof file.contentText === 'string' ? file.contentText : null,
        contentDataUrl: typeof file.contentDataUrl === 'string' ? file.contentDataUrl : null,
        contentObjectUrl: null,
      })),
    }))

    return {
      isPanelOpen: Boolean(parsed.isPanelOpen),
      directories: normalizedDirectories,
      activeDirectoryId:
        typeof parsed.activeDirectoryId === 'string' ? parsed.activeDirectoryId : '',
      selectedFileId:
        typeof parsed.selectedFileId === 'string' ? parsed.selectedFileId : null,
      notesByFileId:
        parsed.notesByFileId && typeof parsed.notesByFileId === 'object'
          ? parsed.notesByFileId
          : {},
    }
  } catch {
    return null
  }
}

const persistState = (state: {
  isPanelOpen: boolean
  directories: FileDirectory[]
  activeDirectoryId: string
  selectedFileId: string | null
  notesByFileId: Record<string, string>
}) => {
  if (typeof window === 'undefined') {
    return
  }
  const persistableDirectories = state.directories.map((directory) => ({
    ...directory,
    files: directory.files.map((file) => ({
      ...file,
      contentObjectUrl: null,
    })),
  }))

  const payload: PersistedFilesState = {
    isPanelOpen: state.isPanelOpen,
    directories: persistableDirectories,
    activeDirectoryId: state.activeDirectoryId,
    selectedFileId: state.selectedFileId,
    notesByFileId: state.notesByFileId,
  }
  window.localStorage.setItem(FILES_STORAGE_KEY, JSON.stringify(payload))
}

type FilesState = {
  isPanelOpen: boolean
  directories: FileDirectory[]
  activeDirectoryId: string
  selectedFileId: string | null
  notesByFileId: Record<string, string>
  newDirectoryName: string
  togglePanel: () => void
  setActiveDirectory: (id: string) => void
  setNewDirectoryName: (name: string) => void
  addDirectory: () => void
  addFilesToActiveDirectory: (files: FileList | null) => Promise<void>
  renameDirectory: (directoryId: string, nextName: string) => void
  deleteDirectory: (directoryId: string) => void
  renameFile: (directoryId: string, fileId: string, nextName: string) => void
  deleteFile: (directoryId: string, fileId: string) => void
  setSelectedFile: (fileId: string | null) => void
  setFileNote: (fileId: string, note: string) => void
  exportWorkspaceJson: () => string
  importWorkspaceJson: (jsonText: string) => { ok: true } | { ok: false; error: string }
}

const storedFileSchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(180),
  size: z.number().nonnegative().max(1024 * 1024 * 1024 * 50),
  mimeType: z.string().min(1).max(180),
  uploadedAt: z.iso.datetime(),
  contentText: z.string().nullable().optional().default(null),
  contentDataUrl: z.string().nullable().optional().default(null),
  contentObjectUrl: z.string().nullable().optional().default(null),
})

const directorySchema = z.object({
  id: z.string().min(1).max(120),
  name: z.string().min(1).max(80),
  files: z.array(storedFileSchema),
})

const workspaceExportSchema = z.object({
  version: z.literal(1),
  exportedAt: z.iso.datetime(),
  workspace: z.object({
    isPanelOpen: z.boolean(),
    directories: z.array(directorySchema).min(1),
    activeDirectoryId: z.string().min(1),
    selectedFileId: z.string().min(1).nullable().optional().default(null),
    notesByFileId: z.record(z.string(), z.string().max(4000)).optional().default({}),
  }),
})

const persisted = loadPersistedState()
const defaultState = {
  // Always start with map-focused layout on launch.
  isPanelOpen: false,
  directories: persisted?.directories ?? [initialDirectory],
  activeDirectoryId:
    persisted?.directories?.some((d) => d.id === persisted.activeDirectoryId)
      ? persisted.activeDirectoryId
      : (persisted?.directories?.[0]?.id ?? initialDirectory.id),
  selectedFileId: null,
  notesByFileId: persisted?.notesByFileId ?? {},
}

export const useFilesStore = create<FilesState>((set, get) => ({
  ...defaultState,
  newDirectoryName: '',

  togglePanel: () =>
    set((state) => {
      const next = { isPanelOpen: !state.isPanelOpen }
      persistState({
        ...state,
        ...next,
        selectedFileId: state.selectedFileId,
        notesByFileId: state.notesByFileId,
      })
      return next
    }),

  setActiveDirectory: (id) =>
    set((state) => {
      persistState({
        ...state,
        activeDirectoryId: id,
        selectedFileId: state.selectedFileId,
        notesByFileId: state.notesByFileId,
      })
      return { activeDirectoryId: id }
    }),

  setNewDirectoryName: (name) => set({ newDirectoryName: name }),

  addDirectory: () => {
    const { newDirectoryName } = get()
    const name = newDirectoryName.trim()
    if (!name) {
      return
    }

    const created: FileDirectory = {
      id: newId(),
      name: name.slice(0, 80),
      files: [],
    }

    set((state) => ({
      directories: [...state.directories, created],
      activeDirectoryId: created.id,
      newDirectoryName: '',
    }))
    persistState({
      isPanelOpen: get().isPanelOpen,
      directories: get().directories,
      activeDirectoryId: get().activeDirectoryId,
      selectedFileId: get().selectedFileId,
      notesByFileId: get().notesByFileId,
    })
  },

  addFilesToActiveDirectory: async (files) => {
    if (!files?.length) {
      return
    }

    const activeDirectoryId = get().activeDirectoryId
    const addedFiles: StoredFile[] = await Promise.all(
      Array.from(files).map(async (file) => ({
        id: newId(),
        name: file.name.slice(0, 180),
        size: file.size,
        mimeType: file.type || 'application/octet-stream',
        uploadedAt: new Date().toISOString(),
        contentText: await readFilePreviewText(file),
        contentDataUrl: await readPdfPreviewDataUrl(file),
        contentObjectUrl: readPdfPreviewObjectUrl(file),
      })),
    )

    set((state) => ({
      directories: state.directories.map((directory) =>
        directory.id === activeDirectoryId
          ? { ...directory, files: [...directory.files, ...addedFiles] }
          : directory,
      ),
      selectedFileId: state.selectedFileId ?? addedFiles[0]?.id ?? null,
    }))
    persistState({
      isPanelOpen: get().isPanelOpen,
      directories: get().directories,
      activeDirectoryId: get().activeDirectoryId,
      selectedFileId: get().selectedFileId,
      notesByFileId: get().notesByFileId,
    })
  },

  renameDirectory: (directoryId, nextName) => {
    const trimmed = nextName.trim()
    if (!trimmed) {
      return
    }
    set((state) => ({
      directories: state.directories.map((directory) =>
        directory.id === directoryId
          ? { ...directory, name: trimmed.slice(0, 80) }
          : directory,
      ),
    }))
    persistState({
      isPanelOpen: get().isPanelOpen,
      directories: get().directories,
      activeDirectoryId: get().activeDirectoryId,
      selectedFileId: get().selectedFileId,
      notesByFileId: get().notesByFileId,
    })
  },

  deleteDirectory: (directoryId) => {
    const state = get()
    if (state.directories.length <= 1) {
      return
    }
    const nextDirectories = state.directories.filter((d) => d.id !== directoryId)
    const nextActiveId =
      state.activeDirectoryId === directoryId
        ? nextDirectories[0].id
        : state.activeDirectoryId
    const allRemainingFiles = nextDirectories.flatMap((directory) => directory.files)
    const nextSelectedFileId =
      state.selectedFileId && allRemainingFiles.some((file) => file.id === state.selectedFileId)
        ? state.selectedFileId
        : (allRemainingFiles[0]?.id ?? null)
    set({
      directories: nextDirectories,
      activeDirectoryId: nextActiveId,
      selectedFileId: nextSelectedFileId,
    })
    persistState({
      isPanelOpen: get().isPanelOpen,
      directories: get().directories,
      activeDirectoryId: get().activeDirectoryId,
      selectedFileId: get().selectedFileId,
      notesByFileId: get().notesByFileId,
    })
  },

  renameFile: (directoryId, fileId, nextName) => {
    const trimmed = nextName.trim()
    if (!trimmed) {
      return
    }
    set((state) => ({
      directories: state.directories.map((directory) =>
        directory.id === directoryId
          ? {
              ...directory,
              files: directory.files.map((file) =>
                file.id === fileId ? { ...file, name: trimmed.slice(0, 180) } : file,
              ),
            }
          : directory,
      ),
    }))
    persistState({
      isPanelOpen: get().isPanelOpen,
      directories: get().directories,
      activeDirectoryId: get().activeDirectoryId,
      selectedFileId: get().selectedFileId,
      notesByFileId: get().notesByFileId,
    })
  },

  deleteFile: (directoryId, fileId) => {
    set((state) => {
      const nextDirectories = state.directories.map((directory) =>
        directory.id === directoryId
          ? {
              ...directory,
              files: directory.files.filter((file) => file.id !== fileId),
            }
          : directory,
      )
      const allFiles = nextDirectories.flatMap((directory) => directory.files)
      const nextSelectedFileId =
        state.selectedFileId === fileId ? (allFiles[0]?.id ?? null) : state.selectedFileId
      return {
        directories: nextDirectories,
        selectedFileId: nextSelectedFileId,
      }
    })
    persistState({
      isPanelOpen: get().isPanelOpen,
      directories: get().directories,
      activeDirectoryId: get().activeDirectoryId,
      selectedFileId: get().selectedFileId,
      notesByFileId: get().notesByFileId,
    })
  },

  setSelectedFile: (fileId) => {
    set({ selectedFileId: fileId })
    persistState({
      isPanelOpen: get().isPanelOpen,
      directories: get().directories,
      activeDirectoryId: get().activeDirectoryId,
      selectedFileId: get().selectedFileId,
      notesByFileId: get().notesByFileId,
    })
  },

  setFileNote: (fileId, note) => {
    set((state) => ({
      notesByFileId: {
        ...state.notesByFileId,
        [fileId]: note.slice(0, 4000),
      },
    }))
    persistState({
      isPanelOpen: get().isPanelOpen,
      directories: get().directories,
      activeDirectoryId: get().activeDirectoryId,
      selectedFileId: get().selectedFileId,
      notesByFileId: get().notesByFileId,
    })
  },

  exportWorkspaceJson: () => {
    const state = get()
    const payload = {
      version: 1 as const,
      exportedAt: new Date().toISOString(),
      workspace: {
        isPanelOpen: state.isPanelOpen,
        directories: state.directories,
        activeDirectoryId: state.activeDirectoryId,
        selectedFileId: state.selectedFileId,
        notesByFileId: state.notesByFileId,
      },
    }
    return JSON.stringify(payload, null, 2)
  },

  importWorkspaceJson: (jsonText) => {
    let parsed: unknown
    try {
      parsed = JSON.parse(jsonText)
    } catch {
      return { ok: false, error: 'Invalid JSON file.' }
    }

    const result = workspaceExportSchema.safeParse(parsed)
    if (!result.success) {
      return { ok: false, error: 'Workspace file failed validation.' }
    }

    const { workspace } = result.data
    const activeExists = workspace.directories.some(
      (directory) => directory.id === workspace.activeDirectoryId,
    )
    if (!activeExists) {
      return { ok: false, error: 'Active directory id does not exist in import.' }
    }

    set({
      isPanelOpen: workspace.isPanelOpen,
      directories: workspace.directories,
      activeDirectoryId: workspace.activeDirectoryId,
      selectedFileId:
        workspace.selectedFileId &&
        workspace.directories.some((directory) =>
          directory.files.some((file) => file.id === workspace.selectedFileId),
        )
          ? workspace.selectedFileId
          : null,
      notesByFileId: workspace.notesByFileId,
      newDirectoryName: '',
    })

    persistState({
      isPanelOpen: workspace.isPanelOpen,
      directories: workspace.directories,
      activeDirectoryId: workspace.activeDirectoryId,
      selectedFileId: get().selectedFileId,
      notesByFileId: get().notesByFileId,
    })

    return { ok: true }
  },
}))
