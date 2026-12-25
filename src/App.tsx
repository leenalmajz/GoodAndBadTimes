import { Authenticated, AuthLoading, Unauthenticated, useMutation, useQuery } from 'convex/react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { api } from '../convex/_generated/api'
import { Board } from './components/Board'
import { Breathing } from './components/Breathing'
import { AppPrompts } from './components/AppPrompts'
import { ErrorBoundary } from './components/ErrorBoundary'
import { BuddyAlerts } from './components/BuddyAlerts'
import { Grounding } from './components/Grounding'
import { Buddies } from './components/Buddies'
import { CheckIn, type Saved } from './components/CheckIn'
import { ChooseCharacter } from './components/ChooseCharacter'
import { Connecting } from './components/Connecting'
import { CornButton } from './components/CornButton'
import { FunnyFeed } from './components/FunnyFeed'
import { HugReveal } from './components/HugReveal'
import { Gifts } from './components/Gifts'
import { Home, type Path } from './components/Home'
import { IdeasAdmin, MyIdeas, WriteIdea, type IdeasScreen } from './components/Ideas'
import { Journal } from './components/Journal'
import { NewYearInvite, type NewYearKind } from './components/NewYearInvite'
import { NewYearSend } from './components/NewYearSend'
import { LockOffer } from './components/PrivateLock'
import { OpenPost } from './components/OpenPost'
import { OpenVoices } from './components/OpenVoices'
import { type GiftMode, PostReveal } from './components/PostReveal'
import { RestReminder } from './components/RestReminder'
import { Routine } from './components/Routine'
import { RoutineGoals } from './components/RoutineGoals'
import { RoutineSettings } from './components/RoutineSettings'
import { SendGift } from './components/SendGift'
import { SendHug } from './components/SendHug'
import { SendSong } from './components/SendSong'
import { SongReveal } from './components/SongReveal'
import { StepReveal } from './components/StepReveal'
import { DayResult } from './components/DayResult'
import { StudyInvite } from './components/study/Together'
import type { SupportScreen } from './components/WeeklyGoals'
import { SleepyBuddy, WakePrompt } from './components/WakeUp'
import { Songs } from './components/Songs'
import { SendVoiceMessage } from './components/SendVoiceMessage'
import { ShareVideo } from './components/ShareVideo'
import { Shop } from './components/Shop'
import { SignIn } from './components/SignIn'
import { type Tab, TabBar } from './components/TabBar'
import { Toolkit } from './components/Toolkit'
import { WritePostcard } from './components/WritePostcard'
import type { RoutineKind } from '../convex/routineSteps'
import type { Id } from '../convex/_generated/dataModel'
import { needsSupport } from './emotions'
import { useKeepInTouch } from './lib/useKeepInTouch'

// The puzzle engines are only downloaded when someone opens Mini games.
const MiniGames = lazy(() => import('./components/MiniGames').then((m) => ({ default: m.MiniGames })))
// The study room's drawings are large, so they too load only when opened.
const StudyRoom = lazy(() => import('./components/StudyRoom').then((m) => ({ default: m.StudyRoom })))

type View =
  | { name: 'checkin'; back?: View }
  | { name: 'home' }
  | { name: 'board' }
  | { name: 'shop' }
  | { name: 'study' }
  | { name: 'toolkit'; path: Path }
  | { name: 'funny-videos' }
  | { name: 'share-video' }
  | { name: 'open-post' }
  | { name: 'write-postcard'; back?: View }
  | { name: 'open-voices' }
  | { name: 'voice-message'; back?: View }
  | { name: 'journal'; back?: View }
  | { name: 'breathing'; back?: View }
  | { name: 'routine'; kind: RoutineKind; opened?: string }
  | { name: 'routine-goals'; kind: RoutineKind; day: number; back: View }
  | { name: 'routines'; kind: RoutineKind; back: View }
  | { name: 'grounding' }
  | { name: 'mini-games' }
  | { name: 'gifts' }
  | { name: 'send-gift'; back?: View }
  | { name: 'new-year'; kind: NewYearKind; toId?: Id<'users'>; followUp?: boolean }
  | { name: 'send-hug' }
  | { name: 'send-song' }
  | { name: 'songs' }
  | { name: IdeasScreen; path: Path }
  | { name: 'buddies'; back: View }

