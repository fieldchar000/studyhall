import { MobileBar, Sidebar } from './components/Sidebar'
import { useEffect } from 'react'
import { goBack, navigate } from './lib/nav'
import { setDrawer } from './lib/platform'
import { TaskDrawer } from './components/TaskDrawer'
import { useRoute } from './lib/nav'
import { ClientDetailPage, ClientsPage } from './pages/Clients'
import { FocusPage } from './pages/Focus'
import { HomePage } from './pages/Home'
import { OculusPage } from './pages/Oculus'
import { ModuleDetailPage } from './pages/ModuleDetail'
import { ModulesPage } from './pages/Modules'
import { MaterialsPage } from './pages/Materials'
import { RecallPage } from './pages/Recall'
import { GuidePage, GuidesPage } from './pages/Guides'
import { AssignmentsPage } from './pages/Assignments'
import { GardenPage } from './pages/Garden'
import { CoursesPage } from './pages/Courses'
import { ShareSheet } from './components/PhoneBits'
import { ExplorePage } from './pages/Explore'
import { MakerPage } from './pages/Maker'
import { StudyChat } from './components/StudyChat'
import { ProjectDetailPage } from './pages/ProjectDetail'
import { ProjectsPage } from './pages/Projects'
import { SettingsPage } from './pages/Settings'
import { TasksPage } from './pages/Tasks'
import { TimetablePage } from './pages/Timetable'
import { NotesPage } from './pages/Notes'
import { MindmapEditorPage, MindmapsPage } from './pages/Mindmaps'
import { DeckPage, FlashcardsPage } from './pages/Flashcards'
import { GradesPage } from './pages/Grades'
import { InboxPage } from './pages/Inbox'
import { PoliteMallPage } from './pages/PoliteMall'
import { VideoPage, VideosPage } from './pages/Videos'
import { StatsPage } from './pages/Stats'
import { LanguageDetailPage, LanguagesPage } from './pages/Languages'
import { HabitsPage } from './pages/Habits'
import { ExamsPage, PaperPage, QuizPage } from './pages/Exams'
import { JournalPage } from './pages/Journal'
import { PeoplePage } from './pages/People'
import { PartnerPage } from './pages/Partner'
import { LibraryPage } from './pages/Library'
import { MoneyPage } from './pages/Money'
import { TrendsPage } from './pages/Trends'
import { ReviewPage } from './pages/Review'
import { BauerLogPage } from './pages/BauerLog'
import { NovaPage } from './pages/Nova'
import { NovaHomePage } from './pages/NovaHome'
import { BriefingPage } from './pages/dev/Briefing'
import { FeedsPage } from './pages/dev/Feeds'
import { WorkshopPage } from './pages/dev/Workshop'
import { ReadingPage } from './pages/dev/Reading'
import { CodexPage } from './pages/dev/Codex'
import { ForecastsPage } from './pages/dev/Forecasts'
import { DevKitUnlock } from './components/DevKitUnlock'
import { SearchPalette } from './components/SearchPalette'
import { VoiceOverlay } from './components/VoiceOverlay'
import { AppSky, PageDock } from './components/AppSky'
import { startTilt } from './lib/depth/tilt'
import { isPhoneApp } from './lib/platform'
import { readNewFiles } from './lib/brain'

