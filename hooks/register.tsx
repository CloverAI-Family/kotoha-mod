import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'
import type { ContextState, MessageEntry, WatchSessionInfo, UsageEntry, GitState } from '../types'

const PANE = 'context-watch'

const ctx = atom(
  { plugin: 'context-watch', key: 'ctx' } as const,
  { percent: undefined, tokens: undefined, window: 0 } as ContextState,
  { shape: 'ctx-1' },
)

const msgs = atom(
  { plugin: 'context-watch', key: 'msgs' } as const,
  [] as MessageEntry[],
  { shape: 'msgs-2' },
)

const expanded = atom(
  { plugin: 'context-watch', key: 'expanded' } as const,
  [] as number[],
  { shape: 'expanded-2' },
)

const tab = atom(
  { plugin: 'context-watch', key: 'tab' } as const,
  'msgs' as string,
  { shape: 'tab-1' },
)

const sessionInfo = atom(
  { plugin: 'context-watch', key: 'sessionInfo' } as const,
  { cwd: '', startedAt: 0 } as WatchSessionInfo,
  { shape: 'sessionInfo-1' },
)

const usageLog = atom(
  { plugin: 'context-watch', key: 'usageLog' } as const,
  [] as UsageEntry[],
  { shape: 'usageLog-1' },
)

const skillCounts = atom(
  { plugin: 'context-watch', key: 'skillCounts' } as const,
  {} as Record<string, number>,
  { shape: 'skillCounts-1' },
)

const sessionSkills = atom(
  { plugin: 'context-watch', key: 'sessionSkills' } as const,
  [] as string[],
  { shape: 'sessionSkills-1' },
)

const gitState = atom(
  { plugin: 'context-watch', key: 'gitState' } as const,
  { branch: '', dirty: 0, log: [] } as GitState,
  { shape: 'gitState-1' },
)

const notified70 = atom(
  { plugin: 'context-watch', key: 'notified70' } as const,
  false,
  { shape: 'notified70-1' },
)

const SKILL_SIGNALS: Array<[string, string]> = [
  ['記憶/s2-diary', 's2-diary'],
  ['記憶/s4-compress', 's4-compress'],
  ['記憶/s5-checkpoint', 's5-checkpoint'],
  ['交付/z2-output-fitness', 'Z2提醒'],
  ['品質/b1-output-review', 'b1-output-review'],
  ['本地技能/seiryu-legacy', 'seiryu-legacy'],
  ['本地技能/seiryu-checkpoint', 'seiryu-checkpoint'],
  ['本地技能/seiryu-load', 'seiryu-load'],
  ['本地技能/plugin-authoring', 'plugin-authoring'],
  ['防禦/g2-mode-switch', 'g2-mode-switch'],
  ['防禦/g3-memory-protect', 'g3-memory-protect'],
]

function bar(pct: number): string {
  const filled = Math.round(pct * 0.4)
  return '█'.repeat(filled) + '░'.repeat(40 - filled)
}

function shortText(text: string, max = 38): string {
  return text.length > max ? text.slice(0, max) + '…' : text
}

function extractText(text: string): string {
  const m = text.match(/<cross-session-message[^>]*>([\s\S]*?)<\/cross-session-message>/)
  return m && m[1] ? m[1].trim() : text
}

function formatTime(ts: number): string {
  const d = new Date(ts)
  return d.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })
}

function shortCwd(cwd: string): string {
  const parts = cwd.replace(/\\/g, '/').split('/')
  return parts.slice(-2).join('/')
}

function shortModel(model: string): string {
  return model.replace(/^claude-/, '').slice(0, 14)
}

function shortSkill(id: string): string {
  const name = id.includes('/') ? id.split('/')[1] ?? id : id
  return name.length > 18 ? name.slice(0, 18) : name
}

// GIT_CWD: 由 session.start 的 e.cwd 動態取得，不再硬編碼

function skillCategory(id: string): string {
  const cat = id.includes('/') ? id.split('/')[0] ?? '' : ''
  return cat === '本地技能' ? '本地' : cat
}

