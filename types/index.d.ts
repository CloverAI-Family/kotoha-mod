export type ContextState = {
  percent: number | undefined
  tokens: number | undefined
  window: number
}

export type WatchSessionInfo = {
  cwd: string
  startedAt: number
}

export type GitState = {
  branch: string
  dirty: number
  dirtyFiles: string[]
  log: string[]
}

export type MessageEntry = {
  direction: 'out' | 'in'
  peer: string
  text: string
  at: number
}

export type UsageEntry = {
  model: string
  input: number
  output: number
  cacheRead: number
  cacheCreate: number
  at: number
}

declare module 'claude-code' {
  interface PluginState {
    'context-watch': {
      ctx: Shaped<ContextState>
      msgs: Shaped<MessageEntry[]>
      expanded: Shaped<number[]>
      tab: Shaped<string>
      sessionInfo: Shaped<WatchSessionInfo>
      usageLog: Shaped<UsageEntry[]>
      skillCounts: Shaped<Record<string, number>>
      sessionSkills: Shaped<string[]>
      gitState: Shaped<GitState>
      notified70: Shaped<boolean>
    }
  }
}
