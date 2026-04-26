import { useEffect, useRef, useState } from 'react'
import { GlobalWorkerOptions, getDocument } from 'pdfjs-dist'
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = pdfWorkerUrl

type PdfPreviewProps = {
  src: string
}

export const PdfPreview = ({ src }: PdfPreviewProps) => {
  const pagesRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let destroyed = false
    const renderTasks: RenderTask[] = []
    let pdfDocument: PDFDocumentProxy | null = null

    const render = async () => {
      try {
        setError(null)
        pdfDocument = await getDocument(src).promise
        if (destroyed) {
          return
        }

        const pagesContainer = pagesRef.current
        if (!pagesContainer) {
          return
        }
        pagesContainer.innerHTML = ''

        for (let pageIndex = 1; pageIndex <= pdfDocument.numPages; pageIndex += 1) {
          const page: PDFPageProxy = await pdfDocument.getPage(pageIndex)
          if (destroyed) {
            return
          }
          const viewport = page.getViewport({ scale: 1.2 })
          const canvas = document.createElement('canvas')
          canvas.className = 'file-viewer__pdf-canvas'
          canvas.width = Math.floor(viewport.width)
          canvas.height = Math.floor(viewport.height)

          const context = canvas.getContext('2d')
          if (!context) {
            setError('Unable to initialize canvas context for PDF preview.')
            return
          }

          const pageWrap = document.createElement('div')
          pageWrap.className = 'file-viewer__pdf-page'
          pageWrap.appendChild(canvas)
          pagesContainer.appendChild(pageWrap)

          const renderTask = page.render({ canvas, canvasContext: context, viewport })
          renderTasks.push(renderTask)
          await renderTask.promise
        }
      } catch {
        if (!destroyed) {
          setError('Unable to render PDF preview for this file.')
        }
      }
    }

    void render()

    return () => {
      destroyed = true
      for (const task of renderTasks) {
        task.cancel()
      }
      void pdfDocument?.destroy()
    }
  }, [src])

  return (
    <div className="file-viewer__pdf-wrapper">
      <div ref={pagesRef} className="file-viewer__pdf-pages" />
      {error ? <p className="file-viewer__notes-hint">{error}</p> : null}
    </div>
  )
}
