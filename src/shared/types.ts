
// Types shared by the main process, preload and the React UI.

import type { CloudApi } from './cloud'

/** Oculus Dei (God's Eye View) on this PC: not installed → installing → stopped ⇄ running. */
export interface OculusState {
  phase: 'absent' | 'installing' | 'stopped' | 'starting' | 'running' | 'error'
  step?: string // what's happening right now
  message?: string // what went wrong
  version?: string // short commit id
  url?: string // the local server, while running
  updateAvailable?: string // short id of a newer version on GitHub
  packs?: string[] // Armillary additions in place (e.g. Singapore traffic cameras)
  packsSkipped?: string[] // additions this version of God's Eye View can't take
  ltaKey?: boolean // an LTA DataMall key is saved (all Singapore cameras)
}
export interface OculusRect {
  x: number
  y: number
  width: number
  height: number
}

export type UpdateState =
  | { status: 'idle' | 'checking' | 'none' | 'dev' }
  | { status: 'downloading'; version: string; percent: number }
  | { status: 'ready'; version: string }
  | { status: 'error'; message: string }

/** Columns every syncable table has (see docs/SCHEMA.md). */
export interface BaseRow {
  id: string // UUID
  created_at: string // ISO-8601 UTC
  updated_at: string // ISO-8601 UTC, used for last-write-wins sync
  deleted_at: string | null // soft delete: set instead of removing the row
  owner_id: string // profile that owns the row
}

export interface Module extends BaseRow {
  code: string
  name: string
  color: string
  term: string
  credits: number | null
  target_grade: number | null // percent, e.g. 70
  archived: number // 0 | 1
  sort: number
  final_grade: number | null // optional override, e.g. from a transcript (percent)
}

export interface Week extends BaseRow {
  module_id: string
  number: number
  title: string
  start_date: string | null // YYYY-MM-DD
}

export type MaterialKind = 'pdf' | 'html' | 'slides' | 'other'

export interface Material extends BaseRow {
  module_id: string | null // null = unsorted ("Other" in the library)
  week_id: string | null // null = in the module but no week yet
  title: string
  kind: MaterialKind
  file_name: string // original file name
  local_path: string | null // path relative to the app data folder
  size_bytes: number
  sha256: string | null
  sync_file: number // 0 | 1 — opt-in cloud upload (Phase 5)
  storage_path: string | null // cloud storage key (Phase 5)
  sort: number
  category: MaterialCategory
  starred_until: string | null // starred until then (far future = until removed)
}

/** How a file or note is filed inside a week. */
export type MaterialCategory = 'notes' | 'worksheet'

export type AssessmentKind = 'exam' | 'assignment' | 'quiz' | 'presentation' | 'lab' | 'other'

export interface Assessment extends BaseRow {
  module_id: string
  title: string
  kind: AssessmentKind
  due_at: string | null // ISO UTC
  weight_pct: number | null
  score_pct: number | null
  is_final: number // 0 | 1
  auto_revision: number // 0 | 1 (Phase 3)
}

export interface CalEvent extends BaseRow {
  title: string
  start_at: string // ISO UTC, or YYYY-MM-DD when all_day
  end_at: string // exclusive end; same format rules as start_at
  all_day: number
  color: string | null
  notes: string
  task_id: string | null
  module_id: string | null
  assessment_id: string | null
}

export interface CalendarSubscription extends BaseRow {
  name: string
  url: string
  color: string
  enabled: number
  last_fetched_at: string | null
  last_error: string | null
}

/** Cached occurrence from an ICS feed. Local-only, rebuilt on every refresh. */
export interface SubscriptionEvent {
  id: string
  subscription_id: string
  uid: string
  title: string
  start_at: string
  end_at: string
  all_day: number
  location: string | null
}

export type Mode = 'study' | 'work' | 'life' | 'dev'

export interface Profile extends BaseRow {
  username: string | null
  display_name: string
  mode: Mode
  enabled_modes: string // JSON Mode[]: the categories shown in the sidebar
  currency: string // e.g. "GBP" ('' = from the system locale)
  devkit: number // 1 once the DevKit category has been unlocked
  grade_scale: string | null
  target_gpa: number | null
  leaderboard_opt_in: number
  partner_id: string | null // a person (people table) shown on the Partner page
  partner_label: string // what to call them: Partner, Girlfriend, Boyfriend…
}

export interface Client extends BaseRow {
  name: string
  color: string
  notes: string
  archived: number
}

export type ProjectStatus = 'active' | 'on_hold' | 'done'

export interface Project extends BaseRow {
  title: string
  description: string
  mode: Mode
  status: ProjectStatus
  deadline: string | null // ISO UTC
  color: string
  module_id: string | null
  client_id: string | null
  sort: number
  // DevKit projects
  kind: string // 'game' | 'ai' | 'tool' | 'web' | 'other'
  stage: string // 'idea' | 'prototype' | 'building' | 'polish' | 'shipped' | 'paused'
  repo_url: string
  links: string // JSON {title,url}[]
  tech: string // comma-separated
}

export interface Milestone extends BaseRow {
  project_id: string
  title: string
  due_at: string | null
  done_at: string | null
  sort: number
}

export type TaskStatus = 'inbox' | 'todo' | 'doing' | 'done'

export interface Task extends BaseRow {
  title: string
  notes: string
  mode: Mode
  status: TaskStatus
  priority: number // 0 none, 1 low, 2 medium, 3 high
  due_at: string | null // ISO UTC
  labels: string // JSON array of strings
  parent_task_id: string | null // set = this is a subtask
  project_id: string | null
  milestone_id: string | null
  module_id: string | null
  assessment_id: string | null
  client_id: string | null
  today_date: string | null // YYYY-MM-DD when in that day's Top 3
  today_rank: number | null // 1..3
  sort: number
  completed_at: string | null
}

export interface FocusSession extends BaseRow {
  kind: 'focus'
  started_at: string
  ended_at: string | null
  planned_minutes: number
  focused_seconds: number
  completed: number
  mode: Mode | null
  task_id: string | null
  module_id: string | null
  project_id: string | null
  shared_timer_id: string | null
  language_id: string | null
}

export type LanguageSkill = 'listening' | 'speaking' | 'reading' | 'writing' | 'vocab' | 'grammar'

export interface LanguageResource {
  title: string
  url: string
}

export interface Language extends BaseRow {
  name: string
  native_name: string
  code: string // ISO 639-1, e.g. 'ja'
  flag: string
  color: string
  level: string // 'A0' (just starting) … 'C2'
  target_level: string
  target_date: string | null // YYYY-MM-DD, e.g. an exam date
  daily_goal_min: number
  deck_id: string | null // the language's vocabulary flashcard deck
  resources: string // JSON LanguageResource[]
  why: string
  active: number
  sort: number
}

export interface LanguageLog extends BaseRow {
  language_id: string
  date: string // YYYY-MM-DD (local)
  minutes: number
  skill: LanguageSkill
  activity: string
}

export interface Habit extends BaseRow {
  name: string
  emoji: string
  color: string
  days_per_week: number
  archived: number
  sort: number
}

export interface HabitCheck extends BaseRow {
  habit_id: string
  date: string // YYYY-MM-DD (local)
}

export type SlotKind = 'lecture' | 'tutorial' | 'lab' | 'seminar' | 'other'

/** A weekly recurring class. Shown on the calendar for every matching week. */
export interface TimetableSlot extends BaseRow {
  module_id: string
  kind: SlotKind
  weekday: number // 1 = Monday … 7 = Sunday
  start_time: string // HH:MM local
  end_time: string
  location: string
  valid_from: string | null // YYYY-MM-DD (term start)
  valid_to: string | null // YYYY-MM-DD (term end)
}

export interface Note extends BaseRow {
  starred_until: string | null // starred until then (far future = until removed)
  title: string
  content: string // TipTap JSON document
  plain_text: string // for search
  kind: 'note' | 'meeting'
  mode: Mode
  module_id: string | null
  week_id: string | null
  project_id: string | null
  client_id: string | null
  meeting_at: string | null // ISO, meeting notes only
  pinned: number
  category: MaterialCategory
}

export interface Mindmap extends BaseRow {
  title: string
  mode: Mode
  module_id: string | null
  sources: string // JSON: what a generated map was made from
}

export type NodeLinkType = 'module' | 'note' | 'task'

