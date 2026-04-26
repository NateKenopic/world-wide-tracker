import { create } from 'zustand'

export type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  text: string
  attachmentNames: string[]
}

export type ChatThread = {
  id: string
  title: string
  messages: ChatMessage[]
}

const newId = (): string =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`

type ChatState = {
  chats: ChatThread[]
  activeChatId: string
  draft: string
  pendingAttachments: string[]
  isPanelOpen: boolean
  addChat: () => void
  setActiveChat: (id: string) => void
  setDraft: (draft: string) => void
  addPendingFiles: (files: FileList | null) => void
  sendMessage: () => void
  togglePanel: () => void
}

const makeChat = (title = 'New chat'): ChatThread => ({
  id: newId(),
  title,
  messages: [],
})

const firstChat = makeChat()

export const useChatStore = create<ChatState>((set, get) => ({
  chats: [firstChat],
  activeChatId: firstChat.id,
  draft: '',
  pendingAttachments: [],
  isPanelOpen: false,

  addChat: () => {
    const chat = makeChat()
    set((state) => ({
      chats: [...state.chats, chat],
      activeChatId: chat.id,
      draft: '',
      pendingAttachments: [],
    }))
  },

  setActiveChat: (id) => set({ activeChatId: id }),

  setDraft: (draft) => set({ draft }),

  addPendingFiles: (files) => {
    if (!files?.length) return
    const names = Array.from(files).map((f) => f.name)
    set((state) => ({
      pendingAttachments: [...state.pendingAttachments, ...names],
    }))
  },

  sendMessage: () => {
    const state = get()
    const text = state.draft.trim()
    if (!text && state.pendingAttachments.length === 0) return

    const activeId = state.activeChatId
    const userMsg: ChatMessage = {
      id: newId(),
      role: 'user',
      text: text || '(attachment only)',
      attachmentNames: [...state.pendingAttachments],
    }

    const stubReply: ChatMessage = {
      id: newId(),
      role: 'assistant',
      text:
        'This is a placeholder reply. Wire your model or API here when you are ready.',
      attachmentNames: [],
    }

    const nextChats = state.chats.map((c) => {
      if (c.id !== activeId) return c
      const nextTitle =
        c.title === 'New chat' && text
          ? text.slice(0, 48) + (text.length > 48 ? '…' : '')
          : c.title
      return {
        ...c,
        title: nextTitle,
        messages: [...c.messages, userMsg, stubReply],
      }
    })

    set({
      chats: nextChats,
      draft: '',
      pendingAttachments: [],
    })
  },

  togglePanel: () => set((s) => ({ isPanelOpen: !s.isPanelOpen })),
}))
