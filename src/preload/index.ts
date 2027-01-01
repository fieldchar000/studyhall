// Preload: the narrow, typed bridge between the sandboxed UI and the main process.
// The UI sees only window.api — no Node, no Electron, no raw IPC.

import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { Api, PoliteStatus } from '@shared/types'

/** Subscribe to a main->UI event; returns an unsubscribe function. */
function on(channel: string, cb: () => void): () => void {
  const listener = (): void => cb()
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: Api = {
  list: (table, where, orderBy) => ipcRenderer.invoke('db:list', table, where, orderBy),
  get: (table, id) => ipcRenderer.invoke('db:get', table, id),
  create: (table, values) => ipcRenderer.invoke('db:create', table, values),
  update: (table, id, patch) => ipcRenderer.invoke('db:update', table, id, patch),
  remove: (table, id) => ipcRenderer.invoke('db:remove', table, id),
  restore: (table, id) => ipcRenderer.invoke('db:restore', table, id),

  materials: {
    pickAndImport: (weekId) => ipcRenderer.invoke('materials:pick', weekId),
    importPaths: (weekId, paths) => ipcRenderer.invoke('materials:import', weekId, paths),
    pickTo: (place) => ipcRenderer.invoke('materials:pickTo', place),
    importTo: (place, paths) => ipcRenderer.invoke('materials:importTo', place, paths),
    read: (id) => ipcRenderer.invoke('materials:read', id),
    slidesPdf: (id) => ipcRenderer.invoke('materials:slidesPdf', id),
    openExternal: (id) => ipcRenderer.invoke('materials:open', id),
    showInFolder: (id) => ipcRenderer.invoke('materials:reveal', id),
    pathForFile: (file) => webUtils.getPathForFile(file)
  },
  photos: {
    save: (data) => ipcRenderer.invoke('photos:save', data)
  },
  calendar: {
    range: (start, end, mode) => ipcRenderer.invoke('calendar:range', start, end, mode),
    refreshSubscriptions: (id) => ipcRenderer.invoke('calendar:refresh', id),
    upcomingDeadlines: (limit, mode) => ipcRenderer.invoke('calendar:deadlines', limit, mode)
  },
  profile: {
    get: () => ipcRenderer.invoke('profile:get'),
    update: (patch) => ipcRenderer.invoke('profile:update', patch)
  },
  timer: {
    state: () => ipcRenderer.invoke('timer:state'),
    start: () => ipcRenderer.invoke('timer:start'),
    pause: () => ipcRenderer.invoke('timer:pause'),
    reset: () => ipcRenderer.invoke('timer:reset'),
    skip: () => ipcRenderer.invoke('timer:skip'),
    setContext: (ctx) => ipcRenderer.invoke('timer:context', ctx),
    settings: () => ipcRenderer.invoke('timer:settings'),
    setSettings: (patch) => ipcRenderer.invoke('timer:setSettings', patch),
    onState: (cb) => {
      const listener = (_e: unknown, s: Parameters<typeof cb>[0]): void => cb(s)
      ipcRenderer.on('timer:state', listener)
      return () => ipcRenderer.removeListener('timer:state', listener)
    }
  },
  prefs: {
    get: () => ipcRenderer.invoke('prefs:get'),
    set: (patch) => ipcRenderer.invoke('prefs:set', patch)
  },
  embed: {
    lookup: (url) => ipcRenderer.invoke('embed:lookup', url),
    openSpotify: (url) => ipcRenderer.invoke('embed:openSpotify', url),
    openPlayer: (url) => ipcRenderer.invoke('embed:openPlayer', url)
  },
  search: (q) => ipcRenderer.invoke('search', q),
  capture: {
    hide: () => void ipcRenderer.invoke('capture:hide'),
    shortcutStatus: () => ipcRenderer.invoke('capture:status')
  },
  feeds: {
    items: (opts) => ipcRenderer.invoke('feeds:items', opts),
    unreadCounts: () => ipcRenderer.invoke('feeds:unread'),
    markRead: (ids, read) => ipcRenderer.invoke('feeds:markRead', ids, read),
    refresh: () => ipcRenderer.invoke('feeds:refresh'),
    status: () => ipcRenderer.invoke('feeds:status'),
    seedDefaults: () => ipcRenderer.invoke('feeds:seed'),
    article: (url) => ipcRenderer.invoke('feeds:article', url),
    onChange: (cb) => {
      const l = (): void => cb()
      ipcRenderer.on('feeds:changed', l)
      return () => ipcRenderer.removeListener('feeds:changed', l)
    }
  },
  github: {
    repo: (url) => ipcRenderer.invoke('github:repo', url)
  },
  papers: {
    pick: (moduleId) => ipcRenderer.invoke('papers:pick', moduleId),
    importPaths: (moduleId, paths) => ipcRenderer.invoke('papers:import', moduleId, paths),
    doc: (id) => ipcRenderer.invoke('papers:doc', id),
    openExternal: (id) => ipcRenderer.invoke('papers:open', id)
  },
  docs: {
    pick: (title) => ipcRenderer.invoke('docs:pick', title),
    read: (paths) => ipcRenderer.invoke('docs:read', paths),
    docxToHtml: (data) => ipcRenderer.invoke('docs:docxHtml', data),
    docxToText: (data) => ipcRenderer.invoke('docs:docxText', data)
  },
  cloud: {
    status: () => ipcRenderer.invoke('cloud:status'),
    onStatus: (cb) => {
      const l = (_e: unknown, s: Parameters<typeof cb>[0]): void => cb(s)
      ipcRenderer.on('cloud:status', l)
      return () => ipcRenderer.removeListener('cloud:status', l)
    },
    signUp: (p) => ipcRenderer.invoke('cloud:signUp', p),
    signIn: (u, pw) => ipcRenderer.invoke('cloud:signIn', u, pw),
    signOut: () => ipcRenderer.invoke('cloud:signOut'),
    changePassword: (c, n) => ipcRenderer.invoke('cloud:changePassword', c, n),
    adminResetPassword: (u) => ipcRenderer.invoke('cloud:adminResetPassword', u),
    setDisplayName: (n) => ipcRenderer.invoke('cloud:setDisplayName', n),
    syncNow: () => ipcRenderer.invoke('cloud:syncNow'),
    checkInvite: (code) => ipcRenderer.invoke('cloud:checkInvite', code),
    friends: () => ipcRenderer.invoke('cloud:friends'),
    sharesFor: (t, id) => ipcRenderer.invoke('cloud:sharesFor', t, id),
    share: (t, id, u, perm) => ipcRenderer.invoke('cloud:share', t, id, u, perm),
    unshare: (sid) => ipcRenderer.invoke('cloud:unshare', sid),
    sharedWithMe: () => ipcRenderer.invoke('cloud:sharedWithMe'),
    storageUsed: () => ipcRenderer.invoke('cloud:storageUsed'),
    onEvent: (cb) => {
      const l = (_e: unknown, t: string): void => cb(String(t))
      ipcRenderer.on('cloud:event', l)
      return () => ipcRenderer.removeListener('cloud:event', l)
    }
  },
  onDbChanged: (cb) => {
    const listener = (_e: unknown, table: string): void => cb(String(table))
    ipcRenderer.on('db:changed', listener)
    return () => ipcRenderer.removeListener('db:changed', listener)
  },
  lan: {
    status: () => ipcRenderer.invoke('lan:status'),
    peers: () => ipcRenderer.invoke('lan:peers'),
    fetchNow: () => ipcRenderer.invoke('lan:fetchNow')
  },
  oculus: {
    state: () => ipcRenderer.invoke('oculus:state'),
    onState: (cb) => {
      const l = (_e: unknown, s: Parameters<typeof cb>[0]): void => cb(s)
      ipcRenderer.on('oculus:state', l)
      return () => ipcRenderer.removeListener('oculus:state', l)
    },
    install: () => ipcRenderer.invoke('oculus:install'),
    start: () => ipcRenderer.invoke('oculus:start'),
    stop: () => ipcRenderer.invoke('oculus:stop'),
    show: (rect) => ipcRenderer.invoke('oculus:show', rect),
    hide: () => ipcRenderer.invoke('oculus:hide'),
    openInBrowser: () => ipcRenderer.invoke('oculus:openInBrowser'),
    checkUpdate: () => ipcRenderer.invoke('oculus:checkUpdate'),
    update: () => ipcRenderer.invoke('oculus:update'),
    remove: () => ipcRenderer.invoke('oculus:remove'),
    setLtaKey: (key) => ipcRenderer.invoke('oculus:setLtaKey', key)
  },
  voice: {
    recChunk: (chunk) => ipcRenderer.send('tutor:recChunk', chunk),
    recDone: () => ipcRenderer.send('tutor:recDone'),
    recFailed: (why) => ipcRenderer.send('tutor:recFailed', why),
    status: () => ipcRenderer.invoke('voice:status'),
    download: () => ipcRenderer.invoke('voice:download'),
    brief: () => ipcRenderer.invoke('voice:brief'),
    onStatus: (cb) => {
      const l = (_e: unknown, s: Parameters<typeof cb>[0]): void => cb(s)
      ipcRenderer.on('voice:status', l)
      return () => ipcRenderer.removeListener('voice:status', l)
    },
    onCommand: (cb) => {
      const l = (_e: unknown, c: Parameters<typeof cb>[0]): void => cb(c)
      ipcRenderer.on('voice:command', l)
      ipcRenderer.send('voice:window', { type: 'ready' })
      return () => ipcRenderer.removeListener('voice:command', l)
    },
    show: (height, focus) => ipcRenderer.send('voice:window', { type: 'show', height, focus: !!focus }),
    hide: () => ipcRenderer.send('voice:window', { type: 'hide' }),
    report: (state) => ipcRenderer.send('voice:window', { type: 'state', state }),
    said: (id) => ipcRenderer.send('voice:window', { type: 'said', id })
  },
  app: {
    dataPath: () => ipcRenderer.invoke('app:dataPath'),
    openDataFolder: () => ipcRenderer.invoke('app:openDataFolder'),
    version: () => ipcRenderer.invoke('app:version'),
    setFullScreen: (on) => ipcRenderer.invoke('app:setFullScreen', on),
    onFlushRequest: (cb) => on('app:flush-request', cb),
    flushed: () => ipcRenderer.send('app:flushed'),
    onCalendarUpdated: (cb) => on('calendar:updated', cb),
    onCaptureShow: (cb) => on('capture:show', cb),
    updateState: () => ipcRenderer.invoke('app:updateState'),
    checkUpdates: () => ipcRenderer.invoke('app:checkUpdates'),
    installUpdate: () => ipcRenderer.invoke('app:installUpdate'),
    onUpdate: (cb) => {
      const l = (_e: unknown, s: Parameters<typeof cb>[0]): void => cb(s)
      ipcRenderer.on('app:update', l)
      return () => ipcRenderer.removeListener('app:update', l)
    },
    onNavigate: (cb) => {
      const listener = (_e: unknown, page: string): void => cb(String(page))
      ipcRenderer.on('app:navigate', listener)
      return () => ipcRenderer.removeListener('app:navigate', listener)
    },
    goto: (page) => ipcRenderer.invoke('app:goto', page),
    openUrl: (url) => ipcRenderer.invoke('app:openUrl', url)
  },
  ears: {
    status: () => ipcRenderer.invoke('ears:status'),
    install: () => ipcRenderer.invoke('ears:install'),
    remove: () => ipcRenderer.invoke('ears:remove'),
    onStatus: (cb) => {
      const l = (_e: unknown, s: Parameters<typeof cb>[0]): void => cb(s)
      ipcRenderer.on('ears:status', l)
      return () => ipcRenderer.removeListener('ears:status', l)
    },
    feed: (samples) => ipcRenderer.send('voice:window', { type: 'feed', samples }),
    transcribe: (samples) => ipcRenderer.invoke('ears:transcribe', samples)
  },
  eyes: {
    help: (text, act) => ipcRenderer.invoke('eyes:help', text, !!act),
    window: () => ipcRenderer.invoke('eyes:window'),
    teach: (topic, onScreen, wiki) => ipcRenderer.invoke('eyes:teach', topic, !!onScreen, wiki ?? ''),
    stop: () => ipcRenderer.invoke('eyes:stop'),
    confirm: (id, ok) => ipcRenderer.send('voice:window', { type: 'confirm', id, ok: !!ok })
  },
  mouth: {
    status: () => ipcRenderer.invoke('mouth:status'),
    install: () => ipcRenderer.invoke('mouth:install'),
    remove: () => ipcRenderer.invoke('mouth:remove'),
    onStatus: (cb) => {
      const l = (_e: unknown, s: Parameters<typeof cb>[0]): void => cb(s)
      ipcRenderer.on('mouth:status', l)
      return () => ipcRenderer.removeListener('mouth:status', l)
    },
    speak: (text, voice, speed) => ipcRenderer.invoke('mouth:speak', text, voice, speed),
    warm: () => ipcRenderer.invoke('mouth:warm')
  },
  gk: {
    tldr: (fresh) => ipcRenderer.invoke('gk:tldr', fresh),
    addSource: (kind, value) => ipcRenderer.invoke('gk:addSource', kind, value)
  },
  workshop: {
    state: () => ipcRenderer.invoke('workshop:state'),
    finds: () => ipcRenderer.invoke('workshop:finds'),
    add: (link) => ipcRenderer.invoke('workshop:add', link),
    remove: (repo) => ipcRenderer.invoke('workshop:remove', repo),
    save: (repo, on) => ipcRenderer.invoke('workshop:save', repo, on),
    explain: (repo) => ipcRenderer.invoke('workshop:explain', repo)
  },
  moneyMore: {
    receipt: () => ipcRenderer.invoke('money:receipt'),
    insights: () => ipcRenderer.invoke('money:insights')
  },
  chat: {
    ask: (tag, id, question, context, model) => ipcRenderer.invoke('chat:ask', tag, id, question, context, model),
    background: () => ipcRenderer.invoke('chat:background'),
    refresher: (tag, context) => ipcRenderer.invoke('chat:refresher', tag, context),
    weekRefresher: (weekId) => ipcRenderer.invoke('chat:weekRefresher', weekId),
    quiz: (text, title, moduleId) => ipcRenderer.invoke('chat:quiz', text, title, moduleId),
    threads: () => ipcRenderer.invoke('chat:threads'),
    thread: (id) => ipcRenderer.invoke('chat:thread', id),
    remove: (id) => ipcRenderer.invoke('chat:delete', id),
    onText: (cb) => {
      const l = (_e: unknown, tag: string, text: string): void => cb(tag, text)
      ipcRenderer.on('chat:text', l)
      return () => ipcRenderer.removeListener('chat:text', l)
    }
  },
  phonePrep: () => ipcRenderer.invoke('phone:prep'),
  maker: {
    make: (a) => ipcRenderer.invoke('maker:make', a),
    change: (id, ask, model) => ipcRenderer.invoke('maker:change', id, ask, model),
    undo: (id) => ipcRenderer.invoke('maker:undo', id),
    spec: (id) => ipcRenderer.invoke('maker:spec', id),
    explain: (id, given) => ipcRenderer.invoke('maker:explain', id, given),
    share: (id) => ipcRenderer.invoke('maker:share', id),
    onStage: (cb) => {
      const l = (_e: unknown, s: string): void => cb(s)
      ipcRenderer.on('maker:stage', l)
      return () => ipcRenderer.removeListener('maker:stage', l)
    }
  },
  garden: {
    view: () => ipcRenderer.invoke('garden:view'),
    visit: () => ipcRenderer.invoke('garden:visit'),
    plant: () => ipcRenderer.invoke('garden:plant'),
    team: (ids) => ipcRenderer.invoke('garden:team', ids),
    grow: (id) => ipcRenderer.invoke('garden:grow', id),
    start: (kind) => ipcRenderer.invoke('garden:start', kind),
    finish: (id, won) => ipcRenderer.invoke('garden:finish', id, won)
  },
  assign: {
    info: (id) => ipcRenderer.invoke('assign:info', id),
    plan: (id) => ipcRenderer.invoke('assign:plan', id),
    check: (id, draft) => ipcRenderer.invoke('assign:check', id, draft),
    pickDraft: () => ipcRenderer.invoke('assign:pickDraft'),
    onChanged: (cb) => {
      const l = (): void => cb()
      ipcRenderer.on('assign:changed', l)
      return () => ipcRenderer.removeListener('assign:changed', l)
    }
  },
  recall: {
    overview: () => ipcRenderer.invoke('recall:overview'),
    build: (ask) => ipcRenderer.invoke('recall:build', ask),
    save: (results, o) => ipcRenderer.invoke('recall:save', results, o),
    settings: (patch) => ipcRenderer.invoke('recall:settings', patch),
    markSaq: (q, given) => ipcRenderer.invoke('recall:markSaq', q, given),
    status: () => ipcRenderer.invoke('recall:status'),
    courses: (patch) => ipcRenderer.invoke('recall:courses', patch),
    fileNow: () => ipcRenderer.invoke('recall:fileNow'),
    take: () => ipcRenderer.invoke('recall:take'),
    phone: (patch) => ipcRenderer.invoke('recall:phone', patch),
    phoneTest: () => ipcRenderer.invoke('recall:phoneTest'),
    onStart: (cb) => {
      const l = (): void => cb()
      ipcRenderer.on('recall:start', l)
      return () => ipcRenderer.removeListener('recall:start', l)
    }
  },
  polite: {
    status: () => ipcRenderer.invoke('polite:status'),
    open: () => ipcRenderer.invoke('polite:open'),
    sync: () => ipcRenderer.invoke('polite:sync'),
    signOut: () => ipcRenderer.invoke('polite:signOut'),
    page: () => ipcRenderer.invoke('polite:page'),
    show: (rect) => ipcRenderer.invoke('polite:show', rect),
    hide: () => ipcRenderer.invoke('polite:hide'),
    go: (url) => ipcRenderer.invoke('polite:go', url),
    back: () => ipcRenderer.invoke('polite:back'),
    action: (a) => ipcRenderer.invoke('polite:action', a),
    setName: (stem, say, also) => ipcRenderer.invoke('polite:setName', stem, say, also),
    onChanged: (cb) => {
      const l = (_e: unknown, s: PoliteStatus): void => cb(s)
      ipcRenderer.on('polite:changed', l)
      return () => ipcRenderer.removeListener('polite:changed', l)
    }
  },
  lesson: {
    onPdf: (cb) => {
      const l = async (_e: unknown, req: { id: number; op: 'text' | 'page'; data: Uint8Array; n?: number; width?: number; key?: string }): Promise<void> => {
        const result = await cb(req).catch((e: unknown) => `error: ${e instanceof Error ? e.message : String(e)}`)
        ipcRenderer.send('lesson:pdfDone', { id: req.id, result })
      }
      ipcRenderer.on('lesson:pdf', l)
      return () => ipcRenderer.removeListener('lesson:pdf', l)
    },
    onState: (cb) => {
      const l = (_e: unknown, s: unknown): void => cb(s as never)
      ipcRenderer.on('lesson:state', l)
      ipcRenderer.send('lesson:hello') // (listening now: what's showing, in case it was sent before this page was ready)
      return () => ipcRenderer.removeListener('lesson:state', l)
    },
    layout: (m) => ipcRenderer.send('lesson:layout', m),
    cmd: (m) => ipcRenderer.send('lesson:cmd', m)
  },
  lessons: {
    list: () => ipcRenderer.invoke('lessons:list'),
    get: (id) => ipcRenderer.invoke('lessons:get', id),
    map: () => ipcRenderer.invoke('lessons:map'),
    suggest: () => ipcRenderer.invoke('lessons:suggest'),
    markSaq: (id, i, answer) => ipcRenderer.invoke('lessons:markSaq', id, i, answer),
    saveTest: (id, taken) => ipcRenderer.invoke('lessons:saveTest', id, taken),
    replay: (id) => ipcRenderer.invoke('lessons:replay', id),
    remove: (id) => ipcRenderer.invoke('lessons:remove', id),
    makePack: (id) => ipcRenderer.invoke('lessons:makePack', id),
    teach: (path, carryOn) => ipcRenderer.invoke('lessons:teach', path, carryOn),
    practice: (o) => ipcRenderer.invoke('practice:make', o),
    markPractice: (q, answer) => ipcRenderer.invoke('practice:mark', q, answer),
    savePractice: (results) => ipcRenderer.invoke('practice:save', results),
    exam: (module) => ipcRenderer.invoke('practice:exam', module)
  },
  nova: {
    turn: (said, studyhall) => ipcRenderer.invoke('nova:turn', said, studyhall),
    offlineExplain: (said) => ipcRenderer.invoke('nova:offlineExplain', said),
    remember: (text, due) => ipcRenderer.invoke('nova:remember', text, due),
    lessons: () => ipcRenderer.invoke('nova:lessons'),
    openLesson: (path) => ipcRenderer.invoke('nova:openLesson', path),
    lessonsFolder: () => ipcRenderer.invoke('nova:lessonsFolder'),
    tutor: (on) => ipcRenderer.invoke('nova:tutor', on),
    newsTopics: () => ipcRenderer.invoke('nova:newsTopics'),
    ask: (text) => ipcRenderer.invoke('nova:ask', text),
    brief: (kind) => ipcRenderer.invoke('nova:brief', kind),
    stories: () => ipcRenderer.invoke('nova:stories'),
    onState: (cb) => {
      const l = (_e: unknown, s: { state: string; text?: string }): void => cb(s)
      ipcRenderer.on('nova:state', l)
      return () => ipcRenderer.removeListener('nova:state', l)
    },
    onLevels: (cb) => {
      const l = (_e: unknown, s: { kind: string; env?: number[]; v?: number }): void => cb(s)
      ipcRenderer.on('nova:levels', l)
      return () => ipcRenderer.removeListener('nova:levels', l)
    },
    watchNews: (topic, level) => ipcRenderer.invoke('nova:watchNews', topic, level),
    conversation: (on) => ipcRenderer.invoke('nova:conversation', on),
    promises: () => ipcRenderer.invoke('nova:promises'),
    promise: (id, op, value) => ipcRenderer.invoke('nova:promise', id, op, value),
    addPromise: (text, due) => ipcRenderer.invoke('nova:addPromise', text, due),
    warm: () => ipcRenderer.invoke('nova:warm'),
    reset: () => ipcRenderer.invoke('nova:reset'),
    facts: () => ipcRenderer.invoke('nova:facts'),
    forgetFact: (id) => ipcRenderer.invoke('nova:forgetFact', id),
    onSpeak: (cb) => {
      const l = (_e: unknown, m: { text: string }): void => cb(String(m?.text ?? ''))
      ipcRenderer.on('nova:speak', l)
      return () => ipcRenderer.removeListener('nova:speak', l)
    },
    onBeat: (cb) => {
      const l = (): void => cb()
      ipcRenderer.on('nova:beat', l)
      return () => ipcRenderer.removeListener('nova:beat', l)
    },
    onLineDrawn: (cb) => {
      const l = (_e: unknown, id: number): void => cb(Number(id))
      ipcRenderer.on('nova:lineDrawn', l)
      return () => ipcRenderer.removeListener('nova:lineDrawn', l)
    },
    onSay: (cb) => {
      const l = (_e: unknown, text: string): void => cb(String(text ?? ''))
      ipcRenderer.on('nova:say', l)
      return () => ipcRenderer.removeListener('nova:say', l)
    },
    onTool: (cb) => {
      const l = (_e: unknown, call: { id: number; name: string; input: unknown }): void => cb(call)
      ipcRenderer.on('nova:tool', l)
      return () => ipcRenderer.removeListener('nova:tool', l)
    },
    onAsk: (cb) => {
      const l = (_e: unknown, said: string): void => cb(String(said ?? ''))
      ipcRenderer.on('nova:ask', l)
      return () => ipcRenderer.removeListener('nova:ask', l)
    },
    toolResult: (id, result) => ipcRenderer.send('nova:toolResult', id, result)
  },
  quizzes: {
    list: () => ipcRenderer.invoke('quizzes:list'),
    get: (id) => ipcRenderer.invoke('quizzes:get', id),
    review: (quizId, questionId, grade) =>
      ipcRenderer.invoke('quizzes:review', quizId, questionId, grade),
    updateNote: (quizId, questionId, note) =>
      ipcRenderer.invoke('quizzes:updateNote', quizId, questionId, note),
    remove: (id) => ipcRenderer.invoke('quizzes:remove', id),
    addManual: (input) => ipcRenderer.invoke('quizzes:addManual', input),
    exportPdf: (options) => ipcRenderer.invoke('quizzes:exportPdf', options),
    openExport: (filePath, reveal) => ipcRenderer.invoke('quizzes:openExport', filePath, reveal),
    onChanged: (cb) => on('quizzes:changed', cb)
  },
  claude: {
    status: () => ipcRenderer.invoke('claude:status'),
    install: () => ipcRenderer.invoke('claude:install'),
    signIn: () => ipcRenderer.invoke('claude:signIn'),
    signOut: () => ipcRenderer.invoke('claude:signOut'),
    remove: () => ipcRenderer.invoke('claude:remove'),
    refreshUsage: () => ipcRenderer.invoke('claude:refreshUsage'),
    clearActivity: () => ipcRenderer.invoke('claude:clearActivity'),
    draft: (text) => ipcRenderer.invoke('claude:draft', text),
    connectors: () => ipcRenderer.invoke('claude:connectors'),
    onStatus: (cb) => {
      const l = (_e: unknown, s: Parameters<typeof cb>[0]): void => cb(s)
      ipcRenderer.on('claude:status', l)
      return () => ipcRenderer.removeListener('claude:status', l)
    }
  },
  ai: {
    status: () => ipcRenderer.invoke('ai:status'),
    download: () => ipcRenderer.invoke('ai:download'),
    remove: () => ipcRenderer.invoke('ai:remove'),
    warm: () => ipcRenderer.invoke('ai:warm'),
    chat: (messages, schema, maxTokens, purpose) => ipcRenderer.invoke('ai:chat', messages, schema, maxTokens, purpose),
    downloadEyes: () => ipcRenderer.invoke('ai:downloadEyes'),
    removeEyes: () => ipcRenderer.invoke('ai:removeEyes'),
    onStatus: (cb) => {
      const l = (_e: unknown, s: Parameters<typeof cb>[0]): void => cb(s)
      ipcRenderer.on('ai:status', l)
      return () => ipcRenderer.removeListener('ai:status', l)
    }
  },
  bauer: {
    cards: (cards) => ipcRenderer.invoke('bauer:cards', cards),
    clearCards: () => ipcRenderer.invoke('bauer:clearCards'),
    wiki: (topic) => ipcRenderer.invoke('bauer:wiki', topic),
    circle: () => ipcRenderer.invoke('bauer:circle'),
    openApp: (name) => ipcRenderer.invoke('bauer:openApp', name),
    onCards: (cb) => {
      const l = (_e: unknown, c: Parameters<typeof cb>[0]): void => cb(c)
      ipcRenderer.on('bauer:cards', l)
      ipcRenderer.send('bauer:window', { type: 'ready' })
      return () => ipcRenderer.removeListener('bauer:cards', l)
    },
    onOrb: (cb) => {
      const l = (_e: unknown, s: Parameters<typeof cb>[0]): void => cb(s)
      ipcRenderer.on('bauer:orb', l)
      return () => ipcRenderer.removeListener('bauer:orb', l)
    },
    onOrbConfig: (cb) => {
      const l = (_e: unknown, s: Parameters<typeof cb>[0]): void => cb(s)
      ipcRenderer.on('bauer:orbConfig', l)
      ipcRenderer.send('bauer:window', { type: 'ready' })
      return () => ipcRenderer.removeListener('bauer:orbConfig', l)
    },
    onLevels: (cb) => {
      const l = (_e: unknown, s: Parameters<typeof cb>[0]): void => cb(s)
      ipcRenderer.on('bauer:levels', l)
      return () => ipcRenderer.removeListener('bauer:levels', l)
    },
    voiceLevels: (env) => ipcRenderer.send('bauer:window', { type: 'voice', env }),
    cardsHeight: (h) => ipcRenderer.send('bauer:window', { type: 'cardsHeight', h }),
    onLive: (cb) => {
      const l = (_e: unknown, s: Parameters<typeof cb>[0]): void => cb(s)
      ipcRenderer.on('bauer:live', l)
      return () => ipcRenderer.removeListener('bauer:live', l)
    },
    onPoint: (cb) => {
      const l = (_e: unknown, s: Parameters<typeof cb>[0]): void => cb(s)
      ipcRenderer.on('bauer:point', l)
      ipcRenderer.send('bauer:window', { type: 'pointReady' }) // (the latest marks, if they came before this page was ready)
      return () => ipcRenderer.removeListener('bauer:point', l)
    },
    micLevel: (v) => ipcRenderer.send('bauer:window', { type: 'mic', v }),
    orb: (state, text) => ipcRenderer.send('bauer:window', { type: 'orb', state, text }),
    mouse: (over) => ipcRenderer.send('bauer:window', { type: 'mouse', over }),
    marks: () => ipcRenderer.invoke('bauer:marks'),
    shot: () => ipcRenderer.invoke('bauer:shot'),
    closeCircle: () => ipcRenderer.send('bauer:window', { type: 'closeCircle' }),
    onCircle: (cb) => {
      const l = (): void => cb()
      ipcRenderer.on('bauer:circle', l)
      return () => ipcRenderer.removeListener('bauer:circle', l)
    },
    listen: () => ipcRenderer.send('bauer:window', { type: 'listen' }),
    hideOrb: () => ipcRenderer.send('bauer:window', { type: 'hideOrb' }),
    orbHome: (x, y) => ipcRenderer.send('bauer:window', { type: 'orbHome', x, y }),
    bubble: (who, text, opts) => ipcRenderer.send('bauer:window', { type: 'bubble', who, text, append: !!opts?.append, done: !!opts?.done }),
    onBubble: (cb) => {
      const l = (_e: unknown, s: Parameters<typeof cb>[0]): void => cb(s)
      ipcRenderer.on('bauer:bubble', l)
      return () => ipcRenderer.removeListener('bauer:bubble', l)
    },
    onSubject: (cb) => {
      const l = (_e: unknown, r: Parameters<typeof cb>[0]): void => cb(r)
      ipcRenderer.on('bauer:subject', l)
      return () => ipcRenderer.removeListener('bauer:subject', l)
    },
    onInk: (cb) => {
      const l = (_e: unknown, op: Parameters<typeof cb>[0]): void => cb(op)
      ipcRenderer.on('bauer:ink', l)
      return () => ipcRenderer.removeListener('bauer:ink', l)
    },
    onCursor: (cb) => {
      const l = (_e: unknown, p: Parameters<typeof cb>[0]): void => cb(p)
      ipcRenderer.on('bauer:cursor', l)
      return () => ipcRenderer.removeListener('bauer:cursor', l)
    },
    onLayer: (cb) => {
      const l = (_e: unknown, b: Parameters<typeof cb>[0]): void => cb(b)
      ipcRenderer.on('bauer:layer', l)
      return () => ipcRenderer.removeListener('bauer:layer', l)
    },
    inkEvent: (msg) => ipcRenderer.send('bauer:window', { type: 'inkEvent', msg }),
    onPress: (cb) => {
      const l = (_e: unknown, p: { x: number; y: number }): void => cb(p)
      ipcRenderer.on('bauer:press', l)
      return () => ipcRenderer.removeListener('bauer:press', l)
    },
    onPen: (cb) => {
      const l = (_e: unknown, p: Parameters<typeof cb>[0]): void => cb(p)
      ipcRenderer.on('bauer:pen', l)
      return () => ipcRenderer.removeListener('bauer:pen', l)
    },
    penDone: (rect) => ipcRenderer.send('bauer:window', { type: 'penDone', rect }),
    penCancel: () => ipcRenderer.send('bauer:window', { type: 'penCancel' }),
    lookMark: (n) => ipcRenderer.send('bauer:window', { type: 'lookMark', n }),
    lineSaid: (id) => ipcRenderer.send('bauer:window', { type: 'lineSaid', id }),
    cardAt: (r) => ipcRenderer.send('bauer:window', { type: 'cardAt', x: r.x, y: r.y, w: r.width, h: r.height }),
    onOrbGo: (cb) => {
      const l = (_e: unknown, s: Parameters<typeof cb>[0]): void => cb(s)
      ipcRenderer.on('bauer:orbGo', l)
      return () => ipcRenderer.removeListener('bauer:orbGo', l)
    },
    onEmote: (cb) => {
      const l = (_e: unknown, s: Parameters<typeof cb>[0]): void => cb(s)
      ipcRenderer.on('bauer:emote', l)
      return () => ipcRenderer.removeListener('bauer:emote', l)
    }
  }
}

contextBridge.exposeInMainWorld('api', api)
