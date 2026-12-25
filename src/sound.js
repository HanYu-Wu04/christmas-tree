import { useEffect, useRef, useState } from 'react'

const base = import.meta.env.BASE_URL + 'audio/'
const defaultTracks = [
  {
    id: 'special-person',
    title: '特别的人',
    url: base + encodeURIComponent('特别的人.mp3'),
  },
  {
    id: 'jingle-bell-rock',
    title: 'Bobby Helms - Jingle Bell Rock',
    url: base + encodeURIComponent('Bobby Helms - Jingle Bell Rock (Lyrics).mp3'),
  },
  {
    id: 'rockin-around-the-christmas-tree',
    title: "Brenda Lee - Rockin' Around The Christmas Tree",
    url: base + encodeURIComponent("Brenda Lee - Rockin' Around The Christmas Tree (Official Music Video).mp3"),
  },
  {
    id: 'all-i-want-for-christmas',
    title: 'Mariah Carey - All I Want for Christmas Is You',
    url: base + encodeURIComponent('Mariah Carey - All I Want for Christmas Is You (Make My Wish Come True Edition).mp3'),
  },
  {
    id: 'last-christmas',
    title: 'Wham! - Last Christmas',
    url: base + encodeURIComponent('Wham! - Last Christmas (Official Video).mp3'),
  },
  {
    id: 'ban-liang-qing',
    title: '半两青',
    url: base + encodeURIComponent('半两青-7431680735418780962-music-ttget.com.mp3'),
  },
  {
    id: 'christmas-star',
    title: '周杰倫 - 聖誕星 Christmas Star',
    url: base + encodeURIComponent('周杰倫 JAY CHOU (feat. 楊瑞代) 【聖誕星 Christmas Star】Official MV.mp3'),
  },
  {
    id: 'love-confession',
    title: '周杰倫 - 告白氣球 Love Confession',
    url: base + encodeURIComponent('周杰倫 Jay Chou (特別演出 派偉俊)【告白氣球 Love Confession】Official MV.mp3'),
  },
]

export const defaultTrack = defaultTracks[0].url

function shuffle(items, avoidFirstId = null) {
  const next = items.slice()
  for (let i = next.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[next[i], next[j]] = [next[j], next[i]]
  }
  if (avoidFirstId && next.length > 1 && next[0].id === avoidFirstId) {
    const swap = 1 + Math.floor(Math.random() * (next.length - 1))
    ;[next[0], next[swap]] = [next[swap], next[0]]
  }
  return next
}