export interface MindmapNode extends BaseRow {
  mindmap_id: string
  label: string
  x: number
  y: number
  color: string | null
  link_type: NodeLinkType | null
  link_id: string | null
  kind: '' | 'center' | 'branch' | 'leaf' | 'source' | 'theme' | 'group'
  detail: string // longer text (e.g. the sentence a point came from)
  url: string // web source (articles)
  source: string // which document it came from
  collapsed: number // children hidden
}

export interface MindmapEdge extends BaseRow {
  mindmap_id: string
  source_node_id: string
  target_node_id: string
  label: string
  kind: '' | 'related' // '' = branch (parent → child); related = cross-link
}

export interface FlashcardDeck extends BaseRow {
  name: string
  module_id: string | null
}

export interface Flashcard extends BaseRow {
  deck_id: string
  front: string
  back: string
  ease: number // SM-2 ease factor (starts at 2.5)
  interval_days: number
  repetitions: number
  due_at: string | null // null = new card, due now
  last_reviewed_at: string | null
}

export interface Video extends BaseRow {
  url: string
  youtube_id: string
  title: string
  author: string
  thumbnail_url: string | null
  start_seconds: number
  tags: string // JSON array
  notes: string
  mode: Mode
  module_id: string | null
}

export interface InboxItem extends BaseRow {
  text: string
  processed_at: string | null
  converted_to_type: 'task' | 'note' | null
  converted_to_id: string | null
}

/** The garden game's save, under "garden" (main/garden.ts). A Pixel Quest save beside it is kept but never read. */
export interface GameRow extends BaseRow {
  currency: number
  state: string
}

/** A document picked for import (old .doc/.ppt already converted to .docx/.pptx). */
export interface MaterialPlace {
  moduleId: string | null
  weekId: string | null
  category?: MaterialCategory // Notes (default) or Worksheet
}

export interface PickedDoc {
  name: string
  ext: string // docx | pptx | pdf | html | md | txt | odt | odp
  data: Uint8Array
}

/** Result of oEmbed lookups (title/thumbnail) for YouTube or Spotify links. */
export interface EmbedInfo {
  title: string
  author: string
  thumbnail_url: string | null
}

export interface SearchResult {
  type: 'task' | 'note' | 'module' | 'project' | 'client' | 'assessment' | 'material' | 'flashcard' | 'video' | 'event' | 'inbox' | 'mindmap' | 'deck'
  id: string
  title: string
  snippet: string
  parent_id: string | null // module for assessment/material, deck for flashcard, mindmap for node
}

export interface SpotifyLink {
  url: string
  title: string
  thumbnail_url: string | null
}

/** One row of a grade scale: at or above `min` percent you get `label` / `points`. */
export interface GradeBand {
  min: number
  label: string
  points: number
}

/** Maps each table the UI may read/write through the generic API to its row type. */
export interface TableMap {
  profiles: Profile
  modules: Module
  weeks: Week
  materials: Material
  assessments: Assessment
  events: CalEvent
  calendar_subscriptions: CalendarSubscription
  clients: Client
  projects: Project
  milestones: Milestone
  tasks: Task
  focus_sessions: FocusSession
  timetable_slots: TimetableSlot
  notes: Note
  mindmaps: Mindmap
  mindmap_nodes: MindmapNode
  mindmap_edges: MindmapEdge
  flashcard_decks: FlashcardDeck
  flashcards: Flashcard
  videos: Video
  inbox_items: InboxItem
  game_state: GameRow
  languages: Language
  language_logs: LanguageLog
  habits: Habit
  habit_checks: HabitCheck
  exam_papers: ExamPaper
  quiz_questions: QuizQuestion
  paper_attempts: PaperAttempt
  journal_entries: JournalEntry
  media_items: MediaItem
  money_entries: MoneyEntry
  budgets: Budget
  savings_goals: SavingsGoal
  lang_items: LangItem
  feeds: Feed
  saved_items: SavedItem
  predictions: Prediction
  devlogs: Devlog
  experiments: Experiment
  photos: Photo
  recall_cards: RecallCard
  people: Person
  person_facts: PersonFact
  moments: Moment
  plans: Plan
  weekly_reviews: WeeklyReview
  devices: Device
  bauer_log: BauerLogEntry
}

export type FeedTopic = 'ai' | 'geo' | 'politics' | 'philosophy' | 'tech' | 'games' | 'science' | 'other'

export interface Feed extends BaseRow {
  name: string
  url: string
  topic: FeedTopic
  lean: string // politics: 'left' | 'lean-left' | 'centre' | 'lean-right' | 'right' | 'libertarian' | 'mixed'
  enabled: number
  sort: number
}

/** A fetched article (kept on this PC only). */
export interface FeedItem {
  id: string
  feed_id: string
  guid: string
  title: string
  link: string
  author: string
  summary: string
  published_at: string
  fetched_at: string
  read_at: string | null
  // joined from the feed
  feed_name: string
  topic: FeedTopic
  lean: string
}

export interface SavedItem extends BaseRow {
  url: string
  title: string
  source: string
  topic: FeedTopic
  lean: string
  summary: string
  published_at: string | null
  notes: string
  status: 'later' | 'read' | 'archived'
}

export interface Prediction extends BaseRow {
  question: string
  probability: number // 1–99 (%)
  topic: FeedTopic
  resolve_by: string | null // YYYY-MM-DD
  outcome: 0 | 1 | null
  resolved_at: string | null
  reasoning: string
}

export interface Devlog extends BaseRow {
  project_id: string
  date: string
  kind: 'log' | 'win' | 'blocker' | 'idea'
  content: string
}

export interface Experiment extends BaseRow {
  project_id: string
  name: string
  date: string
  hypothesis: string
  config: string
  metric_name: string
  metric_value: number | null
  result: string
  status: 'planned' | 'running' | 'done' | 'failed'
}

export interface FeedStatus {
  refreshing: boolean
  lastRefresh: string | null
  errors: Record<string, string> // feed id → problem
}

export interface RepoInfo {
  full_name: string
  description: string
  stars: number
  forks: number
  open_issues: number
  language: string
  pushed_at: string
  html_url: string
  commits: { sha: string; message: string; date: string; url: string }[]
}

export type PaperKind = 'past_paper' | 'mark_scheme' | 'mock' | 'practice' | 'other'

export interface ExamPaper extends BaseRow {
  module_id: string | null
  title: string
  kind: PaperKind
  year: string
  paired_id: string | null // the mark scheme for a paper (or the paper for a mark scheme)
  duration_min: number | null
  total_marks: number | null
  file_name: string
  local_path: string | null
  size_bytes: number
  sha256: string | null
  sync_file: number
  storage_path: string | null
  notes: string
  sort: number
}

export interface QuizQuestion extends BaseRow {
  paper_id: string | null
  module_id: string | null
  number: string // "3(b)"
  prompt: string
  kind: 'mcq' | 'open'
  options: string // JSON string[]
  answer: string
  marks: number | null
  topic: string
  sort: number
  times_seen: number
  times_right: number
  ease: number
  interval_days: number
  repetitions: number
  due_at: string | null
}

export interface PaperAttempt extends BaseRow {
  paper_id: string | null
  module_id: string | null
  kind: 'timed' | 'quiz'
  date: string
  duration_sec: number
  score: number | null
  max_score: number | null
  notes: string
}

export interface JournalEntry extends BaseRow {
  date: string // YYYY-MM-DD, one per day
  mood: number | null // 1–5
  energy: number | null // 1–5
  sleep_hours: number | null
  gratitude: string // newline-separated
  content: string
  tags: string // JSON string[]
  title: string // the day's headline
  details: string // JSON JournalDetails
}

/** The small details of a day in the journal. */
export interface JournalDetails {
  weather?: string
  place?: string
  with?: string
  song?: string
  highlight?: string
  food?: string
}

/** A picture attached to a journal day or a shared moment. The file lives in the app data folder. */
export interface Photo extends BaseRow {
  parent_table: 'journal_entries' | 'moments'
  parent_id: string
  local_path: string | null
  width: number
  height: number
  size_bytes: number
  caption: string
  sync_file: number
  storage_path: string | null
  sort: number
}

/** One "page" of a module (a PDF page or a chunk of a note/document) in the active recall rotation. */
export interface RecallCard extends BaseRow {
  module_id: string
  source_table: 'notes' | 'materials'
  source_id: string
  locator: number // page (PDF) or chunk number, from 0
  label: string
  box: number // Leitner box: 0 new … 5 well known
  due_on: string | null // YYYY-MM-DD
  last_result: 'got' | 'partly' | 'missed' | null
  reviews: number
  last_reviewed_at: string | null
}

