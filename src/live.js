import { createClient } from '@supabase/supabase-js'

const TEAMS = new Set(['etobicoke', 'york', 'north-york', 'toronto', 'east-york', 'scarborough'])
const PHASES = new Set(['battle', 'break', 'crown'])
const POLL_MS = 2_000
const TAP_BATCH_MS = 250
const MAX_TAPS = 12
const REQUEST_TIMEOUT_MS = 8_000
const MAX_BACKOFF_MS = 30_000
const INVALID_SESSION_CODES = new Set([
  'refresh_token_not_found', 'refresh_token_already_used', 'session_not_found', 'session_expired',
])
const JOIN_REJECTION_CODES = new Set(['22023', 'P0001'])
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/

let started = false
let client
let publishState
let publishStatus
let status
let state
let stateUserId
let connected = false
let refreshNeeded = false
let retryAt = 0
let retryDelay = 0
let request
let joining = false
let tapTimer
let pendingTaps

class JoinRejection extends Error {}

function isCount(value) {
  return Number.isSafeInteger(value) && value >= 0
}

function isTeamOrNull(value) {
  return value === null || TEAMS.has(value)
}

function isArenaState(value) {
  if (!value || typeof value.roundId !== 'string' || !value.roundId.trim() ||
      !isCount(value.round) || !PHASES.has(value.phase) ||
      typeof value.endsAt !== 'string' || !ISO_TIMESTAMP.test(value.endsAt) ||
      !Number.isFinite(Date.parse(value.endsAt)) ||
      !isTeamOrNull(value.winner) || !isTeamOrNull(value.loser)) {
    return false
  }

  const { teams, me, leaders } = value
  return Array.isArray(teams) && teams.length === TEAMS.size &&
    teams.every(team => team && TEAMS.has(team.id) && TEAMS.has(team.owner) &&
      typeof team.name === 'string' && isCount(team.score) &&
      isCount(team.humans) && isCount(team.bots)) &&
    new Set(teams.map(team => team.id)).size === TEAMS.size &&
    Boolean(me && isTeamOrNull(me.team) && typeof me.name === 'string' && isCount(me.taps)) &&
    Array.isArray(leaders) && leaders.every(leader =>
      leader && typeof leader.name === 'string' && isCount(leader.score))
}

function setStatus(message) {
  if (status === message) return
  status = message
  publishStatus(message)
}

function clearTaps() {
  clearTimeout(tapTimer)
  tapTimer = undefined
  pendingTaps = undefined
}

function backOff() {
  const now = Date.now()
  if (now < retryAt) return
  retryDelay = Math.min(retryDelay ? retryDelay * 2 : POLL_MS, MAX_BACKOFF_MS)
  retryAt = now + retryDelay
}

async function fetchWithTimeout(input, init) {
  const url = typeof input === 'string' ? input : input.url
  const isTokenRequest = /\/auth\/v1\/token(?:\?|$)/.test(url)
  if (isTokenRequest && Date.now() < retryAt) throw new Error('Arena auth is rate limited')

  const callerSignal = init?.signal ?? (typeof Request !== 'undefined' && input instanceof Request ? input.signal : undefined)
  if (callerSignal?.aborted) return fetch(input, { ...init, signal: callerSignal })

  const controller = new AbortController()
  const timer = setTimeout(() => {
    callerSignal?.removeEventListener('abort', abortFromCaller)
    controller.abort()
  }, REQUEST_TIMEOUT_MS)
  function abortFromCaller() {
    clearTimeout(timer)
    controller.abort(callerSignal.reason)
  }
  callerSignal?.addEventListener('abort', abortFromCaller, { once: true })

  try {
    const response = await fetch(input, { ...init, signal: controller.signal })
    if (response.status === 429) backOff()
    // Auth treats a rejected fetch as retryable and retains the refresh token.
    if (isTokenRequest && (response.status === 429 || response.status === 408)) {
      controller.abort()
      throw new Error(`Temporary arena auth failure (${response.status})`)
    }
    // Fetch resolves at headers. Keep the deadline and cancellation active for the response body.
    return response
  } catch (error) {
    clearTimeout(timer)
    callerSignal?.removeEventListener('abort', abortFromCaller)
    throw error
  }
}