export function useSound(level) {
  const element = useRef(null)
  const graph = useRef(null)
  const requested = useRef(true)
  const revision = useRef(0)
  const localUrls = useRef(new Set())
  const tracksRef = useRef(defaultTracks)
  const queueRef = useRef(null)
  if (!queueRef.current) {
    const specialPerson = defaultTracks.find((track) => track.id === 'special-person')
    const loveConfession = defaultTracks.find((track) => track.id === 'love-confession')
    const remaining = defaultTracks.filter(
      (track) => track !== specialPerson && track !== loveConfession,
    )
    queueRef.current = [
      specialPerson,
      loveConfession,
      specialPerson,
      loveConfession,
      ...shuffle(remaining),
    ].filter(Boolean)
  }
  const posRef = useRef(0)
  const errorStreakRef = useRef(0)

  const [playing, setPlaying] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [title, setTitle] = useState(() => queueRef.current[0].title)
  const [index, setIndex] = useState(0)
  const [count, setCount] = useState(() => queueRef.current.length)
  const [failed, setFailed] = useState(false)
  const [file, setFile] = useState(null)

  function connect() {
    const AudioContext = window.AudioContext || window.webkitAudioContext
    if (!AudioContext || !element.current) return
    if (!graph.current) {
      const context = new AudioContext()
      const source = context.createMediaElementSource(element.current)
      const analyser = context.createAnalyser()
      analyser.fftSize = 256
      analyser.smoothingTimeConstant = 0.79
      source.connect(analyser)
      analyser.connect(context.destination)
      graph.current = { context, analyser, values: new Uint8Array(analyser.frequencyBinCount) }
    }
    const context = graph.current.context
    if (context.state === 'suspended') context.resume().catch(() => {})
  }

  async function play(interaction = false) {
    const audio = element.current
    if (!audio) return
    const id = ++revision.current
    requested.current = true
    if (interaction) {
      try { connect() } catch {}
    }
    try {
      await audio.play()
      if (id !== revision.current) return
      setBlocked(false)
      setFailed(false)
      errorStreakRef.current = 0
    } catch (error) {
      if (id !== revision.current) return
      setBlocked(error.name === 'NotAllowedError')
      setFailed(error.name === 'NotSupportedError')
    }
  }

  function loadCurrent(autoPlay = true, interaction = false) {
    const audio = element.current
    const current = queueRef.current[posRef.current]
    if (!audio || !current) return
    audio.src = current.url
    setTitle(current.title)
    setIndex(posRef.current)
    setCount(queueRef.current.length)
    setFailed(false)
    if (autoPlay) play(interaction)
  }

  function pause() {
    revision.current++
    requested.current = false
    element.current?.pause()
    setBlocked(false)
  }

  function unlock() {
    if (!requested.current || !element.current) return
    if (element.current.paused) play(true)
    else { try { connect() } catch {} }
  }

  function next(interaction = true) {
    const q = queueRef.current
    if (!q.length) return
    const nextPos = posRef.current + 1
    if (nextPos >= q.length) {
      const lastId = q[q.length - 1]?.id
      queueRef.current = shuffle(tracksRef.current, lastId)
      posRef.current = 0
    } else {
      posRef.current = nextPos
    }
    loadCurrent(true, interaction)
  }

  function previous(interaction = true) {
    const q = queueRef.current
    if (!q.length) return
    posRef.current = (posRef.current - 1 + q.length) % q.length
    loadCurrent(true, interaction)
  }

  function upload(uploadedFile) {
    if (!uploadedFile) return
    const url = URL.createObjectURL(uploadedFile)
    localUrls.current.add(url)
    const entry = {
      id: 'upload-' + Date.now() + '-' + Math.random().toString(36).slice(2),
      title: uploadedFile.name.replace(/\.[^.]+$/, ''),
      url,
      local: true,
    }
    tracksRef.current = [...tracksRef.current, entry]
    const nextQueue = queueRef.current.slice()
    nextQueue.splice(posRef.current + 1, 0, entry)
    queueRef.current = nextQueue
    setCount(queueRef.current.length)
    setFile(uploadedFile)
    setFailed(false)
  }

  function setSource(url, name = '本地音乐') {
    localUrls.current.add(url)
    const entry = {
      id: 'source-' + Date.now(),
      title: name,
      url,
      local: true,
    }
    tracksRef.current = [...tracksRef.current, entry]
    const nextQueue = queueRef.current.slice()
    nextQueue.splice(posRef.current + 1, 0, entry)
    queueRef.current = nextQueue
    posRef.current = posRef.current + 1
    loadCurrent(true, true)
  }

  useEffect(() => {
    const audio = element.current
    const start = () => setPlaying(true)
    const stop = () => setPlaying(false)
    const ended = () => {
      if (requested.current) next(false)
    }
    const ready = () => {
      if (requested.current && audio.paused && !blocked) play(false)
    }
    const error = () => {
      setPlaying(false)
      errorStreakRef.current += 1
      if (errorStreakRef.current < queueRef.current.length) {
        next(false)
      } else {
        setFailed(true)
      }
    }
    audio.addEventListener('playing', start)
    audio.addEventListener('pause', stop)
    audio.addEventListener('ended', ended)
    audio.addEventListener('error', error)
    audio.addEventListener('canplay', ready, { once: true })
    audio.volume = 0.58
    loadCurrent(true, false)
    let frame
    function analyse() {
      const chain = graph.current
      if (chain && !audio.paused) {
        chain.analyser.getByteFrequencyData(chain.values)
        let sum = 0
        for (let i = 1; i < chain.values.length; i++) sum += chain.values[i]
        level.current = Math.min(1, sum / ((chain.values.length - 1) * 72))
      } else level.current = 0
      frame = requestAnimationFrame(analyse)
    }
    frame = requestAnimationFrame(analyse)
    return () => {
      revision.current++
      audio.pause()
      audio.removeEventListener('playing', start)
      audio.removeEventListener('pause', stop)
      audio.removeEventListener('ended', ended)
      audio.removeEventListener('error', error)
      audio.removeEventListener('canplay', ready)
      cancelAnimationFrame(frame)
      graph.current?.context.close().catch(() => {})
      for (const url of localUrls.current) URL.revokeObjectURL(url)
      localUrls.current.clear()
    }
  }, [level])

  return {
    element,
    playing,
    blocked,
    title,
    index,
    count,
    failed,
    file,
    upload,
    unlock,
    setSource,
    next: () => next(true),
    previous: () => previous(true),
    toggle: () => (playing ? pause() : play(true)),
  }
}