export type PersonKind = 'partner' | 'friend' | 'family' | 'other'

export interface Person extends BaseRow {
  name: string
  kind: PersonKind
  relation: string // "best friend", "sister", "uni"…
  emoji: string
  color: string
  birthday: string | null // YYYY-MM-DD (year may be 0000 when unknown)
  anniversary: string | null // YYYY-MM-DD
  how_met: string
  love_language: string
  contact_every_days: number | null
  last_contact_on: string | null
  notes: string
  pinned: number
  archived: number
  sort: number
}

/** A small detail worth remembering about someone (likes, sizes, gift ideas…). */
export interface PersonFact extends BaseRow {
  person_id: string
  category: string
  text: string
  sort: number
}

/** Something you did together, a check-in, or a note of appreciation. */
export interface Moment extends BaseRow {
  person_id: string | null
  kind: 'memory' | 'checkin' | 'appreciation'
  date: string
  title: string
  story: string
  place: string
  rating: number | null
}

/** One of your devices. A PC sharing files over Wi-Fi lists where to reach it and its key. */
export interface Device extends BaseRow {
  name: string
  platform: string // 'windows' | 'android'
  lan_port: number | null
  lan_addresses: string // JSON string[] of local network IPv4 addresses
  lan_key: string // base64 32-byte key (requests are signed and replies encrypted with it)
  last_seen: string | null
}

/** A date or hangout: an idea, something planned, or something done. */
export interface Plan extends BaseRow {
  person_id: string | null
  idea_id: string
  title: string
  category: string
  date: string | null
  status: 'idea' | 'planned' | 'done'
  place: string
  cost: string
  notes: string
}

/** Your reflection on one week (Monday = week_start). */
export interface WeeklyReview extends BaseRow {
  week_start: string // YYYY-MM-DD (a Monday)
  rating: number | null // 1–5
  wins: string
  lessons: string
  next_focus: string
}

/** One thing Bauer did on his own, with what's needed to undo it (this device only, not synced). */
export interface BauerLogEntry extends BaseRow {
  said: string // what you said (or typed)
  reply: string // what Bauer answered
  actions: string // JSON: { icon, verb, text, detail }[]
  undo: string // JSON: UndoStep[]
  source: string // 'voice' | 'typed' | 'pad'
  brain: string // 'ai' (the local model understood it) | 'rules'
  undone_at: string | null
}
export type UndoStep = { op: 'created'; table: TableName; id: string } | { op: 'updated'; table: TableName; id: string; before: Record<string, unknown> } | { op: 'deleted'; table: TableName; id: string }

/** Bauer's brain on the PC (a local AI model). */
export interface AiStatus {
  installed: boolean // the brain (understands speech)
  eyes: boolean // the eyes (looks at what you circle on screen)
  downloading: boolean
  downloadingEyes: boolean
  progress: number // 0..1
  sizeMb: number
  eyesSizeMb: number
  error: string | null
  running: boolean
}
export type AiPart = { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }
export type AiMessage = { role: 'system' | 'user' | 'assistant'; content: string | AiPart[] }

/** A card Bauer puts beside your screen ("explain black holes", circle-and-ask answers). */
export interface BauerCard {
  id: string
  kind: 'summary' | 'photo' | 'points' | 'timeline' | 'answer' | 'steps' | 'chart' | 'quiz' | 'diagram'
  title: string
  body?: string
  image?: string // data: URL
  items?: { label: string; detail?: string; value?: number }[]
  unit?: string // chart: what the numbers are (e.g. "°C", "% of energy")
  quiz?: { q: string; options: string[]; answer: number; why?: string }[]
  svg?: string // diagram: a small drawing (shapes only), shown in Nova's pixel style
  source?: string // e.g. "Wikipedia"
  link?: string // https link to read more
}

/** A live lesson, step by step, into Nova's cards window (and the brief source page beside them). */
export type LiveOp =
  | { op: 'start'; source: { title: string; url: string; image: string | null; sentences: string[] } | null }
  | { op: 'card'; card: BauerCard }
  | { op: 'item'; id: string; item: { label: string; detail?: string; value?: number } }
  | { op: 'quiz'; id: string; q: { q: string; options: string[]; answer: number; why?: string } }
  | { op: 'mark'; n: number; tag: string } // underline sentence n of the source page, with a tag and an arrow
  | { op: 'look'; id: string } // Nova is talking about this card: the globe floats over beside it
  | { op: 'end' }
export interface WikiSummary {
  title: string
  extract: string
  image: string | null // data: URL
  url: string
}
export type OrbState = 'idle' | 'listening' | 'thinking' | 'done' | 'error'

export type MediaKind = 'book' | 'film' | 'show' | 'anime' | 'game' | 'podcast'
export type MediaStatus = 'want' | 'doing' | 'done' | 'dropped'

export interface MediaItem extends BaseRow {
  kind: MediaKind
  title: string
  creator: string
  status: MediaStatus
  progress: number // pages / episodes / hours
  total: number | null
  rating: number | null
  notes: string
  started_at: string | null
  finished_at: string | null
  color: string
  sort: number
}

export interface MoneyEntry extends BaseRow {
  date: string
  amount: number // always positive; kind says which way
  kind: 'expense' | 'income'
  category: string
  note: string
}

export interface Budget extends BaseRow {
  category: string
  monthly: number
}

export interface SavingsGoal extends BaseRow {
  name: string
  target: number
  saved: number
  deadline: string | null
  color: string
  sort: number
}

export interface LangItem extends BaseRow {
  language_id: string
  kind: string // 'kana' | 'word' | 'phrase' | 'number' | 'tone'
  item_key: string
  seen: number
  correct: number
  streak: number
  last_at: string | null
}
export type TableName = keyof TableMap

export type Where = Record<string, string | number | null>

export interface AssessmentWithModule extends Assessment {
  module_code: string
  module_name: string
  module_color: string
}

export interface CalendarRange {
  events: (CalEvent & { task_status: TaskStatus | null })[]
  external: (SubscriptionEvent & { color: string; subscription_name: string })[]
  assessments: AssessmentWithModule[]
  tasks: Task[] // open tasks with a due date in range (current mode)
  classes: ClassOccurrence[] // timetable slots expanded into this range (study mode)
}

export interface ClassOccurrence {
  id: string // slot id + date
  slot_id: string
  module_id: string
  title: string
  start_at: string // ISO
  end_at: string
  location: string
  color: string
}

/** One row of the "Upcoming deadlines" panel: an assessment or a task. */
export interface Deadline {
  kind: 'assessment' | 'task'
  id: string
  title: string
  due_at: string
  color: string
  subtitle: string
  module_id: string | null
  weight_pct: number | null
}

// ---------- Focus timer (lives in the main process so it runs while hidden) ----------

export type TimerPhase = 'focus' | 'short_break' | 'long_break'

export interface TimerSettings {
  focusMin: number
  shortMin: number
  longMin: number
  longEvery: number // long break after this many focus rounds
  autoStartBreaks: boolean
  autoStartFocus: boolean
}

export interface TimerContext {
  taskId: string | null
  moduleId: string | null
  projectId: string | null
  languageId?: string | null
}

export interface TimerState extends TimerContext {
  phase: TimerPhase
  running: boolean
  endsAt: number | null // epoch ms while running
  remainingMs: number // while paused/idle
  durationMs: number
  roundsDone: number // focus rounds finished in the current cycle
  sessionId: string | null // focus_sessions row being recorded
}

/** Voice briefings ("Hey Bauer"). */
/** One thing on Nova's own list: something you said you'd do, or a reminder. */
export type NovaPromise = { id: string; text: string; due: number | null; when: string; done: boolean; overdue: boolean; kind: string; repeat: string | null }

