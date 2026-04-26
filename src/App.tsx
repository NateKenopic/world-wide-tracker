import './App.css'
import { ChatPanel } from './features/chat/ChatPanel'
import { FeedModalStub } from './features/feeds/FeedModalStub'
import { FilePanel } from './features/files/FilePanel'
import { FileViewer } from './features/files/FileViewer'
import { MapView } from './features/map/MapView'
import { MapOptionsNavbar } from './features/nav/MapOptionsNavbar'
import { useFilesStore } from './state/filesStore'
import { useLayersStore } from './state/layersStore'

function App() {
  const activeCamera = useLayersStore((state) => state.activeCamera)
  const isFeedModalOpen = useLayersStore((state) => state.isFeedModalOpen)
  const closeFeedModal = useLayersStore((state) => state.closeFeedModal)
  const selectedFileId = useFilesStore((state) => state.selectedFileId)

  return (
    <div className="app-shell">
      <MapOptionsNavbar />
      <div className="app-main">
        <FilePanel />
        <div className="app-map-area">
          {selectedFileId ? <FileViewer /> : <MapView />}
        </div>
        <ChatPanel />
      </div>
      <FeedModalStub
        open={isFeedModalOpen}
        camera={activeCamera}
        onClose={closeFeedModal}
      />
    </div>
  )
}

export default App