/** Where the rest reminder never shows: the calm parts, and things that shouldn't be interrupted. */
const NO_REST: View['name'][] = [
  'breathing',
  'grounding',
  'journal',
  'study',
  'routine',
  'routine-goals',
  'routines',
  'voice-message',
  'write-postcard',
  'new-year',
]

/** The main place a screen is, for the bar at the bottom. Null on every other screen: those have a way back instead. */
function tabOf(view: View): Tab | null {
  if (view.name === 'home' || view.name === 'board') return view.name
  if (view.name === 'toolkit') return view.path
  // Opened halfway through something else (like a postcard): the way back matters more.
  if (view.name === 'buddies') return tabOf(view.back) && 'buddies'
  return null
}

function App() {
  return (
    <ErrorBoundary>
      <AuthLoading>
        <Connecting />
      </AuthLoading>
      <Unauthenticated>
        <SignIn />
      </Unauthenticated>
      <Authenticated>
        <SignedIn />
      </Authenticated>
    </ErrorBoundary>
  )
}

/**
 * On Android, sharing from Spotify to the installed app opens /share-song?text=…&url=…
 * Read it once at launch, then put the address back to /.
 */
function readSharedSong(): string | null {
  if (typeof window === 'undefined' || window.location.pathname !== '/share-song') return null
  const params = new URLSearchParams(window.location.search)
  window.history.replaceState(null, '', '/')
  return [params.get('url'), params.get('text'), params.get('title')].filter(Boolean).join(' ')
}
const sharedSong = readSharedSong()

/**
 * The app icon's long-press shortcuts open /quick-check-in?score=… to log a mood in one tap.
 * Read it once at launch, then put the address back to /.
 */
function readQuickCheckIn(): number | null {
  if (typeof window === 'undefined' || window.location.pathname !== '/quick-check-in') return null
  const score = Number(new URLSearchParams(window.location.search).get('score'))
  window.history.replaceState(null, '', '/')
  return Number.isFinite(score) && score >= 0 && score <= 100 ? Math.round(score) : null
}
const quickCheckIn = readQuickCheckIn()
let quickCheckInSent = false

/** The journal reminder opens /open-journal. Read it once at launch, then put the address back to /. */
function readOpenJournal(): boolean {
  if (typeof window === 'undefined' || window.location.pathname !== '/open-journal') return false
  window.history.replaceState(null, '', '/')
  return true
}
const openJournal = readOpenJournal()

/** The wake-up notification (and a buddy's nudge) opens /wake-up. Read it once at launch, then put the address back to /. */
function readWakeUp(): boolean {
  if (typeof window === 'undefined' || window.location.pathname !== '/wake-up') return false
  window.history.replaceState(null, '', '/')
  return true
}
const openWakeUp = readWakeUp()

/** The evening notification opens /evening-routine. Read it once at launch, then put the address back to /. */
function readEveningRoutine(): boolean {
  if (typeof window === 'undefined' || window.location.pathname !== '/evening-routine') return false
  window.history.replaceState(null, '', '/')
  return true
}
const openEvening = readEveningRoutine()

/** The goal reminder opens /goals. Read it once at launch, then put the address back to /. */
function readGoals(): boolean {
  if (typeof window === 'undefined' || window.location.pathname !== '/goals') return false
  window.history.replaceState(null, '', '/')
  return true
}
const openGoals = readGoals()

/** An invitation to focus together opens /study. Read it once at launch, then put the address back to /. */
function readStudy(): boolean {
  if (typeof window === 'undefined' || window.location.pathname !== '/study') return false
  window.history.replaceState(null, '', '/')
  return true
}
const openStudy = readStudy()

/** The New Year notification opens /new-year. Read it once at launch, then put the address back to /. */
function readNewYear(): boolean {
  if (typeof window === 'undefined' || window.location.pathname !== '/new-year') return false
  window.history.replaceState(null, '', '/')
  return true
}
const openNewYear = readNewYear()