export type VoiceState = 'off' | 'loading' | 'armed' | 'listening' | 'thinking' | 'review' | 'error'
export interface VoiceStatus {
  installed: boolean // speech models downloaded on this device
  downloading: boolean
  progress: number // 0..1
  sizeMb: number
  error: string | null
  state: VoiceState
}
export type VoiceCommand =
  | { type: 'listen'; ptt?: boolean; hear?: boolean }
  | { type: 'conversation'; on: boolean }
  | { type: 'config'; wake: boolean; sensitivity: number; ears?: boolean; name?: NovaName }
  | { type: 'stop' }
  | { type: 'wake' } // the new ears heard "Hey <name>"
  | { type: 'finish' } // talk key released: stop recording and write it down
  | { type: 'cancel' } // talk key turned into a shortcut: forget it
  | { type: 'type' } // Ctrl+Shift tapped: open the typing box
  | { type: 'say'; text: string; id?: number } // say this (a walkthrough step / a lesson beat); with an id, report back when finished
  | { type: 'confirm'; id: number; question: string } // hands: ask before doing something
  | { type: 'hush' } // Esc in any app: stop talking now
  | { type: 'record'; on: boolean; sourceId?: string } // tutor mode: record the lesson (that screen and Nova's voice), or stop

/** Nova's new ears (Parakeet + wake word), PC only. */
export interface EarsStatus {
  installed: boolean
  downloading: boolean
  progress: number // 0..1
  sizeMb: number
  error: string | null
}

export type NovaName = 'Nova' | 'Atlas' | 'Onyx' | 'Bauer'
export type NovaBrain = 'auto' | 'haiku' | 'sonnet' | 'opus'
export type NovaEffort = 'low' | 'medium' | 'high'
/** What a request is for, so Auto can pick the right model. */
/** A lesson taken in tutor mode (Nova's Lessons tab). */
export type LessonSummary = {
  id: string
  title: string
  module: string | null
  started: number
  ended: number | null
  kind: 'slides' | 'pdf'
  source: string
  stops: number
  taught: number
  checks: { right: number; total: number }
  shaky: number
  pack: { made: boolean; noteId?: string; mindmapId?: string; deck?: string; score?: number; outOf?: number; testAt?: number } | null
  replay: boolean
}
export type LessonTestPack = {
  made: number
  module: { id: string; name: string } | null
  notes: { topic: string; title: string; idea: string; analogy: string; realUse: string; why: string; points: string[] }[]
  test: { mcq: { q: string; options: string[]; answer: number; why: string; topic: string }[]; saq: { q: string; points: string[]; model: string; topic: string }[] }
  mindmap: { root: string; topics: { name: string; ideas: string[] }[] }
  noteId?: string
  mindmapId?: string
  deck?: string
  taken?: { at: number; mcq: (number | null)[]; saq: { answer: string; hit: boolean[]; feedback: string }[]; score: number; outOf: number }
}
export type LessonDetail = Omit<LessonSummary, 'pack'> & {
  stopsList: { n: number; topic: string; idea: string; slides: number[] }[]
  checksList: { question: string; kind: 'choice' | 'say'; options?: string[]; answer: string; given?: string; correct?: boolean; missed?: string; topic: string }[]
  shakyList: { topic: string; idea: string; fix: string; fixed?: boolean }[]
  transcript: { who: 'nova' | 'you'; text: string; at: number }[]
  pack: LessonTestPack | null
}
export type PracticeQ = { q: string; topic: string; idea: string; points: string[]; model: string; lessonId: string }
export type LessonMapData = {
  modules: { name: string; examIn?: number; topics: { topic: string; status: 'solid' | 'shaky' | 'taught' | 'new'; lessons: { id: string; title: string }[]; noteId?: string; mindmapId?: string; deck?: string }[] }[]
  due: { tests: { id: string; title: string }[]; shaky: { id: string; title: string; topic: string; idea: string }[]; later: number }
}

/** Tutor mode's lesson window (main/lessonWindow.ts). */
export type LessonWindowState = { id: string; title: string; kind: 'slides' | 'pdf'; count: number; page: number; beside: number | null; seen: number[]; paused: boolean; check: { question: string; kind: 'choice' | 'say'; options: string[]; picked: number | null; right: number | null } | null; replay?: { title?: string; chapters?: string[]; chapter?: number; done?: boolean; you?: string | null; paused?: boolean } | null }

export type AiPurpose = 'act' | 'chat' | 'explain' | 'look'

/** Nova's Claude connection (Anthropic's own Claude Code program, signed in with your Claude plan). */
export interface ClaudeStatus {
  installed: boolean // Claude Code is downloaded
  downloading: boolean
  progress: number // 0..1
  sizeMb: number
  signingIn: boolean
  signedIn: boolean
  plan: string | null // 'pro', 'max', … when known
  /** Your plan's usage windows (0–100 %), as last reported by Claude. */
  usage: { fiveHour: number | null; sevenDay: number | null; fiveHourResets: string | null; sevenDayResets: string | null; at: string } | null
  paused: string | null // why Nova isn't using Claude right now (limit reached, extra usage, …)
  last: { model: string; effort: string; ms: number; costUsd: number; at: string } | null
  monthCostUsd: number // what Nova's Claude use this month would cost at API prices (a guide to how heavy it is)
  sessionCostUsd?: number
  sessionFiveHourPct?: number
  sessionSevenDayPct?: number
  sessionEstFiveHourPct?: number
  sessionEstSevenDayPct?: number
  activities?: ClaudeActivity[]
  error: string | null
}

export interface ClaudeActivity {
  id: string
  label: string
  kind: 'quiz' | 'tutor' | 'explain' | 'chat' | 'search' | 'pack' | 'other'
  groupKey?: string
  model: string
  effort: string
  turns: number
  ms: number
  at: string
  fiveHourPct: number | null
  sevenDayPct: number | null
  estFiveHourPct: number
  estSevenDayPct: number
  costUsd: number
}

export interface SavedQuizQuestion {
  id: string
  prompt: string
  kind: 'radio' | 'checkbox' | 'text' | 'select' | 'richtext'
  options: string[]
  chosen: string[]
  images: string[]
  note: string
  ease: number
  repetitions: number
  interval_days: number
  due_at: string
  last_reviewed_at?: string
}

export interface SavedQuiz {
  id: string
  title: string
  course: string
  url: string
  startedAt: string
  submittedAt?: string
  score?: string
  questions: SavedQuizQuestion[]
}