async function getArenaUser() {
  let { data, error } = await client.auth.getSession()
  if (!error && refreshNeeded && data.session) {
    ({ data, error } = await client.auth.refreshSession())
  }
  if (error) {
    if (error.name !== 'AuthSessionMissingError' &&
        !([400, 401, 403].includes(error.status) && INVALID_SESSION_CODES.has(error.code))) throw error
    const { error: signOutError } = await client.auth.signOut({ scope: 'local' })
    if (signOutError) throw signOutError
    data = { session: null }
  }
  if (!data.session) {
    ({ data, error } = await client.auth.signInAnonymously())
    if (error) throw error
  }
  const userId = data.session?.user?.id
  if (!userId) throw new Error('Missing arena session')
  refreshNeeded = false
  return userId
}

function matchesBattle(snapshot, userId) {
  return snapshot.userId === userId && state.phase === 'battle' &&
    snapshot.roundId === state.roundId && snapshot.team === state.me.team
}

function requestState(method, params, batch) {
  if (Date.now() < retryAt) return null
  // Serialize snapshots and writes so an older poll cannot overwrite a tap or join response.
  request = (async () => {
    let httpStatus
    try {
      const userId = await getArenaUser()
      const staleBatch = batch && !matchesBattle(batch, userId)
      const { data, error, status } = await client.rpc(
        staleBatch ? 'arena_state' : method,
        staleBatch ? undefined : params,
      )
      httpStatus = status
      if (error) {
        if (method === 'arena_join' && httpStatus === 400 && JOIN_REJECTION_CODES.has(error.code) &&
            typeof error.message === 'string' && error.message.trim()) {
          if (Date.now() >= retryAt) retryDelay = 0
          throw new JoinRejection(error.message.trim())
        }
        refreshNeeded = httpStatus === 401
        throw error
      }
      if (!isArenaState(data)) {
        connected = false
        clearTaps()
        setStatus('Arena data is unavailable. Retrying…')
        return null
      }

      if (Date.now() >= retryAt) retryDelay = 0
      state = data
      stateUserId = userId
      connected = true
      if (pendingTaps && !matchesBattle(pendingTaps, userId)) clearTaps()
      setStatus('Live')
      publishState(state)
      return state
    } catch (error) {
      if (error instanceof JoinRejection) throw error
      if (httpStatus === 429 || error?.status === 429) backOff()
      connected = false
      // A failed write may have reached the server. Resume with a fresh snapshot.
      clearTaps()
      if (Date.now() < retryAt) setStatus('The arena is busy. Retrying…')
      else setStatus(method === 'arena_join'
        ? 'Couldn’t confirm your borough. Reconnecting…'
        : 'Reconnecting to the arena…')
      return null
    } finally {
      request = undefined
      scheduleTaps()
    }
  })()
  return request
}

function poll() {
  if (!request && !joining) return requestState('arena_state')
}

function scheduleTaps() {
  if (tapTimer !== undefined || !pendingTaps || request || joining) return
  tapTimer = setTimeout(() => {
    tapTimer = undefined
    if (request || joining) return
    const batch = pendingTaps
    pendingTaps = undefined
    if (!connected || !batch || !matchesBattle(batch, stateUserId)) return
    void requestState('arena_tap', { p_round: batch.roundId, p_count: batch.count }, batch)
  }, TAP_BATCH_MS)
}

export function start(onState, onStatus) {
  if (started) return request
  started = true
  publishState = onState
  publishStatus = onStatus

  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = import.meta.env
  try {
    client = createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true },
      global: { fetch: fetchWithTimeout },
    })
  } catch {
    setStatus('The arena connection is not configured.')
    return
  }

  setStatus('Connecting to the arena…')
  setInterval(poll, POLL_MS)
  window.addEventListener('online', poll)
  return poll()
}

export async function join(team, name = '') {
  if (!client || joining || !TEAMS.has(team) || typeof name !== 'string') return null
  joining = true
  clearTaps()
  try {
    await request
    const result = await requestState('arena_join', { p_team: team, p_name: name.trim() })
    if (!result) throw new Error('The arena could not confirm your borough. Please try again.')
    return result
  } finally {
    joining = false
  }
}

export function tap() {
  if (!connected || joining || Date.now() < retryAt || state.phase !== 'battle' || !state.me.team) return false
  pendingTaps ??= { roundId: state.roundId, team: state.me.team, userId: stateUserId, count: 0 }
  if (pendingTaps.count === MAX_TAPS) return false
  pendingTaps.count += 1
  scheduleTaps()
  return true
}