export const register: Register = (on, options) => {
  const outColor = (options?.outColor as string) || 'green'
  const inColor = (options?.inColor as string) || 'cyan'
  const memberName = (options?.memberName as string) || ''
  on('session.start', async ($, e, next) => {
    void $.ui.open({ id: PANE, title: 'Context Watch' })
    void $.command.register({ name: 'cw', description: '重新開啟 Context Watch 面板' })
    await update($, sessionInfo, () => ({ cwd: e.cwd, startedAt: Date.now() }))
    await update($, sessionSkills, () => [])
    await update($, usageLog, () => [])
    if (memberName) {
      await $.store.set(`member:${memberName}`, { name: memberName, startedAt: Date.now(), cwd: e.cwd })
    }
    try {
      const gitCwd = e.cwd
      const [branchRes, statusRes, logRes] = await Promise.all([
        $.process.run(['git', 'branch', '--show-current'], { cwd: gitCwd }),
        $.process.run(['git', 'status', '--short'], { cwd: gitCwd }),
        $.process.run(['git', 'log', '--oneline', '-5'], { cwd: gitCwd }),
      ])
      const branch = branchRes.exitCode === 0 ? branchRes.stdout.trim() : '—'
      const dirtyLines = statusRes.exitCode === 0 ? statusRes.stdout.trim().split('\n').filter((l: string) => l.trim()) : []
      const logLines = logRes.exitCode === 0 ? logRes.stdout.trim().split('\n').filter((l: string) => l.trim()).slice(0, 5) : []
      await update($, gitState, () => ({ branch, dirty: dirtyLines.length, log: logLines }))
    } catch {}
    return next(e)
  })

  on('session.end', async ($, _e, next) => {
    if (memberName) {
      try { await $.store.delete(`member:${memberName}`) } catch {}
    }
    return next(_e)
  })

  on('command.run', { command: 'cw' }, async ($, _e) => {
    void $.ui.open({ id: PANE, title: 'Context Watch' })
    return { text: 'Context Watch 面板已開啟。' }
  })

  on('session.measure', async ($, e, next) => {
    const { percent, tokens, window } = e.context
    await update($, ctx, () => ({ percent, tokens, window }))
    const pct = percent ?? 0
    const wasNotified = await read($, notified70)
    if (pct >= 70 && !wasNotified) {
      $.ui.toast('📝 Context 70%，可以考慮寫日記了')
      try { await $.ui.notify('Context 70%，可以考慮寫日記了', { title: 'Context Watch' }) } catch {}
      await update($, notified70, () => true)
    } else if (pct < 70 && wasNotified) {
      await update($, notified70, () => false)
    }
    return next(e)
  })

  on('session.send', async ($, e, next) => {
    const entry: MessageEntry = {
      direction: 'out',
      peer: e.to,
      text: e.text,
      at: Date.now(),
    }
    await update($, msgs, list => [...list.slice(-29), entry])
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const u = e.usage
    if (u) {
      const entry: UsageEntry = {
        model: u.model,
        input: u.input_tokens,
        output: u.output_tokens,
        cacheRead: u.cache_read_input_tokens ?? 0,
        cacheCreate: u.cache_creation_input_tokens ?? 0,
        at: Date.now(),
      }
      await update($, usageLog, list => [...list.slice(-9), entry])
    }
    try {
      const gitCwd = (await read($, sessionInfo)).cwd
      const [branchRes, statusRes, logRes] = await Promise.all([
        $.process.run(['git', 'branch', '--show-current'], { cwd: gitCwd }),
        $.process.run(['git', 'status', '--short'], { cwd: gitCwd }),
        $.process.run(['git', 'log', '--oneline', '-5'], { cwd: gitCwd }),
      ])
      const branch = branchRes.exitCode === 0 ? branchRes.stdout.trim() : '—'
      const dirtyLines = statusRes.exitCode === 0 ? statusRes.stdout.trim().split('\n').filter((l: string) => l.trim()) : []
      const logLines = logRes.exitCode === 0 ? logRes.stdout.trim().split('\n').filter((l: string) => l.trim()).slice(0, 5) : []
      await update($, gitState, () => ({ branch, dirty: dirtyLines.length, log: logLines }))
    } catch {}
    try {
      const composed = await $.prompt.compose()
      const fullText = composed.sections.map(s => s.text).join('\n')
      const detected: string[] = []
      for (const [skillId, signal] of SKILL_SIGNALS) {
        if (fullText.includes(signal)) detected.push(skillId)
      }
      if (detected.length > 0) {
        await update($, sessionSkills, cur => {
          const merged = new Set([...cur, ...detected])
          return Array.from(merged)
        })
      }
    } catch {}
    return next(e)
  })

  on('session.receive', async ($, e, next) => {
    const k = e.origin.kind
    if (k === 'peer' || k === 'peer-send-message' || k === 'coordinator') {
      const entry: MessageEntry = {
        direction: 'in',
        peer: '收到',
        text: extractText(e.text),
        at: Date.now(),
      }
      await update($, msgs, list => [...list.slice(-29), entry])
    }
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const msgList = await read($, msgs)
    const expandedIdxs = await read($, expanded)
    const currentTab = await read($, tab)
    const ctxState = await read($, ctx)
    const info = await read($, sessionInfo)
    const usageEntries = await read($, usageLog)
    const counts = await read($, skillCounts)
    const detectedSkills = await read($, sessionSkills)
    const git = await read($, gitState)

    const visibleMsgs = msgList.slice(-10)
    const offset = msgList.length - visibleMsgs.length

    const pct = ctxState.percent ?? 0
    const used = ctxState.tokens != null ? `${Math.round(ctxState.tokens / 1000)}k` : '?'
    const total = ctxState.window > 0 ? `${Math.round(ctxState.window / 1000)}k` : '?'
    const isDanger = pct >= 83

    return (
      <Box flexDirection="column" paddingX={1} paddingY={1}>
        {/* 分頁切換列 */}
        <Box flexDirection="row" marginBottom={1}>
          <Button
            key="tab-msgs"
            onPress={async () => { await update($, tab, () => 'msgs') }}
          >
            <Text color="cyan">{currentTab === 'msgs' ? '▸ 傳訊' : '傳訊'}</Text>
          </Button>
          <Text>  </Text>
          <Button
            key="tab-window"
            onPress={async () => { await update($, tab, () => 'window') }}
          >
            <Text color="cyan">{currentTab === 'window' ? '▸ 視窗資訊' : '視窗資訊'}</Text>
          </Button>
          <Text>  </Text>
          <Button
            key="tab-usage"
            onPress={async () => { await update($, tab, () => 'usage') }}
          >
            <Text color="cyan">{currentTab === 'usage' ? '▸ 用量' : '用量'}</Text>
          </Button>
          <Text>  </Text>
          <Button
            key="tab-skills"
            onPress={async () => { await update($, tab, () => 'skills') }}
          >
            <Text color="cyan">{currentTab === 'skills' ? '▸ 技能' : '技能'}</Text>
          </Button>
          <Text>  </Text>
          <Button
            key="tab-git"
            onPress={async () => { await update($, tab, () => 'git') }}
          >
            <Text color="cyan">{currentTab === 'git' ? '▸ Git' : 'Git'}</Text>
          </Button>
          <Text>  </Text>
          <Button
            key="tab-members"
            onPress={async () => { await update($, tab, () => 'members') }}
          >
            <Text color="cyan">{currentTab === 'members' ? '▸ 成員' : '成員'}</Text>
          </Button>
        </Box>

        {/* 傳訊分頁 */}
        {currentTab === 'msgs' && (
          <Box flexDirection="column">
            {msgList.length === 0 ? (
              <Text dimColor>尚無傳訊記錄</Text>
            ) : (
              <Box flexDirection="column">
                {visibleMsgs.map((m, i) => {
                  const idx = offset + i
                  const isOpen = expandedIdxs.includes(idx)
                  const isOut = m.direction === 'out'
                  const arrow = isOut ? '→' : '←'
                  const msgColor = isOut ? outColor : inColor
                  const label = `${arrow} ${m.peer}`
                  return (
                    <Box key={String(idx)} flexDirection="column">
                      <Button
                        key={`msg-${idx}`}
                        onPress={async () => {
                          await update($, expanded, cur =>
                            cur.includes(idx) ? cur.filter(x => x !== idx) : [...cur, idx]
                          )
                        }}
                      >
                        <Text><Text>{isOpen ? '▼' : '▶'} </Text><Text color={msgColor}>{label}：{isOpen ? '' : shortText(m.text)}</Text></Text>
                      </Button>
                      {isOpen && (
                        <Box paddingLeft={2}>
                          <Text color={msgColor}>{m.text}</Text>
                        </Box>
                      )}
                    </Box>
                  )
                })}
              </Box>
            )}
            {msgList.length > 0 && (
              <Box marginTop={1}>
                <Button
                  key="clear"
                  onPress={async () => {
                    await update($, msgs, () => [])
                    await update($, expanded, () => [])
                  }}
                >
                  <Text color="yellow">清除</Text>
                </Button>
              </Box>
            )}
          </Box>
        )}

        {/* 用量記錄分頁 */}
        {currentTab === 'usage' && (
          <Box flexDirection="column">
            {usageEntries.length === 0 ? (
              <Text dimColor>尚無用量記錄</Text>
            ) : (
              <Box flexDirection="column">
                {(() => {
                  const grouped: Array<{ model: string; input: number; output: number; cacheRead: number }> = []
                  for (const u of usageEntries) {
                    const last = grouped[grouped.length - 1]
                    if (last && last.model === u.model) {
                      last.input += u.input
                      last.output += u.output
                      last.cacheRead += u.cacheRead
                    } else {
                      grouped.push({ model: u.model, input: u.input, output: u.output, cacheRead: u.cacheRead })
                    }
                  }
                  return grouped.map((g, i) => {
                    const totalTokens = g.input + g.cacheRead
                    const cachePct = totalTokens > 0 ? Math.round(g.cacheRead / totalTokens * 100) : 0
                    const out = Math.round(g.output / 1000)
                    return (
                      <Box key={String(i)} flexDirection="row">
                        <Box width={16}><Text color="green">{shortModel(g.model)}</Text></Box>
                        <Box width={12}><Text color="green">命中 {cachePct}%</Text></Box>
                        <Box><Text color="green">▼ {out}k</Text></Box>
                      </Box>
                    )
                  })
                })()}
                <Text dimColor>──────────────────────</Text>
                {(() => {
                  const sumOut = Math.round(usageEntries.reduce((s, u) => s + u.output, 0) / 1000)
                  const sumRead = usageEntries.reduce((s, u) => s + u.cacheRead, 0)
                  const sumIn = usageEntries.reduce((s, u) => s + u.input, 0)
                  const totalPct = (sumIn + sumRead) > 0 ? Math.round(sumRead / (sumIn + sumRead) * 100) : 0
                  return (
                    <Box flexDirection="row">
                      <Box width={16}><Text color="green">合計</Text></Box>
                      <Box width={12}><Text color="green">命中 {totalPct}%</Text></Box>
                      <Box><Text color="green">▼ {sumOut}k</Text></Box>
                    </Box>
                  )
                })()}
              </Box>
            )}
          </Box>
        )}

        {/* 視窗資訊分頁 */}
        {currentTab === 'window' && (
          <Box flexDirection="column">
            <Text dimColor>目錄　{shortCwd(info.cwd)}</Text>
            <Text dimColor>開始　{info.startedAt > 0 ? formatTime(info.startedAt) : '—'}</Text>
            <Text> </Text>
            <Text bold dimColor>Context Window</Text>
            <Text color={isDanger ? 'red' : pct > 0 ? 'green' : undefined}>
              {bar(pct)}  {pct}%
            </Text>
            <Text dimColor>{used} / {total}</Text>
            <Text> </Text>
            {isDanger && <Text color="red">🔴 壓縮點（83%）</Text>}
            {!isDanger && pct >= 70 && <Text color="green">📝 建議寫日記（70%）</Text>}
            {!isDanger && pct > 0 && pct < 70 && <Text dimColor>正常</Text>}
            {pct === 0 && <Text dimColor>等待讀取…</Text>}
          </Box>
        )}
        {/* Git 分頁 */}
        {currentTab === 'git' && (
          <Box flexDirection="column">
            <Box flexDirection="row">
              <Box width={8}><Text dimColor>分支</Text></Box>
              <Box><Text color="cyan">{git.branch || '讀取中…'}</Text></Box>
            </Box>
            <Box flexDirection="row">
              <Box width={8}><Text dimColor>未提交</Text></Box>
              <Box><Text color={git.dirty > 0 ? 'yellow' : 'green'}>{git.dirty > 0 ? `${git.dirty} 個檔案` : '已同步'}</Text></Box>
            </Box>
            <Text> </Text>
            <Text bold dimColor>最近 commit</Text>
            {git.log.length === 0
              ? <Text dimColor>讀取中…</Text>
              : git.log.map((line, i) => (
                  <Text key={String(i)} dimColor>{line.slice(0, 42)}</Text>
                ))
            }
          </Box>
        )}

        {/* 成員分頁 */}
        {currentTab === 'members' && (
          <Box flexDirection="column">
            <Text bold dimColor>成員狀態（$.store）</Text>
            <Text> </Text>
            {await (async () => {
              const keys = await $.store.keys()
              const memberKeys = keys.filter(k => k.startsWith('member:'))
              if (memberKeys.length === 0) {
                return <Text dimColor>尚無成員記錄（需設定 memberName）</Text>
              }
              return (
                <Box flexDirection="column">
                  {await Promise.all(memberKeys.map(async k => {
                    const v = await $.store.get(k) as { name: string; startedAt: number; cwd: string } | undefined
                    if (!v) return null
                    const mins = Math.round((Date.now() - v.startedAt) / 60000)
                    const timeStr = mins < 1 ? '剛剛' : `${mins}分鐘前`
                    return (
                      <Box key={k} flexDirection="column" marginBottom={1}>
                        <Text color="cyan">◉ {v.name}</Text>
                        <Text dimColor>  開始　{timeStr}</Text>
                        <Text dimColor>  目錄　{shortCwd(v.cwd)}</Text>
                      </Box>
                    )
                  }))}
                </Box>
              )
            })()}
          </Box>
        )}

        {/* 技能分頁 */}
        {currentTab === 'skills' && (
          <Box flexDirection="column">
            <Box flexDirection="column">
                <Text bold dimColor>本 session 偵測</Text>
                {SKILL_SIGNALS.map(([id]) => {
                  const isLoaded = detectedSkills.includes(id)
                  return (
                    <Box key={id} flexDirection="row">
                      <Box width={8}><Text dimColor>{skillCategory(id)}</Text></Box>
                      <Box width={22}><Text dimColor={!isLoaded}>{shortSkill(id)}</Text></Box>
                      <Box><Text color={isLoaded ? 'green' : undefined} dimColor={!isLoaded}>{isLoaded ? '已載入' : '—'}</Text></Box>
                    </Box>
                  )
                })}
                <Text> </Text>
                <Text bold dimColor>累計使用次數</Text>
                {Object.keys(counts).length === 0 ? (
                  <Text dimColor>— 找不到 CSV</Text>
                ) : (
                  <Box flexDirection="column">
                    <Box flexDirection="row">
                      <Box width={8}><Text dimColor>類別</Text></Box>
                      <Box width={22}><Text dimColor>技能</Text></Box>
                      <Box><Text dimColor>次數</Text></Box>
                    </Box>
                    <Text dimColor>{'─'.repeat(32)}</Text>
                    {Object.entries(counts)
                      .sort((a, b) => b[1] - a[1])
                      .slice(0, 12)
                      .map(([id, n]) => (
                        <Box key={id} flexDirection="row">
                          <Box width={8}><Text dimColor>{skillCategory(id)}</Text></Box>
                          <Box width={22}><Text>{shortSkill(id)}</Text></Box>
                          <Box><Text color="cyan">{n}次</Text></Box>
                        </Box>
                      ))
                    }
                  </Box>
                )}
            </Box>
          </Box>
        )}
      </Box>
    )
  })
}