function SignedIn() {
  const [view, setView] = useState<View>(
    sharedSong !== null
      ? { name: 'send-song' }
      : openJournal
        ? { name: 'journal' }
        : openEvening
          ? { name: 'routine', kind: 'evening' }
          : openGoals
            ? { name: 'board' }
            : openStudy
              ? { name: 'study' }
              : { name: 'checkin' },
  )
  const [saved, setSaved] = useState<Saved | null>(null)
  const [checkedIn, setCheckedIn] = useState(false)
  // After a check-in: the New Year invitation may show (not when they need support themselves).
  const [inviting, setInviting] = useState(false)
  // Or it was asked for, by tapping its notification.
  const [newYearAsked, setNewYearAsked] = useState(openNewYear)
  const logMood = useMutation(api.moodLogs.log)
  const [quickSaving, setQuickSaving] = useState(quickCheckIn !== null)
  // Saves the shortcut's check-in once, then shows "Checked in". On failure, the normal check-in opens.
  useEffect(() => {
    if (quickCheckIn === null || quickCheckInSent) return
    quickCheckInSent = true
    const score = quickCheckIn
    logMood({ score, emotions: [], tzOffset: new Date().getTimezoneOffset() })
      .then(() => {
        setSaved({ score, emotions: [] })
        setCheckedIn(true)
        setInviting(!needsSupport({ score, emotions: [] }))
        setView({ name: 'home' })
      })
      .catch(() => setView({ name: 'checkin' }))
      .finally(() => setQuickSaving(false))
  }, [logMood])
  useKeepInTouch()
  const me = useQuery(api.users.me)
  const overview = useQuery(api.buddies.overview)
  const pendingRequests = overview?.buddies.filter((b) => b.state === 'incoming').length ?? 0
  // New Year postcards, then wrapped gifts, pop up as soon as the app opens, unless put off with "Later".
  const post = useQuery(api.postcards.inbox)
  const gifts = useQuery(api.gifts.inbox)
  const [giftMode, setGiftMode] = useState<GiftMode>({ show: 'auto' })
  // Unseen hugs show full screen (above gifts) the next time the app opens.
  const hugs = useQuery(api.hugs.unseen)
  // Songs too, after hugs.
  const songs = useQuery(api.songs.unseen)
  // Opened from the wake-up notification: ask right away.
  const [wakeForced, setWakeForced] = useState(openWakeUp)
  const [resting, setResting] = useState(false)
  const go = (next: View) => {
    setView(next)
    window.scrollTo({ top: 0 })
  }
  // Before the check-in there's nothing else on screen to get lost in.
  const tab = checkedIn ? tabOf(view) : null
  const openNow = useQuery(api.support.openNow) ?? 0
  const home = () => go(checkedIn ? { name: 'home' } : { name: 'checkin' })
  const openBuddies = () => go({ name: 'buddies', back: view.name === 'buddies' ? view.back : view })

  const giftReveal = (
    <ErrorBoundary quiet>
      {/* Both loaded first, so a gift never jumps ahead of its postcard. */}
      {post && gifts && (
        <PostReveal cards={post.cards} me={post.me} gifts={gifts} giftMode={giftMode} onGiftMode={setGiftMode} />
      )}
      <SongReveal songs={songs ?? []} />
      <HugReveal hugs={hugs ?? []} />
      <StepReveal />
      <DayResult />
      <SleepyBuddy />
      <WakePrompt
        forced={wakeForced}
        onClose={() => setWakeForced(false)}
        onStartMorning={() => go({ name: 'routine', kind: 'morning' })}
      />
      <AppPrompts />
      <NewYearInvite
        active={newYearAsked || (inviting && view.name === 'home')}
        asked={newYearAsked}
        onPick={(kind) => go({ name: 'new-year', kind })}
        onOpenBuddies={openBuddies}
        onClose={() => {
          setInviting(false)
          setNewYearAsked(false)
        }}
      />
      <StudyInvite
        active={view.name === 'study' || !NO_REST.includes(view.name)}
        onJoin={() => go({ name: 'study' })}
      />
      <LockOffer active={view.name === 'home' && saved !== null && !needsSupport(saved)} />
      <RestReminder
        allowed={!NO_REST.includes(view.name)}
        onShow={setResting}
        // Resting while a video waits underneath: leave the videos.
        onRest={() => {
          if (view.name === 'funny-videos') go({ name: 'toolkit', path: 'self' })
        }}
      />
    </ErrorBoundary>
  )

  // A new user picks their character before anything else.
  if (me && !me.hasCharacter) return <ChooseCharacter />
  if (quickSaving) return <div className="screen center muted">Saving your check-in…</div>

  let screen
  switch (view.name) {
    case 'checkin':
      screen = (
        <CheckIn
          onDone={(result) => {
            const { back } = view
            // Skipped inside a routine: back to it, as if the check-in was never opened.
            if (back && result === null) return go(back)
            setSaved(result)
            setCheckedIn(true)
            setInviting(result !== null && !needsSupport(result))
            // A very hard moment goes to Home, where the help is. The routine keeps its place.
            go(back && !needsSupport(result) ? back : { name: 'home' })
          }}
        />
      )
      break
    case 'home':
      screen = (
        <Home
          saved={saved}
          onPick={(path) => go({ name: 'toolkit', path })}
          onCheckIn={() => go({ name: 'checkin' })}
          onOpenBoard={() => go({ name: 'board' })}
          onRoutine={(kind) => go({ name: 'routine', kind })}
          onRoutineSettings={(kind) => go({ name: 'routines', kind, back: { name: 'home' } })}
        />
      )
      break
    case 'board':
      screen = (
        <Board
          onBack={home}
          onShop={() => go({ name: 'shop' })}
          onSupport={(name: SupportScreen) => go({ name, back: { name: 'board' } })}
          onStudy={() => go({ name: 'study' })}
          onStartMorning={() => go({ name: 'routine', kind: 'morning' })}
        />
      )
      break
    case 'study':
      screen = (
        <Suspense fallback={<div className="screen center muted">Opening the study room…</div>}>
          <StudyRoom onBack={() => go({ name: 'board' })} />
        </Suspense>
      )
      break
    case 'shop':
      screen = <Shop onBack={() => go({ name: 'board' })} />
      break
    case 'toolkit':
      screen = (
        <Toolkit
          path={view.path}
          onBack={() => go({ name: 'home' })}
          onOpen={(tool) => go({ name: tool })}
          onIdeas={(name) => go({ name, path: view.path })}
        />
      )
      break
    case 'funny-videos':
      screen = <FunnyFeed resting={resting} onBack={() => go({ name: 'toolkit', path: 'self' })} onOpenBuddies={openBuddies} />
      break
    case 'share-video':
      screen = <ShareVideo onBack={() => go({ name: 'toolkit', path: 'give' })} />
      break
    case 'open-post':
      screen = (
        <OpenPost
          onBack={() => go({ name: 'toolkit', path: 'self' })}
          onOpenGift={(first) => {
            setGiftMode({ show: 'all', first })
            go({ name: 'gifts' })
          }}
        />
      )
      break
    case 'write-postcard':
      screen = (
        <WritePostcard
          onBack={() => go(view.back ?? { name: 'toolkit', path: 'give' })}
          onOpenBuddies={openBuddies}
          onAddGift={(toId) => go({ name: 'new-year', kind: 'gift', toId, followUp: true })}
        />
      )
      break
    case 'open-voices':
      screen = <OpenVoices onBack={() => go({ name: 'toolkit', path: 'self' })} />
      break
    case 'voice-message':
      screen = <SendVoiceMessage onBack={() => go(view.back ?? { name: 'toolkit', path: 'give' })} onOpenBuddies={openBuddies} />
      break
    case 'journal':
      screen = <Journal onBack={() => go(view.back ?? { name: 'toolkit', path: 'self' })} />
      break
    case 'breathing':
      screen = <Breathing onBack={() => go(view.back ?? { name: 'toolkit', path: 'self' })} />
      break
    case 'routine': {
      const { kind } = view
      screen = (
        <Routine
          key={kind}
          kind={kind}
          opened={view.opened}
          onBack={home}
          onSettings={() => go({ name: 'routines', kind, back: { name: 'routine', kind } })}
          onOpenLink={(link, opened, day) => {
            const back: View = { name: 'routine', kind, opened }
            go(link === 'goals' ? { name: 'routine-goals', kind, day, back } : { name: link, back })
          }}
        />
      )
      break
    }
    case 'routine-goals':
      screen = <RoutineGoals kind={view.kind} day={view.day} onBack={() => go(view.back)} />
      break
    case 'routines':
      screen = <RoutineSettings kind={view.kind} onBack={() => go(view.back)} />
      break
    case 'grounding':
      screen = <Grounding onBack={() => go({ name: 'toolkit', path: 'self' })} onBreathe={() => go({ name: 'breathing' })} />
      break
    case 'mini-games':
      screen = (
        <Suspense fallback={<div className="screen center muted">Loading…</div>}>
          <MiniGames onBack={() => go({ name: 'toolkit', path: 'self' })} />
        </Suspense>
      )
      break
    case 'gifts':
      screen = <Gifts onBack={() => go({ name: 'toolkit', path: 'self' })} onUnwrap={() => setGiftMode({ show: 'all' })} />
      break
    case 'send-hug':
      screen = <SendHug onBack={() => go({ name: 'toolkit', path: 'give' })} onOpenBuddies={openBuddies} />
      break
    case 'send-song':
      screen = (
        <SendSong
          onBack={() => go({ name: 'toolkit', path: 'give' })}
          onOpenBuddies={openBuddies}
          sharedLink={sharedSong ?? ''}
        />
      )
      break
    case 'songs':
      screen = <Songs onBack={() => go({ name: 'toolkit', path: 'self' })} />
      break
    case 'send-gift':
      screen = <SendGift onBack={() => go(view.back ?? { name: 'toolkit', path: 'give' })} onOpenBuddies={openBuddies} />
      break
    case 'new-year':
      screen = (
        <NewYearSend
          key={`${view.kind}-${view.toId ?? ''}`}
          kind={view.kind}
          toId={view.toId}
          followUp={view.followUp}
          onBack={home}
          onOpenBuddies={openBuddies}
          onAddOther={(kind, toId) => go({ name: 'new-year', kind, toId, followUp: true })}
        />
      )
      break
    case 'write-idea': {
      const { path } = view
      screen = <WriteIdea onBack={() => go({ name: 'toolkit', path })} onOpen={(name) => go({ name, path })} />
      break
    }
    case 'my-ideas': {
      const { path } = view
      screen = <MyIdeas onBack={() => go({ name: 'toolkit', path })} onOpen={(name) => go({ name, path })} />
      break
    }
    case 'ideas-admin': {
      const { path } = view
      screen = <IdeasAdmin onBack={() => go({ name: 'toolkit', path })} />
      break
    }
    case 'buddies':
      screen = <Buddies onBack={() => go(view.back)} />
      break
  }

  // One broken screen leaves the header, and the corn, working. Going somewhere else starts fresh.
  const guarded = <ErrorBoundary key={view.name}>{screen}</ErrorBoundary>

  // The funny video feed is full screen: no header, its own corn on top of the video.
  if (view.name === 'funny-videos') {
    return (
      <>
        <BuddyAlerts floating />
        {guarded}
        {giftReveal}
      </>
    )
  }

  return (
    <>
      <header className="app-header">
        <button type="button" className="app-title" onClick={home}>
          Purple Corn
        </button>
        <span className="header-actions">
          {!tab && (
            <button type="button" className="link-button buddies-link" onClick={openBuddies}>
              Buddies
              {pendingRequests > 0 && (
                <span className="badge" aria-label={`${pendingRequests} new requests`}>
                  {pendingRequests}
                </span>
              )}
            </button>
          )}
          <CornButton onOpenBuddies={openBuddies} />
        </span>
      </header>
      <BuddyAlerts />
      {guarded}
      {tab && (
        <TabBar
          current={tab}
          badges={{
            self: { count: openNow, label: 'to open' },
            buddies: { count: pendingRequests, label: 'new requests' },
          }}
          onOpen={(to) => {
            if (to === 'buddies') openBuddies()
            else go(to === 'home' || to === 'board' ? { name: to } : { name: 'toolkit', path: to })
          }}
        />
      )}
      {giftReveal}
    </>
  )
}

export default App