export interface Prefs {
  closeToTray: boolean
  launchAtLogin: boolean
  notifyDeadlines: boolean
  notifyTimer: boolean
  quickCaptureShortcut: string // Electron accelerator, '' = off
  spotifyLinks: SpotifyLink[]
  syncAllFiles?: boolean // upload every course file (so they open on your phone too)
  oculusDei?: boolean // the Oculus Dei tab is unlocked on this PC (type OCULUSDEI)
  lanShare?: boolean // PC: let your phone fetch files from this PC over Wi-Fi
  lanAutoFetch?: boolean // phone: copy missing files from your PC whenever it's on the same Wi-Fi (default on)
  notifyBudgets?: boolean // a category reaches 80% / 100% of its monthly budget (default on)
  notifyPeople?: boolean // birthdays and anniversaries, with gift ideas (default on)
  notifyCheckin?: boolean // evening check-in nudge and Sunday weekly review (default on)
  voiceWake?: boolean // listen for "Hey Bauer" (PC: while Armillary runs, even in the tray)
  voiceSensitivity?: number // 0–100, how readily "Hey Bauer" is accepted (default 50)
  bauerConfirm?: boolean // show the checklist before Bauer changes anything (default off: he just does it, with Undo)
  bauerTalk?: boolean // Bauer says out loud what he did (default on)
  bauerOrb?: boolean // PC: Bauer floats at the edge of the screen (default on)
  bauerOnlyWhenOpen?: boolean // Bauer stops listening and leaves the screen when Armillary is closed (default on)
  sky?: 'nebula' | 'blackhole' | 'galaxy' | 'off' // the live sky behind every page (default nebula)
  // Nova (the assistant, formerly Bauer)
  novaName?: NovaName // what you call it; the wake word follows (default Nova)
  novaBrain?: NovaBrain // which Claude model thinks (default auto)
  novaEffort?: NovaEffort // how hard it thinks when a model is picked by hand (default medium)
  novaOffline?: boolean // fall back to the model on this PC when Claude can't answer (default on)
  novaNoExtra?: boolean // never use paid extra usage on your Claude account (default on)
  novaCap?: number // pause Claude when your weekly Claude usage reaches this % (default 80)
  novaSounds?: boolean // Roamies' little sound effects on the globe, drawings and agents (default on)
  novaRecord?: boolean // tutor mode records each lesson (screen and Nova's voice) into Documents\Nova Lessons (default on)
  novaPages?: boolean // Nova may turn the pages of the slide deck or PDF you have open, and scroll a page to what it's showing you (default on)
  novaAgents?: 'auto' | 'haiku' | 'sonnet' // which model background agents use (auto: Sonnet to make things, Haiku otherwise)
  novaChatDepth?: 'auto' | 'quick' | 'deeper' // chats: Nova goes deeper (Sonnet) by itself for a heart-to-heart (auto), or always quick / always deeper
  novaAutoNotes?: boolean // every explanation Nova draws for is added to the day's "Nova notes" page (default off)
  novaTutorBrain?: 'haiku' | 'sonnet' // tutor mode's model: Sonnet (the default, the best teacher) or Haiku (much cheaper)
  novaTutorDepth?: 'standard' | 'thorough' // tutor mode: standard (Sonnet, low effort) or thorough (medium effort: more cards, rings and links, slower)
  novaTutorLayout?: 'live' | 'split' | 'stage' // live: Nova teaches on their own open slides (turning pages, ringing them; the default; when a slide fills the screen, their window moves aside by itself). split: their window moved to the left from the start. stage: the study board. // tutor mode: their slide big on the study board with the cards beside it (stage, the default), or their own slides window moved to the left of the screen (split)
  novaCaptions?: boolean // while it draws, what it says shows as captions at the bottom of the screen (off: in its speech bubble, the default)
  novaTeachSpeedSet?: boolean // they moved the teaching speed slider themselves
  novaTeachSpeed?: number // the voice's speed when explaining or teaching (default 0.85, a little slower)
  novaDuck?: boolean // other apps' sound goes quieter while you hold the talk key (default on)
  politeTasks?: boolean // PoliteMall quizzes and assignments become Armillary tasks (default on)
  politeNotify?: boolean // a notification for new PoliteMall announcements, files and grades (default on)
  novaHideIdle?: boolean // the globe disappears when it's not needed and comes back when you talk to it (default off)
  novaVoice?: string // Kokoro voice (default af_heart)
  novaDiary?: boolean // 10 pm: Nova asks how the day went and writes the diary (default on)
  novaWeekly?: boolean // Sunday evening: the week ahead and a look back on the week (default on)
  novaBriefEvening?: boolean // the evening wrap-up (and Sunday's week ahead), 7 to 11 pm (default off)
  novaCity?: string // the weather in briefs is for this city (default: from the time zone)
  novaWeather?: boolean // the weather in briefs (default on)
  novaNews?: boolean // the news you watch, in briefs and alerts (default on)
  novaLook?: 'hologram' | 'neural' | 'globe' // how Nova looks: a sphere of light (hologram, the default), a network of pixel nodes, or the globe of points
  novaColor?: 'gold' | 'blue' // the hologram's colour (default blue)
  novaJarvis?: boolean // Jarvis mode (hidden: "initiate Jarvis protocol"): a composed British butler who calls you sir
  novaAddress?: string // what Jarvis mode calls you (default "sir")
  novaWit?: 'off' | 'dry' | 'cheeky' // Jarvis mode's humour (default dry)
  novaVoiceBlend?: 'jarvis' | 'jarvis_deep' | 'jarvis_crisp' // the Jarvis voice's mix of Kokoro's British men (voiceFx.ts)
  novaSpeed?: number // how fast Nova talks, 0.8–1.3 (default 1.05)
  novaOrbSize?: 'small' | 'default' | 'cursor' // the floating orb (default default)
  novaDrift?: boolean // the globe floats around the screen (default on)
  novaFollowUp?: 'off' | 'asked' | 'always' // listen a few seconds after Nova speaks, for your answer (default 'asked': when it asked you something)
  novaBrief?: boolean // a spoken 'here's your day' the first time you're at the PC each morning (default on)
  novaProactive?: boolean // Nova offers things on its own: a quick quiz after a long read, a nudge in a focus session (default on)
  novaEyes?: 'off' | 'auto' // look at your screen when a request needs it (default auto)
  novaWalk?: boolean // walkthroughs wait for your click, then show the next step (default on)
  novaSource?: 'source' | 'none' // teaching something that isn't on your screen: open a brief source page beside the cards (default) or just explain
  novaHands?: 'off' | 'ask' | 'allowed' // pressing buttons / filling fields in your apps (default off)
  novaConnectors?: boolean // "draft a document…" may use your claude.ai connectors, asking first (default off)
  novaShareStats?: boolean // let Claude Code send usage statistics and crash reports to Anthropic (default off)
  novaHandsApps?: string[] // apps Nova may use without asking (Windows process names), when novaHands is 'allowed'
}

/** The API the preload script exposes to the UI as window.api. */
export interface Api {
  list<T extends TableName>(table: T, where?: Where, orderBy?: string): Promise<TableMap[T][]>
  get<T extends TableName>(table: T, id: string): Promise<TableMap[T] | null>
  create<T extends TableName>(table: T, values: Partial<TableMap[T]>): Promise<TableMap[T]>
  update<T extends TableName>(table: T, id: string, patch: Partial<TableMap[T]>): Promise<TableMap[T]>
  remove(table: TableName, id: string): Promise<void>
  /** Bring back something that was removed (Bauer's Undo). */
  restore(table: TableName, id: string): Promise<void>

