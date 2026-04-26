import { useMemo, useRef, useState } from 'react'
import { useFilesStore } from '../../state/filesStore'
import './FilePanel.css'

const FILE_PANEL_MIN_WIDTH = 260
const FILE_PANEL_MAX_WIDTH = 640

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) {
    return `${bytes} B`
  }
  const kb = bytes / 1024
  if (kb < 1024) {
    return `${kb.toFixed(1)} KB`
  }
  return `${(kb / 1024).toFixed(1)} MB`
}

export const FilePanel = () => {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const workspaceImportInputRef = useRef<HTMLInputElement>(null)
  const [panelWidth, setPanelWidth] = useState(320)
  const [directoryRenameDraft, setDirectoryRenameDraft] = useState('')
  const [editingFileId, setEditingFileId] = useState<string | null>(null)
  const [fileRenameDraft, setFileRenameDraft] = useState('')
  const [workspaceImportError, setWorkspaceImportError] = useState<string | null>(null)

  const isPanelOpen = useFilesStore((state) => state.isPanelOpen)
  const directories = useFilesStore((state) => state.directories)
  const activeDirectoryId = useFilesStore((state) => state.activeDirectoryId)
  const selectedFileId = useFilesStore((state) => state.selectedFileId)
  const newDirectoryName = useFilesStore((state) => state.newDirectoryName)
  const togglePanel = useFilesStore((state) => state.togglePanel)
  const setActiveDirectory = useFilesStore((state) => state.setActiveDirectory)
  const setNewDirectoryName = useFilesStore((state) => state.setNewDirectoryName)
  const addDirectory = useFilesStore((state) => state.addDirectory)
  const renameDirectory = useFilesStore((state) => state.renameDirectory)
  const deleteDirectory = useFilesStore((state) => state.deleteDirectory)
  const renameFile = useFilesStore((state) => state.renameFile)
  const deleteFile = useFilesStore((state) => state.deleteFile)
  const setSelectedFile = useFilesStore((state) => state.setSelectedFile)
  const addFilesToActiveDirectory = useFilesStore(
    (state) => state.addFilesToActiveDirectory,
  )
  const exportWorkspaceJson = useFilesStore((state) => state.exportWorkspaceJson)
  const importWorkspaceJson = useFilesStore((state) => state.importWorkspaceJson)

  const activeDirectory = useMemo(
    () =>
      directories.find((directory) => directory.id === activeDirectoryId) ??
      directories[0] ??
      null,
    [directories, activeDirectoryId],
  )

  const startResize = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!isPanelOpen) {
      return
    }
    event.preventDefault()

    const previousCursor = document.body.style.cursor
    const previousUserSelect = document.body.style.userSelect
    document.body.style.cursor = 'ew-resize'
    document.body.style.userSelect = 'none'

    const onMouseMove = (moveEvent: MouseEvent) => {
      const maxWidth = Math.min(FILE_PANEL_MAX_WIDTH, Math.floor(window.innerWidth * 0.55))
      const next = Math.max(FILE_PANEL_MIN_WIDTH, Math.min(maxWidth, moveEvent.clientX))
      setPanelWidth(next)
    }

    const onMouseUp = () => {
      document.body.style.cursor = previousCursor
      document.body.style.userSelect = previousUserSelect
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }

    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
  }

  return (
    <aside
      className={`file-panel ${isPanelOpen ? 'file-panel--open' : 'file-panel--collapsed'}`}
      aria-label="File and directory manager"
      style={
        isPanelOpen
          ? { width: panelWidth, minWidth: panelWidth, maxWidth: panelWidth }
          : undefined
      }
    >
      <button
        type="button"
        className="file-panel__toggle"
        onClick={togglePanel}
        aria-expanded={isPanelOpen}
        aria-label={isPanelOpen ? 'Collapse file panel' : 'Expand file panel'}
      >
        <span className="file-panel__toggle-icon" aria-hidden />
      </button>
      {isPanelOpen ? (
        <div
          className="file-panel__resize-handle"
          onMouseDown={startResize}
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize file panel"
        />
      ) : null}

      <div className="file-panel__inner">
        <header className="file-panel__header">
          <h2>Files</h2>
          <p>Directories and uploads</p>
        </header>

        <section className="file-panel__backup" aria-label="Workspace backup">
          <span className="file-panel__label">Workspace</span>
          <div className="file-panel__backup-row">
            <button
              type="button"
              className="file-panel__button"
              onClick={() => {
                setWorkspaceImportError(null)
                const json = exportWorkspaceJson()
                const blob = new Blob([json], { type: 'application/json' })
                const url = URL.createObjectURL(blob)
                const anchor = document.createElement('a')
                const stamp = new Date().toISOString().replaceAll(':', '-').slice(0, 19)
                anchor.href = url
                anchor.download = `wwt-files-workspace-${stamp}.json`
                anchor.click()
                URL.revokeObjectURL(url)
              }}
            >
              Export JSON
            </button>
            <button
              type="button"
              className="file-panel__button"
              onClick={() => {
                setWorkspaceImportError(null)
                workspaceImportInputRef.current?.click()
              }}
            >
              Import JSON…
            </button>
            <input
              ref={workspaceImportInputRef}
              type="file"
              accept="application/json,.json"
              className="file-panel__hidden-input"
              onChange={(event) => {
                const file = event.target.files?.[0]
                event.target.value = ''
                if (!file) {
                  return
                }
                const reader = new FileReader()
                reader.onload = () => {
                  const text =
                    typeof reader.result === 'string' ? reader.result : ''
                  const result = importWorkspaceJson(text)
                  if (result.ok) {
                    setWorkspaceImportError(null)
                    setDirectoryRenameDraft('')
                    setEditingFileId(null)
                    setFileRenameDraft('')
                    return
                  }
                  setWorkspaceImportError(result.error)
                }
                reader.onerror = () => {
                  setWorkspaceImportError('Could not read the selected file.')
                }
                reader.readAsText(file)
              }}
            />
          </div>
          <p className="file-panel__backup-hint">
            Import replaces your current workspace (directories and file metadata).
          </p>
          {workspaceImportError ? (
            <p className="file-panel__backup-error" role="alert">
              {workspaceImportError}
            </p>
          ) : null}
        </section>

        <section className="file-panel__create-dir">
          <label className="file-panel__label" htmlFor="new-directory-name">
            New directory
          </label>
          <div className="file-panel__dir-row">
            <input
              id="new-directory-name"
              value={newDirectoryName}
              className="file-panel__input"
              onChange={(event) => setNewDirectoryName(event.target.value)}
              placeholder="Directory name"
            />
            <button type="button" className="file-panel__button" onClick={addDirectory}>
              Add
            </button>
          </div>
        </section>

        <section className="file-panel__directories">
          <label className="file-panel__label" htmlFor="directory-select">
            Directory
          </label>
          <select
            id="directory-select"
            className="file-panel__select"
            value={activeDirectory?.id ?? ''}
            onChange={(event) => setActiveDirectory(event.target.value)}
          >
            {directories.map((directory) => (
              <option key={directory.id} value={directory.id}>
                {directory.name}
              </option>
            ))}
          </select>
          <div className="file-panel__dir-row file-panel__dir-actions">
            <input
              className="file-panel__input"
              value={directoryRenameDraft}
              onChange={(event) => setDirectoryRenameDraft(event.target.value)}
              placeholder="Rename selected directory"
            />
            <button
              type="button"
              className="file-panel__button"
              onClick={() => {
                if (!activeDirectory) {
                  return
                }
                renameDirectory(activeDirectory.id, directoryRenameDraft)
                setDirectoryRenameDraft('')
              }}
            >
              Rename
            </button>
            <button
              type="button"
              className="file-panel__button file-panel__button--danger"
              onClick={() => {
                if (!activeDirectory) {
                  return
                }
                deleteDirectory(activeDirectory.id)
                setDirectoryRenameDraft('')
              }}
              disabled={directories.length <= 1}
            >
              Delete
            </button>
          </div>
        </section>

        <section className="file-panel__uploads">
          <div className="file-panel__uploads-head">
            <span className="file-panel__label">Files</span>
            <button
              type="button"
              className="file-panel__button"
              onClick={() => fileInputRef.current?.click()}
            >
              Upload
            </button>
            <input
              ref={fileInputRef}
              type="file"
              className="file-panel__hidden-input"
              multiple
              onChange={(event) => {
                addFilesToActiveDirectory(event.target.files)
                event.target.value = ''
              }}
            />
          </div>
          <ul className="file-panel__file-list">
            {activeDirectory?.files.length ? (
              activeDirectory.files.map((file) => (
                <li
                  key={file.id}
                  className={`file-panel__file-item ${
                    selectedFileId === file.id ? 'file-panel__file-item--selected' : ''
                  }`}
                >
                  <div className="file-panel__file-main">
                    {editingFileId === file.id ? (
                      <input
                        className="file-panel__input file-panel__file-rename-input"
                        value={fileRenameDraft}
                        onChange={(event) => setFileRenameDraft(event.target.value)}
                        autoFocus
                      />
                    ) : (
                      <button
                        type="button"
                        className="file-panel__file-name"
                        onClick={() => setSelectedFile(file.id)}
                      >
                        {file.name}
                      </button>
                    )}
                    <span className="file-panel__file-meta">{formatBytes(file.size)}</span>
                  </div>
                  <div className="file-panel__file-actions">
                    {editingFileId === file.id ? (
                      <>
                        <button
                          type="button"
                          className="file-panel__button"
                          onClick={() => {
                            if (!activeDirectory) {
                              return
                            }
                            renameFile(activeDirectory.id, file.id, fileRenameDraft)
                            setEditingFileId(null)
                            setFileRenameDraft('')
                          }}
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="file-panel__button"
                          onClick={() => {
                            setEditingFileId(null)
                            setFileRenameDraft('')
                          }}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="file-panel__button"
                          onClick={() => {
                            setEditingFileId(file.id)
                            setFileRenameDraft(file.name)
                          }}
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          className="file-panel__button file-panel__button--danger"
                          onClick={() => {
                            if (!activeDirectory) {
                              return
                            }
                            deleteFile(activeDirectory.id, file.id)
                          }}
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </li>
              ))
            ) : (
              <li className="file-panel__empty">No files in this directory yet.</li>
            )}
          </ul>
        </section>
      </div>
    </aside>
  )
}
