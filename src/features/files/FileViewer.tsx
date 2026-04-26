import { useFilesStore } from '../../state/filesStore'
import { PdfPreview } from './PdfPreview'
import './FileViewer.css'

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(1)} KB`
  return `${(kb / 1024).toFixed(1)} MB`
}

export const FileViewer = () => {
  const directories = useFilesStore((state) => state.directories)
  const selectedFileId = useFilesStore((state) => state.selectedFileId)
  const notesByFileId = useFilesStore((state) => state.notesByFileId)
  const setFileNote = useFilesStore((state) => state.setFileNote)
  const setSelectedFile = useFilesStore((state) => state.setSelectedFile)

  const selected = (() => {
    for (const directory of directories) {
      const file = directory.files.find((candidate) => candidate.id === selectedFileId)
      if (file) {
        return { directory, file }
      }
    }
    return null
  })()

  if (!selected) {
    return (
      <section className="file-viewer" aria-label="Custom file view">
        <div className="file-viewer__empty">
          <h2>Custom file view</h2>
          <p>Select a file in the left panel to view details and add contextual notes.</p>
        </div>
      </section>
    )
  }

  const noteValue = notesByFileId[selected.file.id] ?? ''

  return (
    <section className="file-viewer" aria-label="Custom file view">
      <header className="file-viewer__header">
        <div>
          <h2>{selected.file.name}</h2>
          <p>Directory: {selected.directory.name}</p>
        </div>
        <button
          type="button"
          className="file-viewer__clear-button"
          onClick={() => setSelectedFile(null)}
        >
          Clear selection
        </button>
      </header>

      <div className="file-viewer__meta-grid">
        <article className="file-viewer__meta-card">
          <span className="file-viewer__meta-label">Size</span>
          <strong>{formatBytes(selected.file.size)}</strong>
        </article>
        <article className="file-viewer__meta-card">
          <span className="file-viewer__meta-label">Type</span>
          <strong>{selected.file.mimeType}</strong>
        </article>
        <article className="file-viewer__meta-card">
          <span className="file-viewer__meta-label">Uploaded</span>
          <strong>{new Date(selected.file.uploadedAt).toLocaleString()}</strong>
        </article>
      </div>

      <label className="file-viewer__notes-label" htmlFor="contextual-notes">
        File preview
      </label>
      {selected.file.contentObjectUrl || selected.file.contentDataUrl ? (
        <PdfPreview src={selected.file.contentObjectUrl ?? selected.file.contentDataUrl ?? ''} />
      ) : selected.file.contentText ? (
        <pre className="file-viewer__content-preview">{selected.file.contentText}</pre>
      ) : (
        <p className="file-viewer__notes-hint">
          Preview unavailable for this file type or file size.
        </p>
      )}

      <label className="file-viewer__notes-label" htmlFor="contextual-notes">
        Contextual notes
      </label>
      <textarea
        id="contextual-notes"
        className="file-viewer__notes-input"
        value={noteValue}
        onChange={(event) => setFileNote(selected.file.id, event.target.value)}
        placeholder="Add file-specific notes, tags, ideas, or follow-up context here."
      />
      <p className="file-viewer__notes-hint">Notes are saved locally with your workspace.</p>
    </section>
  )
}