  materials: {
    pickAndImport(weekId: string): Promise<Material[]>
    importPaths(weekId: string, paths: string[]): Promise<Material[]>
    /** Add to a module/week; with null, each file is sorted by its name (or goes to "Other"). */
    pickTo(place: MaterialPlace | null): Promise<Material[]>
    importTo(place: MaterialPlace | null, paths: string[]): Promise<Material[]>
    /** File bytes for the in-app document viewer. */
    read(id: string): Promise<PickedDoc | null>
    /** The real slides as a PDF (made by PowerPoint / LibreOffice on this PC), or null. */
    slidesPdf(id: string): Promise<Uint8Array | null>
    openExternal(id: string): Promise<void>
    showInFolder(id: string): Promise<void>
    /** Real file path of a file dropped onto the window. */
    pathForFile(file: File): string
  }
  photos: {
    /** Store an already-resized picture; returns where it was saved. */
    save(data: Uint8Array): Promise<{ local_path: string; size_bytes: number }>
  }
  calendar: {
    range(startIso: string, endIso: string, mode: Mode): Promise<CalendarRange>
    refreshSubscriptions(id?: string): Promise<void>
    upcomingDeadlines(limit: number, mode: Mode): Promise<Deadline[]>
  }
  profile: {
    get(): Promise<Profile>
    update(patch: Partial<Profile>): Promise<Profile>
  }
  timer: {
    state(): Promise<TimerState>
    start(): Promise<void>
    pause(): Promise<void>
    reset(): Promise<void>
    skip(): Promise<void>
    setContext(ctx: Partial<TimerContext>): Promise<void>
    settings(): Promise<TimerSettings>
    setSettings(patch: Partial<TimerSettings>): Promise<TimerSettings>
    onState(cb: (s: TimerState) => void): () => void
  }
  prefs: {
    get(): Promise<Prefs>
    set(patch: Partial<Prefs>): Promise<Prefs>
  }
  embed: {
    /** Title/author/thumbnail for a YouTube or Spotify link (needs internet). */
    lookup(url: string): Promise<EmbedInfo | null>
    /** Open a Spotify link in the Spotify desktop app (falls back to the browser). */
    openSpotify(url: string): Promise<void>
    /** Open the full Spotify web player in an Armillary window (sign in once; full tracks). */
    openPlayer(url?: string): Promise<{ widevine: boolean }>
  }
  search(query: string): Promise<SearchResult[]>
  capture: {
    hide(): void
    /** Whether the global shortcut could be registered (false = taken by another app). */
    shortcutStatus(): Promise<{ accelerator: string; registered: boolean }>
  }
  papers: {
    pick(moduleId: string | null): Promise<ExamPaper[]>
    importPaths(moduleId: string | null, paths: string[]): Promise<ExamPaper[]>
    /** The paper's contents (for finding questions). */
    doc(id: string): Promise<PickedDoc | null>
    openExternal(id: string): Promise<void>
  }
  feeds: {
    /** Articles from your feeds (newest first). */
    items(opts: { topic?: string; feedId?: string; unread?: boolean; limit?: number; q?: string }): Promise<FeedItem[]>
    unreadCounts(): Promise<Record<string, number>>
    markRead(ids: string[], read: boolean): Promise<void>
    refresh(): Promise<FeedStatus>
    status(): Promise<FeedStatus>
    /** Adds the built-in feed list (first unlock). */
    seedDefaults(): Promise<number>
    /** The web page of an article, for the reader view. */
    article(url: string): Promise<string>
    onChange(cb: () => void): () => void
  }
  github: {
    repo(url: string): Promise<RepoInfo>
  }
  docs: {
    /** File picker for documents to import; returns their bytes. */
    pick(title: string): Promise<PickedDoc[]>
    /** Read dropped files (paths from materials.pathForFile). */
    read(paths: string[]): Promise<PickedDoc[]>
    docxToHtml(data: Uint8Array): Promise<string>
    docxToText(data: Uint8Array): Promise<string>
  }
  /** A row changed in another window (e.g. quick capture). */
  onDbChanged(cb: (table: string) => void): () => void
  /** Account, sync and sharing. */
  cloud: CloudApi
  lan: {
    status(): Promise<{ sharing: boolean; addresses: string[]; port: number | null }>
    peers(): Promise<{ name: string; reachable: boolean }[]>
    fetchNow(): Promise<{ fetched: number; missing: number }>
  }
  oculus: {
    state(): Promise<OculusState>
    onState(cb: (s: OculusState) => void): () => void
    install(): Promise<OculusState>
    start(): Promise<OculusState>
    stop(): Promise<void>
    show(rect: OculusRect): Promise<void>
    hide(): Promise<void>
    openInBrowser(): Promise<void>
    checkUpdate(): Promise<OculusState>
    update(): Promise<OculusState>
    remove(): Promise<OculusState>
    setLtaKey(key: string): Promise<OculusState>
  }
  /** Voice briefings (PC). */
  voice: {
    /** Tutor mode's recording: a piece of the video, and the end of it. */
    recChunk(chunk: Uint8Array): void
    recDone(): void
    recFailed(why: string): void
    status(): Promise<VoiceStatus>
    /** One-time download of the offline speech models. */
    download(): Promise<VoiceStatus>
    /** Open the Bauer panel and start listening now. */
    brief(): Promise<void>
    onStatus(cb: (s: VoiceStatus) => void): () => void
    // Used by the Bauer panel window itself:
    onCommand(cb: (c: VoiceCommand) => void): () => void
    show(height: number, focus?: boolean): void
    hide(): void
    report(state: VoiceState): void
    /** (listening window) finished saying something that was given an id */
    said(id: number): void
  }
  app: {
    dataPath(): Promise<string>
    openDataFolder(): Promise<void>
    version(): Promise<string>
    setFullScreen(on: boolean): Promise<void>
    /** Main asks the UI to write any pending (debounced) edits before closing. */
    onFlushRequest(cb: () => void): () => void
    flushed(): void
    /** Fired when ICS feeds have been re-downloaded. */
    onCalendarUpdated(cb: () => void): () => void
    /** The quick-capture window was just shown (focus the input). */
    onCaptureShow(cb: () => void): () => void
    /** Auto-update status (installed app only). */
    updateState(): Promise<UpdateState>
    checkUpdates(): Promise<UpdateState>
    installUpdate(): Promise<void>
    onUpdate(cb: (s: UpdateState) => void): () => void
    /** Main asks the UI to open a page (e.g. from the tray menu). */
    onNavigate(cb: (page: string) => void): () => void
    /** Open a page in the main window and bring it to the front (used by the Bauer panel). */
    goto(page: string): Promise<void>
    /** Open a website in the normal browser. */
    openUrl(url: string): Promise<void>
  }
  /** Nova's new ears (PC only). */
  ears: {
    status(): Promise<EarsStatus>
    install(): Promise<EarsStatus>
    remove(): Promise<EarsStatus>
    onStatus(cb: (s: EarsStatus) => void): () => void
    /** (listening window) microphone audio while waiting for the wake word */
    feed(samples: Float32Array): void
    /** (listening window) write down a recording */
    transcribe(samples: Float32Array): Promise<string>
  }
  /** Nova's eyes and pointing (PC only). */
  eyes: {
    /** Look at the app you're using and help (points, and walks you through). Returns what to say, or null if the eyes are off. */
    help(text: string, act?: boolean): Promise<string | null>
    /** The window you're using (title and app), or null. */
    window(): Promise<{ title: string; app: string } | null>
    /** Teach a topic live: cards, a diagram, the key bit underlined (on your screen or a source page), spoken as it goes. */
    teach(topic: string, onScreen: boolean, wiki?: string): Promise<string>
    stop(): Promise<void>
    /** (listening window) your answer to a hands question */
    confirm(id: number, ok: boolean): void
  }
  /** Nova's voice (Kokoro, offline; PC only). */
  mouth: {
    status(): Promise<EarsStatus>
    install(): Promise<EarsStatus>
    remove(): Promise<EarsStatus>
    onStatus(cb: (s: EarsStatus) => void): () => void
    /** Speak a short piece of text: returns the audio to play. */
    speak(text: string, voice?: string, speed?: number): Promise<{ samples: Float32Array; sampleRate: number }>
    warm(): Promise<void>
  }
  /** Nova's Claude brain (PC only). */
  /** Nova's conversation (PC): one fast Claude call per request, with Nova's tools, speaking as it streams. */
  /** PoliteMall (Brightspace): you sign in yourself in its window; Armillary reads your courses (read-only). */
  /** GK's space (main/gkspace.ts): the TL;DR of the last 24 hours, and adding YouTube channels and subreddits. */
  gk: {
    tldr(fresh?: boolean): Promise<{ at: number; bullets: { text: string; source: string; link?: string }[] }>
    addSource(kind: 'youtube' | 'reddit', value: string): Promise<string>
  }
  /** (PC) The Workshop's moving parts (main/workshop.ts); the picks themselves are shared/workshop.json. */
  workshop: {
    state(): Promise<{ mine: WorkshopRepo[]; saved: string[]; finds: WorkshopRepo[]; foundAt: number | null; claude: boolean }>
    finds(): Promise<WorkshopRepo[]>
    add(link: string): Promise<WorkshopRepo>
    remove(repo: string): Promise<void>
    save(repo: string, on: boolean): Promise<string[]>
    explain(repo: string): Promise<WorkshopExplained>
  }
  /** (PC) Money beyond logging (main/moneyMore.ts): a receipt photo read into entries, and what's changed. */
  moneyMore: {
    receipt(): Promise<{ added: { amount: number; category: string; note: string; date: string }[]; error?: string } | null>
    insights(): Promise<{ insights: string[]; subscriptions: { name: string; amount: number; next: string }[]; savings: string[] }>
  }
  /** Active recall (main/recallQuiz.ts, recallMake.ts): short quizzes from your modules' weeks. */
  /** (PC only) the Claude chat beside what you're studying (main/studyChat.ts) */
  chat: {
    /** tag: marks this answer's pieces in onText */
    ask(tag: string, id: string | null, question: string, context: import('../main/studyChat').ChatContext, model?: 'haiku' | 'sonnet' | 'opus'): Promise<import('../main/studyChat').ChatThread>
    /** % of this week's Claude used by work that started by itself */
    background(): Promise<number>
    refresher(tag: string, context: import('../main/studyChat').ChatContext): Promise<string>
    weekRefresher(weekId: string): Promise<{ title: string; moduleId: string; text: string } | null>
    /** recall questions from a piece of text; how many were made */
    quiz(text: string, title: string, moduleId: string): Promise<number>
    threads(): Promise<{ id: string; title: string; at: number }[]>
    thread(id: string): Promise<import('../main/studyChat').ChatThread | null>
    remove(id: string): Promise<void>
    onText(cb: (tag: string, text: string) => void): () => void
  }
  /** (PC) what the phone will have for your next day of classes */
  phonePrep(): Promise<import('../main/phonePrep').PrepStatus | null>
  maker: {
    /** makes a page from your files and files it; its material id */
    make(a: { ask: string; moduleId: string | null; weekId: string | null; form?: string; model?: string }): Promise<string>
    change(id: string, ask: string, model?: string): Promise<void>
    undo(id: string): Promise<void>
    spec(id: string): Promise<Omit<import('../maker/spec').Spec, 'js' | 'before'> & { canUndo: boolean }>
    explain(id: string, given: string): Promise<{ grade: 'got' | 'partly' | 'missed'; feedback: string } | null>
    /** a copy anyone can open; where it was saved */
    share(id: string): Promise<string | null>
    onStage(cb: (stage: string) => void): () => void
  }
  garden: {
    view(): Promise<import('./garden').GardenView>
    /** opening the page: what your plants found while you were away */
    visit(): Promise<import('./garden').GardenView>
    plant(): Promise<{ id: string; isNew: boolean; view: import('./garden').GardenView }>
    team(ids: string[]): Promise<import('./garden').GardenView>
    grow(id: string): Promise<import('./garden').GardenView>
    start(kind: 'stage' | 'exam'): Promise<import('./garden').RunSetup>
    finish(id: string, won: boolean): Promise<{ seeds: number; view: import('./garden').GardenView }>
  }
  assign: {
    info(id: string): Promise<{ info: import('../main/assignments').AssignInfo | null; working: string | null; failed: string }>
    plan(id: string): Promise<void>
    /** comments on a draft; pieces arrive on chat.onText, tagged draft:<id> */
    check(id: string, draft: string): Promise<string>
    pickDraft(): Promise<{ name: string; text: string } | null>
    onChanged(cb: () => void): () => void
  }
  recall: {
    overview(): Promise<import('../main/recallQuiz').RecallOverview>
    build(ask: import('../main/recallQuiz').QuizAsk): Promise<import('../main/recallQuiz').RecallQ[]>
    save(results: import('../main/recallQuiz').QuizResult[], o: { size: import('../main/recallQuiz').RecallSize; source: import('../main/recallQuiz').RecallSource; seconds: number }): Promise<{ score: number; max: number }>
    settings(patch?: Partial<import('../main/recallQuiz').RecallSettings>): Promise<import('../main/recallQuiz').RecallSettings>
    /** (PC only) a short answer marked by Nova */
    markSaq(q: { prompt: string; answer: string }, given: string): Promise<{ grade: 'got' | 'partly' | 'missed'; feedback: string }>
    /** (PC only) the questions being prepared */
    status(): Promise<{ pending: number; made: number; working: string | null; paused: string | null }>
    /** (PC only) which courses are filed from PoliteMall, and which get the after-class offer */
    courses(patch?: Partial<{ file: string[]; afterClass: string[] }>): Promise<{ file: string[]; afterClass: string[] }>
    fileNow(): Promise<number>
    /** The quiz Nova asked for (once), or null */
    take(): Promise<import('../main/recallQuiz').QuizAsk | null>
    /** When this phone asks quick quizzes on its own, and the next few times (phoneQuiz.ts) */
    phone(patch?: Partial<import('../main/phoneQuiz').PhoneQuizSettings>): Promise<{ settings: import('../main/phoneQuiz').PhoneQuizSettings; next: import('../main/phoneQuiz').PhoneNudge[] }>
    /** (phone only) a sample reminder in a few seconds; says what happened */
    phoneTest(): Promise<string>
    /** Nova asked for a quiz while the page is open */
    onStart(cb: () => void): () => void
  }
  polite: {
    status(): Promise<PoliteStatus>
    open(): Promise<void>
    sync(): Promise<PoliteStatus>
    signOut(): Promise<void>
    onChanged(cb: (s: PoliteStatus) => void): () => void
    /** The PoliteMall page: what Armillary read (due, new, courses, grades). */
    page(): Promise<unknown>
    /** Brightspace inside the page, over this area (CSS px of the window). */
    show(rect: { x: number; y: number; width: number; height: number }): Promise<void>
    hide(): Promise<void>
    go(url: string): Promise<void>
    back(): Promise<void>
    /** A button on the page (open, teach, summary, flashcards, save, study, course): a message to show, or ''. */
    action(a: { kind: string; courseId: number; topicId?: number; id?: number; name?: string; due?: string }): Promise<string>
    /** What you call a course (by its subject letters, e.g. HBS): the name Nova says, and other names it answers to. */
    setName(stem: string, say: string, also: string[]): Promise<void>
  }
  /** The main window reads PDFs for Nova's lesson reader. */
  lesson: {
    onPdf(cb: (req: { op: 'text' | 'page'; data: Uint8Array; n?: number; width?: number; key?: string }) => Promise<string>): () => void
    /** Tutor mode's lesson window: the deck and where the lesson is (null: no lesson). */
    onState(cb: (s: LessonWindowState | null) => void): () => void
    /** Where the slides are drawn in the lesson window (CSS px in the window): for Nova's rings and cards. */
    layout(m: { page: number; slide: number[] | null; side: number[] | null; column: number[] | null; bars?: number[][]; check?: number[] | null }): void
    /** The lesson window's buttons. */
    cmd(m: { do: 'next' | 'back' | 'pause' | 'end' | 'goto' | 'answer' | 'chapter'; n?: number }): void
  }
  /** Nova's Lessons and Map tabs (main/lessonsIpc.ts). */
  lessons: {
    list(): Promise<LessonSummary[]>
    get(id: string): Promise<LessonDetail | null>
    map(): Promise<LessonMapData>
    suggest(): Promise<{ path: string; name: string; at: number; taught: boolean }[]>
    markSaq(id: string, i: number, answer: string): Promise<{ hit: boolean[]; feedback: string } | null>
    saveTest(id: string, taken: { mcq: (number | null)[]; saq: { answer: string; hit: boolean[]; feedback: string }[] }): Promise<{ score: number; outOf: number } | null>
    replay(id: string): Promise<string>
    remove(id: string): Promise<void>
    makePack(id: string): Promise<boolean>
    teach(path: string, carryOn?: string): Promise<string>
    /** New practice cases (on what's due, a topic, or a module). */
    practice(o: { due?: boolean; topic?: string; module?: string; lessonId?: string }): Promise<PracticeQ[]>
    markPractice(q: PracticeQ, answer: string): Promise<{ correct: boolean; hit: boolean[]; feedback: string } | null>
    savePractice(results: { q: PracticeQ; correct: boolean }[]): Promise<void>
    /** Exam practice for a module: from its lessons' tests, weighted to what's shaky. */
    exam(module: string): Promise<{ mcq: (LessonTestPack['test']['mcq'][number] & { lessonId: string })[]; saq: (LessonTestPack['test']['saq'][number] & { lessonId: string })[] }>
  }
  nova: {
    /** One request. Speech arrives meanwhile through onSpeak / onBeat; tools that live in this window through onTool. */
    turn(said: string, studyhall: string): Promise<{ text: string; quiet: boolean; tools: string[]; error?: string; notice?: string }>
    /** Claude is paused: the vision model on this PC looks at the window in front and explains it (null if it can't). */
    offlineExplain(said: string): Promise<string | null>
    /** A reminder on Nova's own list (due: YYYY-MM-DDTHH:mm, local time). */
    remember(text: string, due: string): Promise<string | null>
    /** Tutor mode's recorded lessons (Documents\\Nova Lessons). */
    lessons(): Promise<{ name: string; path: string; at: string; mb: number }[]>
    openLesson(path: string): Promise<void>
    lessonsFolder(): Promise<void>
    /** Turn tutor mode on or off (like Ctrl+Alt+T). */
    tutor(on: boolean): Promise<void>
    /** Nova's main screen: send a typed message (Nova answers out loud, as if it were said). */
    ask(text: string): Promise<void>
    /** A brief: what's said and its card (briefs.ts). */
    brief(kind: 'morning' | 'evening' | 'weekly' | 'status'): Promise<{ say: string; card: BauerCard }>
    /** The latest stories on the news topics watched. */
    stories(): Promise<{ topic: string; headline: string; summary: string; trust: 'confirmed' | 'reported' | 'rumour'; important: boolean; sources: string[]; url: string; at: number }[]>
    /** What Nova is doing (the floating globe's state), for its main screen. */
    onState(cb: (s: { state: string; text?: string }) => void): () => void
    /** Loudness: its voice (an envelope, 40 ms steps, as a sentence starts) or your microphone (now). */
    onLevels(cb: (s: { kind: string; env?: number[]; v?: number }) => void): () => void
    /** The news topics Nova watches (news.ts). */
    newsTopics(): Promise<{ topic: string; level: 'alert' | 'brief' }[]>
    /** Watch a news topic (alert me, or brief only), or stop ('off'). */
    watchNews(topic: string, level: 'alert' | 'brief' | 'off'): Promise<string>
    /** Conversation mode on or off (Ctrl+Alt+C): hands-free talking. */
    conversation(on: boolean): Promise<void>
    /** Nova's own promises list (today, later), for its page. */
    promises(): Promise<{ today: NovaPromise[]; later: NovaPromise[] }>
    promise(id: string, op: 'done' | 'open' | 'drop' | 'snooze' | 'due' | 'text', value?: string | number | null): Promise<boolean>
    addPromise(text: string, due: string | null): Promise<boolean>
    warm(): Promise<void>
    reset(): Promise<void>
    facts(): Promise<{ id: string; text: string; at: string }[]>
    forgetFact(id: string): Promise<{ id: string; text: string; at: string }[]>
    onSpeak(cb: (text: string) => void): () => void
    onBeat(cb: () => void): () => void
    /** Tutor mode: a drawing step has finished drawing (its line number), so the next line can be said. */
    onLineDrawn(cb: (id: number) => void): () => void
    /** Something to say later (a walkthrough finished). */
    onSay(cb: (text: string) => void): () => void
    onTool(cb: (call: { id: number; name: string; input: unknown }) => void): () => void
    /** A drawn button asked Nova something ("Quiz me on this"): run it as a request. */
    onAsk(cb: (said: string) => void): () => void
    toolResult(id: number, result: string): void
  }
  claude: {
    status(): Promise<ClaudeStatus>
    install(): Promise<ClaudeStatus>
    signIn(): Promise<ClaudeStatus>
    signOut(): Promise<ClaudeStatus>
    remove(): Promise<ClaudeStatus>
    refreshUsage(): Promise<ClaudeStatus>
    clearActivity?(): Promise<ClaudeStatus>
    onStatus(cb: (s: ClaudeStatus) => void): () => void
    /** Draft something with your claude.ai connectors (asks before each connector action). */
    draft(text: string): Promise<string>
    /** Which connectors your Claude account has (nothing is used). */
    connectors(): Promise<string[]>
  }
  quizzes?: {
    list(): Promise<SavedQuiz[]>
    get(id: string): Promise<SavedQuiz | null>
    review(
      quizId: string,
      questionId: string,
      grade: 1 | 3 | 4 | 5
    ): Promise<SavedQuiz | null>
    updateNote(
      quizId: string,
      questionId: string,
      note: string
    ): Promise<SavedQuiz | null>
    remove(id: string): Promise<boolean>
    addManual(input: {
      title: string
      course: string
      questions: {
        prompt: string
        options?: string[]
        chosen?: string[]
        note?: string
      }[]
    }): Promise<SavedQuiz>
    exportPdf(options: {
      quizIds: string[]
      includeAnswers?: boolean
      title?: string
    }): Promise<{ ok: boolean; path?: string; cancelled?: boolean; error?: string }>
    openExport(filePath: string, reveal?: boolean): Promise<boolean>
    onChanged(cb: () => void): () => void
  }
  /** Bauer's local AI (PC only; on the pad these reject). */
  ai: {
    status(): Promise<AiStatus>
    download(): Promise<AiStatus>
    remove(): Promise<AiStatus>
    warm(): Promise<void>
    chat(messages: AiMessage[], schema?: object, maxTokens?: number, purpose?: AiPurpose): Promise<string>
    onStatus(cb: (s: AiStatus) => void): () => void
    downloadEyes(): Promise<AiStatus>
    removeEyes(): Promise<AiStatus>
  }
  /** Bauer on the PC screen: cards beside your work, circle-to-ask, apps (PC only). */
  bauer: {
    cards(cards: BauerCard[]): Promise<void>
    clearCards(): Promise<void>
    wiki(topic: string): Promise<WikiSummary | null>
    circle(): Promise<void>
    openApp(name: string): Promise<boolean>
    // Used by the floating Bauer, the cards and the circle windows themselves:
    onCards(cb: (cards: BauerCard[] | null) => void): () => void
    onOrb(cb: (s: { state: OrbState; text?: string; cursor?: { x: number; y: number } }) => void): () => void
    /** (orb window) size and behaviour from the Nova page */
    onOrbConfig(cb: (c: { size: 'small' | 'default' | 'cursor'; roam: boolean; home: { x: number; y: number } | null; sounds?: boolean; hideIdle?: boolean; look?: 'neural' | 'globe' | 'hologram'; color?: 'gold' | 'blue' }) => void): () => void
    /** (orb window) fly over to a point in the window (pointing at something), or null: back to what it was doing */
    onOrbGo(cb: (p: { x: number; y: number } | null) => void): () => void
    /** (orb window) a little performance: wave, hype, remind, upset, motivate */
    onEmote(cb: (e: 'wave' | 'hype' | 'remind' | 'upset' | 'motivate') => void): () => void
    /** (orb window) dropped somewhere new: its resting spot (window px) */
    orbHome(x: number, y: number): void
    /** Speech bubbles beside the globe: your words (under it) and Nova's (above it). append adds to the bubble. */
    bubble(who: 'you' | 'nova', text: string, opts?: { append?: boolean; done?: boolean }): void
    /** (orb window) */
    onBubble(cb: (b: { who: 'you' | 'nova'; text: string; append: boolean; done: boolean }) => void): () => void
    /** (orb window) a drawing to play (Roamies' ink segment), or clear */
    onInk(cb: (op: { play?: unknown; clear?: Record<string, unknown>; reminders?: Record<string, unknown>; stale?: boolean; click?: { x: number; y: number }; agents?: unknown; agent?: Record<string, unknown>; pen?: unknown; panel?: { op: 'open' | 'status' | 'append' | 'end' | 'fail' | 'close'; text?: string } }) => void): () => void
    /** (orb window) where its layer is on the screen (DIP) */
    /** Where your mouse is on the globe's layer (watched by Armillary itself, so the globe can always be grabbed). */
    onCursor(cb: (p: { x: number; y: number }) => void): () => void
    onLayer(cb: (b: { x: number; y: number }) => void): () => void
    /** (orb window) news from a drawing: a card closed, a quiz answered, a segment started */
    inkEvent(msg: Record<string, unknown>): void
    /** (orb window) the left button went down over Nova (heard by the key helper): used when Windows didn't hand the press over */
    onPress(cb: (p: { x: number; y: number }) => void): () => void
    /** (orb window) the pen is on (draw what you mean) or off */
    onPen(cb: (p: { on: boolean; once: boolean }) => void): () => void
    /** (orb window) the pen's marks covered this box (window coordinates), or null if nothing was drawn */
    penDone(rect: { x: number; y: number; width: number; height: number } | null): void
    penCancel(): void
    /** Nova is talking about mark n on your screen now: the globe floats beside it */
    lookMark(n: number): void
    /** Tutor mode: the voice has just started saying a drawing step's line (its number), so that step draws now. */
    lineSaid(id: number): void
    /** (cards window) what the cards are arranged around (window coordinates), or null */
    onSubject(cb: (r: { x: number; y: number; width: number; height: number } | null) => void): () => void
    /** (cards window) where the card Nova is talking about is, in the window */
    cardAt(rect: { x: number; y: number; width: number; height: number }): void
    /** (orb window) loudness to ripple with: Nova's voice (every 40 ms) or your microphone */
    onLevels(cb: (l: { kind: 'voice'; env: number[] } | { kind: 'mic'; v: number }) => void): () => void
    voiceLevels(env: number[]): void
    /** (cards window) how tall its content is, so the window fits it */
    cardsHeight(h: number): void
    /** (cards window) a live lesson, step by step */
    onLive(cb: (op: LiveOp) => void): () => void
    /** (pointer window) where to draw the ring, or null to clear it */
    onPoint(cb: (p: { rect: { x: number; y: number; width: number; height: number }; label: string; step: string } | null) => void): () => void
    micLevel(v: number): void
    orb(state: OrbState, text?: string): void
    mouse(over: boolean): void
    /** Start marking on screen (like Ctrl+Alt+B): your marks go with the next question. */
    marks(): Promise<void>
    shot(): Promise<{ image: string; width: number; height: number } | null>
    closeCircle(): void
    onCircle(cb: () => void): () => void
    listen(): void
    hideOrb(): void
  }
}

/** PoliteMall's connection: off (never signed in), signed in (with when it last read it), signed out (the session ran out), checking, or an error. */
export type PoliteStatus = { state: 'off' | 'signed-in' | 'signed-out' | 'checking' | 'error'; at: string | null; courses: number; error: string | null }

/** One open-source project in the Workshop. for: U Unreal, A any engine, B Blender, L Unity (to learn from), O Houdini, W web. */
export interface WorkshopRepo {
  repo: string
  cat: string
  for: string
  text: string
  stars: number
  licence: string
  pushed: string
  archived?: boolean
  talos?: string
}
export interface WorkshopExplained {
  what: string
  steps: string[]
  watch: string
}
