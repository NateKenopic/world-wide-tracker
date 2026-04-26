import { useCallback, useRef, useState } from 'react'
import { useChatStore } from '../../state/chatStore'
import './ChatPanel.css'

const CHAT_PANEL_MIN_WIDTH = 280
const CHAT_PANEL_MAX_WIDTH = 700

export const ChatPanel = () => {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [panelWidth, setPanelWidth] = useState(380)

  const chats = useChatStore((s) => s.chats)
  const activeChatId = useChatStore((s) => s.activeChatId)
  const draft = useChatStore((s) => s.draft)
  const pendingAttachments = useChatStore((s) => s.pendingAttachments)
  const isPanelOpen = useChatStore((s) => s.isPanelOpen)
  const addChat = useChatStore((s) => s.addChat)
  const setActiveChat = useChatStore((s) => s.setActiveChat)
  const setDraft = useChatStore((s) => s.setDraft)
  const addPendingFiles = useChatStore((s) => s.addPendingFiles)
  const sendMessage = useChatStore((s) => s.sendMessage)
  const togglePanel = useChatStore((s) => s.togglePanel)

  const activeChat =
    chats.find((c) => c.id === activeChatId) ?? chats[0] ?? null

  const onPickFiles = useCallback(() => fileInputRef.current?.click(), [])

  const onFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      addPendingFiles(e.target.files)
      e.target.value = ''
    },
    [addPendingFiles],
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
      const maxWidth = Math.min(CHAT_PANEL_MAX_WIDTH, Math.floor(window.innerWidth * 0.6))
      const calculated = window.innerWidth - moveEvent.clientX
      const next = Math.max(CHAT_PANEL_MIN_WIDTH, Math.min(maxWidth, calculated))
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
      className={`chat-panel ${isPanelOpen ? 'chat-panel--open' : 'chat-panel--collapsed'}`}
      aria-label="Chat assistant"
      style={
        isPanelOpen
          ? { width: panelWidth, minWidth: panelWidth, maxWidth: panelWidth }
          : undefined
      }
    >
      <button
        type="button"
        className="chat-panel__toggle"
        onClick={togglePanel}
        aria-expanded={isPanelOpen}
        aria-label={isPanelOpen ? 'Collapse chat' : 'Expand chat'}
      >
        <span className="chat-panel__toggle-icon" aria-hidden />
      </button>
      {isPanelOpen ? (
        <div
          className="chat-panel__resize-handle"
          onMouseDown={startResize}
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize chat panel"
        />
      ) : null}

      <div className="chat-panel__inner">
        <div className="chat-panel__header">
          <div className="chat-panel__tabs-wrap">
            <div className="chat-panel__tabs" role="tablist">
              {chats.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={c.id === activeChat?.id}
                  className={`chat-panel__tab ${c.id === activeChat?.id ? 'chat-panel__tab--active' : ''}`}
                  onClick={() => setActiveChat(c.id)}
                >
                  {c.title}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="chat-panel__new-chat"
              onClick={addChat}
            >
              + New chat
            </button>
          </div>
        </div>

        <div className="chat-panel__messages" role="log">
          {activeChat?.messages.length === 0 ? (
            <p className="chat-panel__empty">Start a conversation…</p>
          ) : (
            activeChat?.messages.map((m) => (
              <div
                key={m.id}
                className={`chat-panel__msg chat-panel__msg--${m.role}`}
              >
                <div className="chat-panel__msg-role">
                  {m.role === 'user' ? 'You' : 'Assistant'}
                </div>
                <div className="chat-panel__msg-text">{m.text}</div>
                {m.attachmentNames.length > 0 ? (
                  <ul className="chat-panel__attachments">
                    {m.attachmentNames.map((name) => (
                      <li key={name}>{name}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ))
          )}
        </div>

        <div className="chat-panel__composer">
          {pendingAttachments.length > 0 ? (
            <div className="chat-panel__pending">
              {pendingAttachments.map((n) => (
                <span key={n} className="chat-panel__pending-chip">
                  {n}
                </span>
              ))}
            </div>
          ) : null}
          <div className="chat-panel__input-row">
            <textarea
              className="chat-panel__input"
              placeholder="Message…"
              rows={3}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  sendMessage()
                }
              }}
            />
            <div className="chat-panel__actions">
              <input
                ref={fileInputRef}
                type="file"
                className="chat-panel__file-input"
                multiple
                onChange={onFileChange}
              />
              <button
                type="button"
                className="chat-panel__attach"
                onClick={onPickFiles}
              >
                Upload
              </button>
              <button
                type="button"
                className="chat-panel__send"
                onClick={sendMessage}
              >
                Send
              </button>
            </div>
          </div>
        </div>
      </div>
    </aside>
  )
}