export function App(): React.JSX.Element {
  const route = useRoute()
  // The phone's back button: close the menu, else go back a page, else home, else leave the app.
  useEffect(() => {
    const onBack = (e: Event): void => {
      if (document.documentElement.classList.contains('drawer-open')) setDrawer(false)
      else if (document.querySelector('[data-modal]')) document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      else if (!goBack()) {
        if (route.name !== 'home') navigate({ name: 'home' })
        else return
      }
      e.preventDefault()
    }
    window.addEventListener('studyhall:back', onBack)
    return () => window.removeEventListener('studyhall:back', onBack)
  }, [route.name])
  useEffect(startTilt, []) // cards lean towards the mouse (Settings → Appearance → Depth)
  // The Brain reads new course files in the background (on the PC): a few minutes after starting, then every half
  // hour, so what PoliteMall files into your modules joins it without opening the Brain first.
  useEffect(() => {
    if (isPhoneApp()) return
    let stop = false
    let busy = false
    const read = (): void => {
      if (busy || stop) return
      busy = true
      void readNewFiles(() => {}, () => stop)
        .catch(() => 0)
        .finally(() => (busy = false))
    }
    const first = setTimeout(read, 4 * 60_000)
    const every = setInterval(read, 30 * 60_000)
    return () => {
      stop = true
      clearTimeout(first)
      clearInterval(every)
    }
  }, [])
  return (
    <div className="app-shell space-shell flex h-full">
      <AppSky />
      <MobileBar />
      <Sidebar />
      <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        <PageDock />
        <div className="page-scroll min-h-0 flex-1 overflow-auto">
        {(route.name === 'home' || route.name === 'brain') && <HomePage key="home" view={route.name} q={route.name === 'brain' ? route.q : undefined} />}
        {route.name === 'oculus' && <OculusPage />}
        {route.name === 'tasks' && <TasksPage />}
        {route.name === 'projects' && <ProjectsPage />}
        {route.name === 'project' && <ProjectDetailPage key={route.id} id={route.id} />}
        {route.name === 'courses' && <CoursesPage module={route.module} week={route.week} />}
        {route.name === 'explore' && <ExplorePage id={route.id} />}
        {route.name === 'make' && <MakerPage id={route.id} module={route.module} week={route.week} ask={route.ask} />}
        {route.name === 'modules' && <ModulesPage />}
        {route.name === 'materials' && <MaterialsPage />}
        {route.name === 'recall' && <RecallPage ask={route.ask} />}
        {route.name === 'guides' && <GuidesPage />}
        {route.name === 'garden' && <GardenPage />}
        {route.name === 'assignments' && <AssignmentsPage id={route.id} />}
        {route.name === 'guide' && <GuidePage key={route.id} id={route.id} />}
        {route.name === 'module' && <ModuleDetailPage key={route.id} id={route.id} tab={route.tab} />}
        {route.name === 'clients' && <ClientsPage />}
        {route.name === 'client' && <ClientDetailPage key={route.id} id={route.id} />}
        {route.name === 'timetable' && <TimetablePage />}
        {route.name === 'notes' && <NotesPage id={route.id} />}
        {route.name === 'mindmaps' && <MindmapsPage />}
        {route.name === 'mindmap' && <MindmapEditorPage key={route.id} id={route.id} />}
        {route.name === 'flashcards' && <FlashcardsPage />}
        {route.name === 'deck' && <DeckPage key={route.id} id={route.id} review={route.review} />}
        {route.name === 'grades' && <GradesPage />}
        {route.name === 'politemall' && <PoliteMallPage />}
        {route.name === 'inbox' && <InboxPage />}
        {route.name === 'videos' && <VideosPage />}
        {route.name === 'video' && <VideoPage key={route.id} id={route.id} />}
        {route.name === 'stats' && <StatsPage />}
        {route.name === 'trends' && <TrendsPage />}
        {route.name === 'review' && <ReviewPage />}
        {route.name === 'bauer' && <BauerLogPage />}
        {route.name === 'nova' && <NovaPage />}
        {route.name === 'novahome' && <NovaHomePage />}
        {route.name === 'languages' && <LanguagesPage />}
        {route.name === 'language' && <LanguageDetailPage key={route.id} id={route.id} />}
        {route.name === 'habits' && <HabitsPage />}
        {route.name === 'exams' && <ExamsPage />}
        {route.name === 'journal' && <JournalPage key={route.date ?? 'today'} date={route.date} />}
        {route.name === 'people' && <PeoplePage key={route.id ?? 'list'} id={route.id} />}
        {route.name === 'partner' && <PartnerPage />}
        {route.name === 'library' && <LibraryPage />}
        {route.name === 'money' && <MoneyPage />}
        {route.name === 'briefing' && <BriefingPage />}
        {route.name === 'feeds' && <FeedsPage />}
        {route.name === 'workshop' && <WorkshopPage />}
        {route.name === 'reading' && <ReadingPage />}
        {route.name === 'codex' && <CodexPage />}
        {route.name === 'forecasts' && <ForecastsPage />}
        {route.name === 'paper' && <PaperPage key={route.id + String(route.timed)} id={route.id} timed={route.timed} tab={route.tab} />}
        {route.name === 'quiz' && <QuizPage key={JSON.stringify(route)} paperId={route.paperId} moduleId={route.moduleId} review={route.review} />}
        {route.name === 'focus' && <FocusPage />}
        {route.name === 'settings' && <SettingsPage />}
        </div>
      </main>
      <StudyChat />
      {isPhoneApp() && <ShareSheet />}
      <TaskDrawer />
      <SearchPalette />
      <DevKitUnlock />
      {isPhoneApp() && <VoiceOverlay />}
    </div>
  )
}
