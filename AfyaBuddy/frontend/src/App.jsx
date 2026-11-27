import { useState, useRef, useEffect, useCallback } from "react"
import { Button } from "./components/ui/button"
import { Input } from "./components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "./components/ui/card"
import { Avatar, AvatarFallback } from "./components/ui/avatar"
import { Alert, AlertDescription } from "./components/ui/alert"
import { Badge } from "./components/ui/badge"
import { Separator } from "./components/ui/separator"
import { Progress } from "./components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./components/ui/tabs"
import { Switch } from "./components/ui/switch"
import {
  Send,
  Upload,
  AlertTriangle,
  Phone,
  Loader2,
  Globe,
  MapPin,
  Navigation,
  Clock,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Zap,
  Shield,
  Award,
  Users,
  Bell,
  Moon,
  Sun,
  Eye,
  Brain,
  Stethoscope,
  Share2,
  Star,
  Snowflake,
  Bot,
  Network,
  CheckCircle,
  XCircle,
  Trash2,
  UserPlus,
} from "lucide-react"
import logo from "./assets/afyabuddy-logo.png"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./components/ui/select"

// Import AI services
import { translateTextGoogle } from "./lib/ai-services"

/* ------------------------------------------------------------------ */
/*  BRAND                                                              */
/*  Teal  #02595A  (main)   Mint  #68DEC4  (accent)   Coral #FD7963    */
/*  Ink   #03302F  (dark pill buttons)   Page  #F1FAF7                 */
/* ------------------------------------------------------------------ */
const BRAND_GRADIENT = "bg-[#02595A]"

// Toggle switches: visible border in both themes, teal when ON, grey when OFF
const switchClass = (darkMode) =>
  `border-2 rounded-full ${
    darkMode ? "border-[#68DEC4]" : "border-[#02595A]"
  } data-[state=checked]:bg-[#0a7a77] data-[state=unchecked]:bg-gray-300`

const TAB_CLASS =
  "flex items-center justify-center gap-2 rounded-full py-2.5 font-semibold data-[state=active]:bg-[#03302F] data-[state=active]:text-white data-[state=active]:shadow-md"

// Floating white pill, like "999 / 112 SOS" on the landing page
const FloatPill = ({ children, className = "", darkMode }) => (
  <span
    className={`absolute z-10 rounded-full px-4 py-2 text-xs font-bold shadow-lg ${
      darkMode ? "bg-gray-800" : "bg-white"
    } ${className}`}
  >
    {children}
  </span>
)

// Where your backend lives. Set VITE_BACKEND_URL in a .env file to change it.
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "https://abigailwagura1--afya-buddy-backend-web.us-east.modal.run"

// Kenya emergency numbers
const EMERGENCY_NUMBER = "999"

// Where the user's own emergency contacts are saved (on their device only)
const CONTACTS_KEY = "afyabuddy_emergency_contacts"

// --- getTranslation lives OUTSIDE the App component so it can be reused ---
// eslint-disable-next-line react-refresh/only-export-components
export const getTranslation = async ({ key, selectedLanguage, translations, setAiStatus, translateTextGoogle }) => {
  const baseText = translations.en[key]

  // English: just return English
  if (selectedLanguage === "en") {
    return baseText
  }

  // Use a manual translation if we have one
  if (translations[selectedLanguage]?.[key]) {
    return translations[selectedLanguage][key]
  }

  // Otherwise, use Google Translate
  try {
    setAiStatus((prev) => ({ ...prev, translation: "processing" }))
    const result = await translateTextGoogle(baseText, "en", selectedLanguage, "ui")
    setAiStatus((prev) => ({ ...prev, translation: "ready" }))

    if (result.success) {
      return result.translatedText
    }
  } catch (error) {
    console.error("AI translation failed:", error)
    setAiStatus((prev) => ({ ...prev, translation: "error" }))
  }

  // Fall back to English if translation fails
  return baseText
}

// --- Small helper components (outside App so they are not re-created on every render) ---

const AIStatusIndicator = ({ status, label }) => {
  const color =
    status === "ready"
      ? "text-green-500"
      : status === "processing"
        ? "text-yellow-500"
        : status === "error"
          ? "text-red-500"
          : "text-gray-500"

  const icon =
    status === "ready" ? (
      <CheckCircle className="w-3 h-3" />
    ) : status === "processing" ? (
      <Loader2 className="w-3 h-3 animate-spin" />
    ) : status === "error" ? (
      <XCircle className="w-3 h-3" />
    ) : (
      <Network className="w-3 h-3" />
    )

  return (
    <div className={`flex items-center gap-1 text-xs ${color}`}>
      {icon}
      <span>{label}</span>
    </div>
  )
}

const DemoNotice = ({ darkMode, children }) => (
  <Alert className={darkMode ? "bg-yellow-900/20 border-yellow-700" : "bg-yellow-50 border-yellow-200"}>
    <AlertTriangle className="h-4 w-4 text-yellow-600" />
    <AlertDescription className={darkMode ? "text-yellow-300" : "text-yellow-800"}>{children}</AlertDescription>
  </Alert>
)

/* ------------------------------------------------------------------ */
/*  FIRST AID: backend call + response cleanup                         */
/* ------------------------------------------------------------------ */

// The agent can return its JSON as a string wrapped in ```json fences, with steps
// already numbered ("1. Wash...") and lists that are sometimes strings, arrays, or
// objects like { signs_of_infection: [...] }. These helpers turn any of that into
// one clean object that React can always render.
const toList = (value) => {
  if (value === null || value === undefined || value === "") return []
  if (Array.isArray(value)) return value.flatMap(toList)
  if (typeof value === "object") return Object.values(value).flatMap(toList)
  return [String(value)]
}

const stripNumber = (s) => String(s).replace(/^\s*\d+[.)]\s*/, "")

const normalizeFirstAid = (raw) => {
  let data = raw

  // Unwrap { result: ... } style envelopes
  if (data && typeof data === "object" && !Array.isArray(data) && !data.steps) {
    data = data.result ?? data.raw ?? data.output ?? data.final_answer ?? data
  }

  // Parse JSON strings (with or without code fences)
  if (typeof data === "string") {
    const cleaned = data
      .replace(/^[\s\S]*?```(?:json)?\s*/i, "")
      .replace(/\s*```[\s\S]*$/, "")
      .trim()
    try {
      data = JSON.parse(cleaned)
    } catch {
      const start = data.indexOf("{")
      const end = data.lastIndexOf("}")
      try {
        data = JSON.parse(data.slice(start, end + 1))
      } catch {
        return null
      }
    }
  }

  if (!data || typeof data !== "object" || Array.isArray(data)) return null

  return {
    ...data,
    title: typeof data.title === "string" ? data.title : toList(data.title).join(" "),
    immediate_danger: toList(data.immediate_danger),
    steps: toList(data.steps).map(stripNumber),
    do_not: toList(data.do_not),
    seek_help_if: toList(data.seek_help_if),
    symptoms: toList(data.symptoms),
    recommendations: toList(data.recommendations),
    sources: toList(data.sources),
  }
}

async function getFirstAidStepsFromBackend(condition, targetLanguage = "en") {
  const response = await fetch(`${BACKEND_URL}/api/first-aid-steps`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ condition, target_language: targetLanguage }),
  })
  if (!response.ok) throw new Error("Failed to fetch first aid steps")
  return normalizeFirstAid(await response.json())
}

// eslint-disable-next-line no-unused-vars
async function getTranslationFromBackend(text, targetLanguage) {
  const response = await fetch(`${BACKEND_URL}/api/translate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, target_language: targetLanguage }),
  })
  if (!response.ok) throw new Error("Failed to fetch translation")
  return await response.json()
}

/* ------------------------------------------------------------------ */
/*  SITUATION ASSESSMENT: photo + description -> structured result     */
/* ------------------------------------------------------------------ */

// Shrinks any image source (video frame, bitmap) to max 768px and returns a JPEG data URL.
// Small images upload fast on mobile data and keep the request under the server limit.
const toJpegDataUrl = (source, width, height) => {
  const scale = Math.min(1, 768 / Math.max(width, height))
  const canvas = document.createElement("canvas")
  canvas.width = Math.round(width * scale)
  canvas.height = Math.round(height * scale)
  canvas.getContext("2d").drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL("image/jpeg", 0.7)
}

const dataUrlToBase64 = (dataUrl) => dataUrl.split(",")[1]

async function assessSituationFromBackend({ imageBase64, description, language }) {
  const response = await fetch(`${BACKEND_URL}/api/assess-situation`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image_base64: imageBase64 || null, description: description || "", language }),
  })
  if (!response.ok) throw new Error("Failed to assess the situation")
  return await response.json()
}

const SEVERITY_STYLES = {
  minor: "bg-[#DDF5EE] text-[#02595A]",
  moderate: "bg-yellow-100 text-yellow-800",
  severe: "bg-[#FD7963] text-white",
}

/* ------------------------------------------------------------------ */
/*  CLINICS: backend call + response cleanup                           */
/* ------------------------------------------------------------------ */

// Straight-line distance in km, used only if the backend doesn't send one
const haversineKm = (lat1, lng1, lat2, lng2) => {
  const toRad = (d) => (d * Math.PI) / 180
  const R = 6371
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

// Parses JSON that may be wrapped in ```json fences or surrounded by extra text
const parseJsonLoose = (value) => {
  if (typeof value !== "string") return value
  const text = value.replace(/```(?:json)?/gi, "").trim()
  try {
    return JSON.parse(text)
  } catch {
    // fall through to extracting the JSON portion
  }
  const starts = [text.indexOf("["), text.indexOf("{")].filter((i) => i !== -1)
  if (starts.length === 0) return null
  const end = Math.max(text.lastIndexOf("]"), text.lastIndexOf("}"))
  try {
    return JSON.parse(text.slice(Math.min(...starts), end + 1))
  } catch {
    return null
  }
}

// Turns whatever the backend returns into the exact shape the Clinics tab renders.
// Accepts an array, or an object like { clinics: [...] } / { results: [...] } / { result: "<json string>" }.
const normalizeClinics = (raw, userLat, userLng) => {
  let data = parseJsonLoose(raw)

  // Unwrap envelopes: { result: "<json string>" } -> string -> { clinics: [...] } -> array
  for (let i = 0; i < 4 && data && !Array.isArray(data); i++) {
    if (typeof data === "string") {
      data = parseJsonLoose(data)
    } else if (typeof data === "object") {
      data = data.clinics ?? data.results ?? data.data ?? data.result ?? data.raw ?? data.output ?? null
    } else {
      break
    }
  }
  if (!Array.isArray(data)) return []

  return data
    .map((c, i) => {
      const lat = Number(c.coordinates?.lat ?? c.lat ?? c.latitude ?? c.location?.lat)
      const lng = Number(c.coordinates?.lng ?? c.lng ?? c.longitude ?? c.location?.lng)
      const hasCoords = Number.isFinite(lat) && Number.isFinite(lng)

      let distance = Number(c.distance ?? c.distance_km)
      if (!Number.isFinite(distance)) {
        distance = hasCoords ? haversineKm(userLat, userLng, lat, lng) : 0
      }

      const rating = Number(c.rating)

      return {
        id: String(c.id ?? c.place_id ?? i),
        name: c.name ?? "Unnamed facility",
        address: c.address ?? c.vicinity ?? "",
        phone: c.phone ?? c.phone_number ?? "",
        type: c.type ?? "Healthcare Facility",
        isOpen: Boolean(c.isOpen ?? c.is_open ?? c.open_now),
        rating: Number.isFinite(rating) ? rating : 0,
        distance,
        coordinates: hasCoords ? { lat, lng } : null,
        aiRecommendation: c.aiRecommendation ?? c.ai_recommendation ?? c.recommendation ?? "",
        specializations: toList(c.specializations),
      }
    })
    .sort((a, b) => a.distance - b.distance)
}

async function getNearbyClinicsFromBackend(latitude, longitude) {
  const response = await fetch(`${BACKEND_URL}/api/find-clinics`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ latitude, longitude }),
  })
  if (!response.ok) throw new Error("Failed to fetch nearby clinics")
  return normalizeClinics(await response.json(), latitude, longitude)
}

function FirstAidInstructions({ data, darkMode }) {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null

  return (
    <div>
      {/* Only present on situation assessments */}
      {data.severity && (
        <div className="mb-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={SEVERITY_STYLES[data.severity] || ""}>{String(data.severity).toUpperCase()}</Badge>
            {data.confidence && <Badge variant="outline">Confidence: {data.confidence}</Badge>}
          </div>
          {data.situation && <p className="text-sm">{data.situation}</p>}
        </div>
      )}

      {data.title && (
        <h3 className={`font-bold mb-2 text-lg ${darkMode ? "text-yellow-300" : "text-[#02595A]"}`}>{data.title}</h3>
      )}

      {data.immediate_danger?.length > 0 && (
        <div className="mb-2">
          <span className="font-semibold text-sm">Immediate Danger:</span>
          <ul className="list-disc list-inside ml-4 text-sm">
            {data.immediate_danger.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </div>
      )}

      {data.steps?.length > 0 && (
        <div className="mb-2">
          <span className="font-semibold text-sm">Steps:</span>
          <ol className="list-decimal list-inside ml-4 text-sm">
            {data.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </div>
      )}

      {data.do_not?.length > 0 && (
        <div className="mb-2">
          <span className="font-semibold text-sm text-[#E0543D]">Do NOT:</span>
          <ul className="list-disc list-inside ml-4 text-sm text-[#E0543D]">
            {data.do_not.map((d, i) => (
              <li key={i}>{d}</li>
            ))}
          </ul>
        </div>
      )}

      {data.seek_help_if?.length > 0 && (
        <div className="mb-2">
          <span className="font-semibold text-sm text-[#E0543D]">Seek help if:</span>
          <ul className="list-disc list-inside ml-4 text-sm text-[#E0543D]">
            {data.seek_help_if.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}

      {data.symptoms?.length > 0 && (
        <div className="mb-2">
          <span className="font-semibold text-sm">Watch for these signs:</span>
          <ul className="list-disc list-inside ml-4 text-sm">
            {data.symptoms.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}

      {data.recommendations?.length > 0 && (
        <div className="mb-2">
          <span className="font-semibold text-sm text-[#02595A]">Recommendations:</span>
          <ul className="list-disc list-inside ml-4 text-sm text-[#0a7a77]">
            {data.recommendations.map((r, i) => (
              <li key={i}>{r}</li>
            ))}
          </ul>
        </div>
      )}

      {data.sources?.length > 0 && (
        <div className="mb-2">
          <span className="font-semibold text-sm">Sources:</span>
          <ul className="list-disc list-inside ml-4 text-sm">
            {data.sources.map((source, i) => (
              <li key={i}>{source}</li>
            ))}
          </ul>
        </div>
      )}

      {data.follow_up_question && <p className="mt-3 text-sm font-semibold">{data.follow_up_question}</p>}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  SITUATION SCANNER                                                  */
/*  Replaces the old facial-expression scan. Looks at the scene        */
/*  (injury, hazards, surroundings) plus what the user describes.      */
/* ------------------------------------------------------------------ */
function SituationScanner({ language, darkMode, mutedText, onAssessed }) {
  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const lastImageRef = useRef(null)
  const fileRef = useRef(null)
  const [cameraOn, setCameraOn] = useState(false)
  const [description, setDescription] = useState("")
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState("")

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setCameraOn(false)
  }, [])

  // Turn the camera off when leaving the tab
  useEffect(() => stopCamera, [stopCamera])

  // Attach the stream once the <video> element exists
  useEffect(() => {
    if (cameraOn && videoRef.current) videoRef.current.srcObject = streamRef.current
  }, [cameraOn])

  const startCamera = async () => {
    setError("")
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      })
      setCameraOn(true)
    } catch {
      setError("Camera unavailable. You can upload a photo or describe the situation instead.")
    }
  }

  const runAssessment = async (imageBase64) => {
    setLoading(true)
    setError("")
    try {
      const data = await assessSituationFromBackend({ imageBase64, description, language })
      setResult(data)
      onAssessed?.()
    } catch (err) {
      console.error("Situation assessment failed:", err)
      setError("Couldn't assess the situation. If someone is in danger, call 999 or 112 now.")
    } finally {
      setLoading(false)
    }
  }

  const assessFromCamera = () => {
    const v = videoRef.current
    if (!v || !v.videoWidth) return
    lastImageRef.current = dataUrlToBase64(toJpegDataUrl(v, v.videoWidth, v.videoHeight))
    stopCamera()
    runAssessment(lastImageRef.current)
  }

  const assessFromFile = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ""
    if (!file) return
    try {
      const bmp = await createImageBitmap(file)
      lastImageRef.current = dataUrlToBase64(toJpegDataUrl(bmp, bmp.width, bmp.height))
      runAssessment(lastImageRef.current)
    } catch {
      setError("That photo couldn't be read. Try another one.")
    }
  }

  // Used for follow-up answers and description-only assessments (re-uses the last photo if there is one)
  const assessFromDescription = () => runAssessment(lastImageRef.current || null)

  return (
    <div className="space-y-4">
      {cameraOn && (
        <video ref={videoRef} autoPlay playsInline muted className="w-full max-h-72 rounded-2xl bg-black object-cover" />
      )}

      <Input
        className="rounded-full px-5"
        placeholder="What happened? (optional, e.g. fell from a motorbike)"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
      />

      <div className="flex flex-wrap gap-2">
        {!cameraOn ? (
          <Button
            onClick={startCamera}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 bg-[#03302F] hover:bg-[#02595A] text-white"
          >
            <Eye className="w-4 h-4" /> Open camera
          </Button>
        ) : (
          <Button
            onClick={assessFromCamera}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 bg-[#FD7963] hover:bg-[#f2644d] text-white"
          >
            Assess this situation
          </Button>
        )}

        <input ref={fileRef} type="file" accept="image/*" onChange={assessFromFile} className="hidden" />
        <Button
          variant="outline"
          onClick={() => fileRef.current?.click()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 border border-[#02595A] text-[#02595A]"
        >
          <Upload className="w-4 h-4" /> Upload photo
        </Button>

        {!cameraOn && description.trim() && (
          <Button
            variant="outline"
            onClick={assessFromDescription}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-5 border border-[#02595A] text-[#02595A]"
          >
            Assess from description
          </Button>
        )}
      </div>

      <p className={`text-xs ${mutedText}`}>Photos are sent to our AI service for analysis and are not stored.</p>

      {loading && (
        <div className="flex items-center gap-2 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" /> Zuri is assessing the situation...
        </div>
      )}

      {error && <p className="text-sm text-[#E0543D]">{error}</p>}

      {result && !loading && (
        <div className={`rounded-2xl p-4 space-y-3 ${darkMode ? "bg-gray-700/50" : "bg-[#DDF5EE]"}`}>
          {result.severity === "severe" && (
            <Button
              onClick={() => window.open(`tel:${EMERGENCY_NUMBER}`, "_self")}
              className="w-full rounded-full bg-[#FD7963] hover:bg-[#f2644d] text-white font-bold"
            >
              <Phone className="w-4 h-4 mr-2" /> Call {EMERGENCY_NUMBER} now
            </Button>
          )}

          <FirstAidInstructions data={result} darkMode={darkMode} />

          {result.follow_up_question && (
            <p className={`text-xs ${mutedText}`}>
              Type your answer in the box above, then tap "Assess from description".
            </p>
          )}
        </div>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  ZURI LIVE: voice conversation. Listen -> look -> think -> speak.   */
/* ------------------------------------------------------------------ */
function ZuriLive({ language, darkMode, mutedText }) {
  const [active, setActive] = useState(false)
  const [status, setStatus] = useState("idle") // idle | listening | thinking | speaking
  const [turns, setTurns] = useState([])
  const [items, setItems] = useState([])
  const [severity, setSeverity] = useState("unknown")
  const [cameraOn, setCameraOn] = useState(false)
  const [typed, setTyped] = useState("")
  const [error, setError] = useState("")

  const videoRef = useRef(null)
  const streamRef = useRef(null)
  const recogRef = useRef(null)
  const activeRef = useRef(false)
  const historyRef = useRef([])
  const scrollRef = useRef(null)
  const listenRef = useRef(() => {})

  const lang = language === "sw" ? "sw-KE" : "en-US"

  const addTurn = (role, text) => {
    historyRef.current = [...historyRef.current, { role, text }]
    setTurns(historyRef.current)
  }

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" })
  }, [turns])

  // Attach the camera stream once the <video> element exists
  useEffect(() => {
    if (cameraOn && videoRef.current) videoRef.current.srcObject = streamRef.current
  }, [cameraOn])

  const stopListening = () => {
    const r = recogRef.current
    recogRef.current = null
    try {
      r?.abort()
    } catch {
      // already stopped
    }
  }

  const speak = (text, onDone) => {
    stopListening()
    speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = lang
    u.rate = 0.9
    u.pitch = 1
    u.onstart = () => setStatus("speaking")
    u.onend = () => onDone?.()
    u.onerror = () => onDone?.()
    speechSynthesis.speak(u)
  }

  const sendToZuri = async (text) => {
    stopListening()
    setStatus("thinking")
    setError("")

    // One camera frame per turn
    let imageBase64 = null
    const v = videoRef.current
    if (v && v.videoWidth) imageBase64 = dataUrlToBase64(toJpegDataUrl(v, v.videoWidth, v.videoHeight))

    // History starts at the first user turn (the model expects a user message first)
    const all = historyRef.current
    const firstUser = all.findIndex((t) => t.role === "user")
    const history = firstUser === -1 ? [] : all.slice(firstUser)

    if (text) addTurn("user", text)

    try {
      const res = await fetch(`${BACKEND_URL}/api/coach`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, image_base64: imageBase64, history, language }),
      })
      if (!res.ok) throw new Error("bad response")
      const data = await res.json()

      addTurn("model", data.spoken_reply)
      setSeverity(data.severity)
      if (data.items_needed?.length) setItems(data.items_needed)
      if (!activeRef.current) return
      speak(data.spoken_reply, () => activeRef.current && listenRef.current())
    } catch (err) {
      console.error("Zuri turn failed:", err)
      setError("Connection problem. If someone is in danger, call 999 or 112 now.")
      if (activeRef.current) listenRef.current()
    }
  }

  const listen = () => {
    if (!activeRef.current) return
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) {
      setError("Voice input isn't supported on this browser. Type below instead.")
      setStatus("idle")
      return
    }
    const r = new SR()
    r.lang = lang
    r.continuous = false
    r.interimResults = false
    let gotResult = false
    r.onstart = () => setStatus("listening")
    r.onresult = (e) => {
      gotResult = true
      sendToZuri(e.results[0][0].transcript)
    }
    r.onerror = () => {}
    r.onend = () => {
      // Chrome stops after a silence: quietly start again
      if (!gotResult && activeRef.current && recogRef.current === r) setTimeout(() => listenRef.current(), 300)
    }
    recogRef.current = r
    try {
      r.start()
    } catch {
      // already started
    }
  }
  listenRef.current = listen

  const start = async () => {
    setError("")
    activeRef.current = true
    setActive(true)
    historyRef.current = []
    setTurns([])
    setItems([])
    setSeverity("unknown")

    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
      setCameraOn(true)
    } catch {
      setError("Camera unavailable, so Zuri will rely on what you tell it.")
    }

    const greeting =
      language === "sw"
        ? "Niko hapa nawe. Pumua taratibu. Niambie, nini kinatokea?"
        : "I'm here with you. Take a breath. Tell me what's happening."
    addTurn("model", greeting)
    speak(greeting, () => activeRef.current && listenRef.current())
  }

  const end = () => {
    activeRef.current = false
    setActive(false)
    setStatus("idle")
    stopListening()
    speechSynthesis.cancel()
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    setCameraOn(false)
  }

  // Stop everything when the user leaves the tab
  useEffect(() => end, []) // eslint-disable-line react-hooks/exhaustive-deps

  const submitTyped = (e) => {
    e.preventDefault()
    const text = typed.trim()
    if (!text || status === "thinking") return
    setTyped("")
    speechSynthesis.cancel()
    sendToZuri(text)
  }

  const STATUS_LABEL = {
    idle: "Not started",
    listening: "Listening...",
    thinking: "Zuri is thinking...",
    speaking: "Zuri is speaking...",
  }

  return (
    <div className="space-y-4">
      {!active ? (
        <Button
          onClick={start}
          className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full px-6 py-6 text-base font-bold bg-[#FD7963] hover:bg-[#f2644d] text-white"
        >
          <Mic className="w-5 h-5" /> Talk to Zuri
        </Button>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-semibold">
              {status === "thinking" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Volume2 className="w-4 h-4" />}
              {STATUS_LABEL[status]}
            </span>
            <Button
              onClick={end}
              variant="outline"
              className="inline-flex items-center gap-2 rounded-full border border-[#02595A] text-[#02595A]"
            >
              End call
            </Button>
          </div>

          {severity === "severe" && (
            <Button
              onClick={() => window.open(`tel:${EMERGENCY_NUMBER}`, "_self")}
              className="w-full inline-flex items-center justify-center gap-2 rounded-full bg-[#FD7963] hover:bg-[#f2644d] text-white font-bold"
            >
              <Phone className="w-4 h-4" /> Call {EMERGENCY_NUMBER} now
            </Button>
          )}

          {cameraOn && (
            <video ref={videoRef} autoPlay playsInline muted className="w-full max-h-56 rounded-2xl bg-black object-cover" />
          )}

          <div
            ref={scrollRef}
            className={`max-h-64 overflow-y-auto space-y-2 rounded-2xl p-3 ${darkMode ? "bg-gray-700/50" : "bg-[#DDF5EE]"}`}
          >
            {turns.map((turn, i) => (
              <p
                key={i}
                className={`text-sm rounded-2xl px-3 py-2 w-fit max-w-[90%] ${
                  turn.role === "user" ? "ml-auto bg-[#02595A] text-white" : darkMode ? "bg-gray-600" : "bg-white"
                }`}
              >
                {turn.text}
              </p>
            ))}
          </div>

          {items.length > 0 && (
            <div className="rounded-2xl border border-[#BFE9DD] p-3">
              <p className="font-semibold text-sm mb-1">What you'll need</p>
              <ul className="text-sm space-y-1">
                {items.map((it, i) => (
                  <li key={i}>
                    <strong>{it.item}</strong>
                    <span className={mutedText}> (no {it.item.toLowerCase()}? Use {it.alternative})</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <form onSubmit={submitTyped} className="flex gap-2">
            <Input
              className="rounded-full px-5"
              placeholder="Or type here if it's too loud to talk"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
            <Button
              type="submit"
              disabled={!typed.trim() || status === "thinking"}
              className="rounded-full bg-[#03302F] hover:bg-[#02595A] text-white"
              title="Send"
            >
              <Send className="w-4 h-4" />
            </Button>
          </form>
        </>
      )}

      {error && <p className="text-sm text-[#E0543D]">{error}</p>}
      <p className={`text-xs ${mutedText}`}>
        Zuri gives first aid guidance only and can't replace emergency services. Camera photos are sent for analysis and
        are not stored.
      </p>
    </div>
  )
}

const App = ({ onBack }) => {
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [uploadedImage, setUploadedImage] = useState(null)
  const fileInputRef = useRef(null)

  const [selectedLanguage, setSelectedLanguage] = useState("en")
  const [darkMode, setDarkMode] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [voiceEnabled, setVoiceEnabled] = useState(true)
  const [activeTab, setActiveTab] = useState("chat")
  const [lastFirstAidQuery, setLastFirstAidQuery] = useState(null)

  // AI service status indicators
  const [aiStatus, setAiStatus] = useState({
    location: "ready",
    translation: "ready",
    vision: "ready",
  })

  const [achievements, setAchievements] = useState([
    {
      id: "1",
      title: "AI Medical Expert",
      description: "Completed first AI-powered medical consultation",
      icon: "🤖",
      unlocked: false,
      progress: 0,
    },
    {
      id: "2",
      title: "Multilingual Helper",
      description: "Used AI translation in 3 languages",
      icon: "🌍",
      unlocked: false,
      progress: 1,
    },
    {
      id: "3",
      title: "Situation Scanner",
      description: "Completed 5 situation scans",
      icon: "🔬",
      unlocked: false,
      progress: 0,
    },
    {
      id: "4",
      title: "Location Expert",
      description: "Found clinics using AI location services",
      icon: "📍",
      unlocked: true,
      progress: 100,
    },
  ])

  // Emergency contacts: added by the user, saved on this device only
  const [emergencyContacts, setEmergencyContacts] = useState(() => {
    try {
      const saved = localStorage.getItem(CONTACTS_KEY)
      return saved ? JSON.parse(saved) : []
    } catch {
      return []
    }
  })
  const [newContact, setNewContact] = useState({ name: "", phone: "", relation: "" })
  const [contactError, setContactError] = useState("")

  // Save contacts whenever they change
  useEffect(() => {
    try {
      localStorage.setItem(CONTACTS_KEY, JSON.stringify(emergencyContacts))
    } catch {
      // storage unavailable: contacts just won't persist
    }
  }, [emergencyContacts])

  const addContact = (e) => {
    e.preventDefault()
    const name = newContact.name.trim()
    const phone = newContact.phone.trim()
    const relation = newContact.relation.trim()

    if (!name) {
      setContactError("Enter the contact's name.")
      return
    }
    if (phone.replace(/\D/g, "").length < 7) {
      setContactError("Enter a valid phone number.")
      return
    }

    setEmergencyContacts((prev) => [
      ...prev,
      { id: Date.now().toString(), name, phone, relation: relation || "Emergency contact" },
    ])
    setNewContact({ name: "", phone: "", relation: "" })
    setContactError("")
  }

  const removeContact = (id) => {
    setEmergencyContacts((prev) => prev.filter((c) => c.id !== id))
  }

  const [isEmergencyMode, setIsEmergencyMode] = useState(false)
  const [sosCountdown, setSosCountdown] = useState(0)

  // Demo-only coach and predictions
  const [aiCoachMessages, setAiCoachMessages] = useState([])

  const [healthPredictions] = useState([
    { condition: "Dehydration Risk", probability: 15, timeframe: "Next 2 hours", prevention: "Drink 500ml water" },
    { condition: "Stress Overload", probability: 35, timeframe: "Today", prevention: "Take 10min meditation break" },
    { condition: "Sleep Deprivation", probability: 60, timeframe: "Tonight", prevention: "Sleep by 10 PM" },
  ])

  const languages = [
    { code: "en", name: "English", nativeName: "English" },
    { code: "sw", name: "Swahili", nativeName: "Kiswahili" },
  ]

  const [location, setLocation] = useState({
    latitude: null,
    longitude: null,
    error: null,
    loading: false,
  })
  const [nearbyClinics, setNearbyClinics] = useState([])
  const [showClinics, setShowClinics] = useState(false)

  // Animations
  const [pulseAnimation, setPulseAnimation] = useState(false)
  const [emergencyPulse, setEmergencyPulse] = useState(false)

  // Translated chat title
  const [translatedTitle, setTranslatedTitle] = useState("AI Medical Consultation")

  const translations = {
    en: {
      title: "AfyaBuddy AI",
      subtitle: "Your AI-Powered First Aid Assistant",
      emergencyDisclaimer: "AI Emergency Disclaimer:",
      emergencyText:
        "This AI assistant provides general first aid guidance only. In serious emergencies, call your local emergency number immediately (999 or 112 in Kenya). Always seek professional medical help for severe injuries.",
      emergencyCall: "Emergency Call",
      emergencyCallDesc: "Call 999 or 112 immediately",
      askQuestion: "Ask AI Assistant",
      askQuestionDesc: "Get AI-powered first aid guidance",
      uploadImage: "AI Image Analysis",
      uploadImageDesc: "AI-powered accident photo analysis",
      firstAidChat: "AI Medical Consultation",
      placeholder: "Ask your AI medical assistant anything...",
      commonTopics: "AI-Powered First Aid Topics",
      analyzing: "AI is analyzing and preparing expert response...",
      welcomeMessage:
        "Hello! I'm AfyaBuddy AI, powered by advanced AI technology. I can provide expert medical guidance, analyze images, translate to local languages, and find the best healthcare facilities near you!",
      selectLanguage: "Select Language (AI Translated)",
      vitalSigns: "AI Vital Signs Monitor",
      achievements: "AI Achievements",
      emergencyContacts: "Emergency Contacts",
      sosMode: "SOS Emergency Mode",
      darkMode: "Dark Mode",
      voiceMode: "AI Voice Assistant",
    },
    sw: {
      title: "AfyaBuddy AI",
      subtitle: "Msaidizi Wako wa AI wa Huduma za Kwanza",
      emergencyDisclaimer: "Onyo la Dharura la AI:",
      emergencyText:
        "Msaidizi huu wa AI anatoa mwongozo wa jumla wa huduma za kwanza tu. Katika hali za dharura kali, piga simu ya dharura ya eneo lako mara moja (999 au 112 nchini Kenya). Tafuta msaada wa kitaaluma kila wakati kwa majeraha makubwa.",
      emergencyCall: "Simu ya Dharura",
      emergencyCallDesc: "Piga 999 au 112 mara moja",
      askQuestion: "Uliza Msaidizi wa AI",
      askQuestionDesc: "Pata mwongozo wa AI wa huduma za kwanza",
      uploadImage: "Uchambuzi wa Picha wa AI",
      uploadImageDesc: "Uchambuzi wa picha za ajali kwa AI",
      firstAidChat: "Mazungumzo ya Matibabu ya AI",
      placeholder: "Uliza msaidizi wako wa matibabu wa AI chochote...",
      commonTopics: "Mada za Huduma za Kwanza za AI",
      analyzing: "AI inachunguza na kuandaa jibu la kitaalamu...",
      welcomeMessage:
        "Hujambo! Mimi ni AfyaBuddy AI, ninayetumia teknolojia ya hali ya juu ya AI. Ninaweza kutoa mwongozo wa kitaalamu wa matibabu, kuchunguza picha, kutafsiri kwa lugha za ndani, na kupata vituo bora vya afya karibu nawe!",
      selectLanguage: "Chagua Lugha (Imetafsiriwa na AI)",
      vitalSigns: "Kifuatiliaji cha Dalili za Kimwili cha AI",
      achievements: "Mafanikio ya AI",
      emergencyContacts: "Anwani za Dharura",
      sosMode: "Hali ya Dharura ya SOS",
      darkMode: "Hali ya Giza",
      voiceMode: "Msaidizi wa Sauti wa AI",
    },
  }

  const t = translations[selectedLanguage] || translations.en

  // Shared card style (light / dark)
  const cardCls = darkMode
    ? "bg-gray-800 border-gray-700 rounded-[28px]"
    : "bg-white border-[#E4F1EC] rounded-[28px] shadow-[0_20px_50px_-20px_rgba(2,89,90,0.25)]"
  const mutedText = darkMode ? "text-gray-400" : "text-[#4C6A64]"

  /* -------------------------- EFFECTS -------------------------- */

  // Re-fetch the last first-aid answer when the language changes
  useEffect(() => {
    if (!lastFirstAidQuery) return

    const lastAssistantMsgIndex = messages
      .slice()
      .reverse()
      .findIndex((msg) => msg.type === "assistant" && typeof msg.content === "object" && msg.content.steps)

    if (lastAssistantMsgIndex === -1) return

    const idxToRemove = messages.length - 1 - lastAssistantMsgIndex
    const newMessages = messages.filter((_, i) => i !== idxToRemove)

    setIsLoading(true)
    getFirstAidStepsFromBackend(lastFirstAidQuery, selectedLanguage)
      .then((data) => {
        if (data && data.steps?.length) {
          setMessages([
            ...newMessages,
            {
              id: (Date.now() + 1).toString(),
              type: "assistant",
              content: data,
              timestamp: new Date(),
              isAI: true,
            },
          ])
        }
        setIsLoading(false)
      })
      .catch(() => setIsLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLanguage])

  // Welcome message
  useEffect(() => {
    const welcomeMessage = {
      id: "welcome",
      type: "assistant",
      content: `🤖 Welcome to AfyaBuddy AI! I'm here to help with:

🩺 **First aid guidance** - Clear steps for the situation you describe
📷 **Photo assessment** - Upload a photo and I'll check the situation
🗣️ **Translation** - English & Kiswahili
📍 **Nearby clinics** - Find healthcare facilities close to you

How can I assist you today? You can ask questions, upload a photo, or use voice commands!`,
      timestamp: new Date(),
      isAI: true,
    }
    setMessages([welcomeMessage])
  }, [])

  // SOS action. useCallback keeps it stable so the countdown effect doesn't re-fire.
  // NOTE: this only logs to the console for now. It does not send real alerts yet.
  const triggerEmergencySOS = useCallback(() => {
    setEmergencyPulse(true)
    setIsEmergencyMode(false) // stop the countdown right away so this only fires once

    // Simulated emergency actions
    emergencyContacts.forEach((contact) => {
      console.log(`Sending emergency alert to ${contact.name}: ${contact.phone}`)
    })

    if (location.latitude && location.longitude) {
      const locationMessage = `Emergency! I need help. My location: https://maps.google.com/?q=${location.latitude},${location.longitude}`
      console.log("Emergency location shared:", locationMessage)
    }

    setTimeout(() => setEmergencyPulse(false), 5000)
  }, [emergencyContacts, location.latitude, location.longitude])

  // SOS countdown
  useEffect(() => {
    if (sosCountdown > 0) {
      const timer = setTimeout(() => setSosCountdown((c) => c - 1), 1000)
      return () => clearTimeout(timer)
    } else if (sosCountdown === 0 && isEmergencyMode) {
      triggerEmergencySOS()
    }
  }, [sosCountdown, isEmergencyMode, triggerEmergencySOS])

  // Translate the chat title when the language changes
  useEffect(() => {
    getTranslation({
      key: "firstAidChat",
      selectedLanguage,
      translations,
      setAiStatus,
      translateTextGoogle,
    }).then(setTranslatedTitle)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLanguage])

  /* -------------------------- ACTIONS -------------------------- */

  const startVoiceRecognition = () => {
    if (!("webkitSpeechRecognition" in window)) {
      alert("Speech recognition not supported in this browser")
      return
    }

    const recognition = new window.webkitSpeechRecognition()
    recognition.continuous = false
    recognition.interimResults = false
    recognition.lang = selectedLanguage === "sw" ? "sw-KE" : "en-US"

    recognition.onstart = () => {
      setIsListening(true)
      setPulseAnimation(true)
    }

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript
      setInput(transcript)
      setIsListening(false)
      setPulseAnimation(false)
    }

    recognition.onerror = () => {
      setIsListening(false)
      setPulseAnimation(false)
    }

    recognition.onend = () => {
      setIsListening(false)
      setPulseAnimation(false)
    }

    recognition.start()
  }

  const speakText = async (text) => {
    if (!voiceEnabled) return

    let textToSpeak = text
    if (selectedLanguage !== "en") {
      try {
        const result = await translateTextGoogle(text, "en", selectedLanguage, "speech")
        if (result.success) {
          textToSpeak = result.translatedText
        }
      } catch (error) {
        console.error("Speech translation failed:", error)
      }
    }

    const utterance = new SpeechSynthesisUtterance(textToSpeak)
    utterance.lang = selectedLanguage === "sw" ? "sw-KE" : "en-US"
    utterance.rate = 0.8
    utterance.pitch = 1

    utterance.onstart = () => setIsSpeaking(true)
    utterance.onend = () => setIsSpeaking(false)

    speechSynthesis.speak(utterance)
  }

  const startSOSCountdown = () => {
    setIsEmergencyMode(true)
    setSosCountdown(10)
  }

  const cancelSOS = () => {
    setIsEmergencyMode(false)
    setSosCountdown(0)
  }

  const getCurrentLocation = () => {
    setLocation((prev) => ({ ...prev, loading: true, error: null }))

    if (!navigator.geolocation) {
      setLocation((prev) => ({
        ...prev,
        loading: false,
        error: "Geolocation is not supported by this browser.",
      }))
      return
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          error: null,
          loading: false,
        })
        findNearbyClinicsAI(position.coords.latitude, position.coords.longitude)
      },
      () => {
        setLocation((prev) => ({
          ...prev,
          loading: false,
          error: "Unable to retrieve your location. Please enable location services.",
        }))
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 },
    )
  }

  const findNearbyClinicsAI = async (userLat, userLng) => {
    try {
      setAiStatus((prev) => ({ ...prev, location: "processing" }))

      const clinics = await getNearbyClinicsFromBackend(userLat, userLng)
      if (clinics.length === 0) throw new Error("No clinics returned")

      setAiStatus((prev) => ({ ...prev, location: "ready" }))
      setNearbyClinics(clinics)
      setShowClinics(true)

      setAchievements((prev) =>
        prev.map((achievement) =>
          achievement.id === "4" ? { ...achievement, unlocked: true, progress: 100 } : achievement,
        ),
      )
    } catch (error) {
      console.error("Backend clinic search failed:", error)
      setAiStatus((prev) => ({ ...prev, location: "error" }))
      setShowClinics(false)
      setLocation((prev) => ({
        ...prev,
        error: "Couldn't load nearby clinics. Please try again, or call 999 in an emergency.",
      }))
    }
  }

  // Called by the scanner after each successful assessment
  const handleScanCompleted = useCallback(() => {
    setAchievements((prev) =>
      prev.map((achievement) => {
        if (achievement.id === "3" && !achievement.unlocked) {
          const count = Math.min(5, Math.round((achievement.progress / 100) * 5) + 1)
          return { ...achievement, progress: count * 20, unlocked: count >= 5 }
        }
        return achievement
      }),
    )
  }, [])

  // The chat photo is shrunk right away so the request stays small
  const handleImageUpload = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    try {
      const bmp = await createImageBitmap(file)
      setUploadedImage(toJpegDataUrl(bmp, bmp.width, bmp.height))
    } catch {
      alert("That photo couldn't be read. Try another one.")
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!input.trim() && !uploadedImage) return

    const userMessage = {
      id: Date.now().toString(),
      type: "user",
      content: input || "Image uploaded for AI analysis",
      image: uploadedImage || undefined,
      timestamp: new Date(),
      isVoice: isListening,
    }

    const imageToSend = uploadedImage
    const typedText = input.trim()

    setMessages((prev) => [...prev, userMessage])
    setIsLoading(true)
    setInput("")
    setUploadedImage(null)

    try {
      let data

      if (imageToSend) {
        // Photo (with or without text): assess the actual situation
        setAiStatus((prev) => ({ ...prev, vision: "processing" }))
        data = await assessSituationFromBackend({
          imageBase64: dataUrlToBase64(imageToSend),
          description: typedText,
          language: selectedLanguage,
        })
        setAiStatus((prev) => ({ ...prev, vision: "ready" }))
        handleScanCompleted()
      } else {
        // Text only: normal first aid guidance
        data = await getFirstAidStepsFromBackend(userMessage.content, selectedLanguage)
        if (data?.steps?.length) setLastFirstAidQuery(userMessage.content)
      }

      if (data && data.steps?.length) {
        setMessages((prev) => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            type: "assistant",
            content: data, // Pass the entire response object
            timestamp: new Date(),
            isAI: true,
            urgencyLevel: data.severity === "severe" ? "high" : undefined,
          },
        ])

        // Read the first aid steps aloud
        speakText(`Here are the first aid steps: ${data.steps.join(", ")}`)
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            type: "assistant",
            content: "No specific steps found. Please try again.",
            timestamp: new Date(),
            isAI: true,
            isError: true,
          },
        ])
      }
    } catch (error) {
      console.error("Error fetching first aid steps:", error)
      setAiStatus((prev) => ({ ...prev, vision: "error" }))
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          type: "assistant",
          content: "Unable to get a response. If someone is in danger, call 999 or 112 now.",
          timestamp: new Date(),
          isAI: true,
          isError: true,
        },
      ])
    } finally {
      setIsLoading(false)
    }
  }

  const startAIHealthCoach = () => {
    const coachMessages = [
      "🤖 Health Coach activated! Here are a few general wellness tips.",
      "💡 Try 5 minutes of slow, guided breathing to ease stress.",
      "🏃‍♂️ A 10-minute walk can boost your energy.",
      "💧 Drink water regularly, especially in warm weather.",
      "🧘‍♀️ A short mindfulness break can help you reset.",
    ]

    setAiCoachMessages(coachMessages)
  }

  const shareLiveLocation = () => {
    if (!navigator.geolocation) {
      alert("Geolocation is not supported by your browser.")
      return
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords
        const shareData = {
          title: "Emergency Location",
          text: `I need help! My live location: https://maps.google.com/?q=${latitude},${longitude}`,
        }
        if (navigator.share) {
          navigator.share(shareData).catch(() => {})
        } else {
          navigator.clipboard.writeText(shareData.text)
          alert("Location copied to clipboard!")
        }
      },
      () => {
        alert("Unable to retrieve your location. Please enable location services.")
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    )
  }

  /* -------------------------- RENDER -------------------------- */

  return (
    <div
      className={`min-h-screen transition-colors duration-500 ${
        darkMode ? "bg-gradient-to-br from-gray-900 to-[#02595A] text-white" : "bg-[#F1FAF7] text-[#02595A]"
      }`}
    >
      {/* Header: same layout as the landing nav */}
      <header className={`${darkMode ? "bg-gray-900/80" : "bg-[#F1FAF7]/90"} backdrop-blur-md sticky top-0 z-20`}>
        <div className="max-w-6xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className={`${darkMode ? "bg-white rounded-xl px-2 py-1" : ""} ${emergencyPulse ? "animate-bounce" : ""} ${pulseAnimation ? "animate-pulse" : ""}`}
            >
              <img
                src={logo}
                alt="AfyaBuddy"
                className="h-11 w-auto"
                onError={(e) => {
                  e.currentTarget.style.display = "none"
                  e.currentTarget.nextElementSibling.style.display = "block"
                }}
              />
              <span style={{ display: "none" }} className="text-2xl font-bold text-[#02595A]">
                AfyaBuddy
              </span>
            </div>
            <div className="hidden md:flex flex-wrap gap-x-4 gap-y-1">
              <AIStatusIndicator status={aiStatus.location} label="Maps" />
              <AIStatusIndicator status={aiStatus.translation} label="Translate" />
              <AIStatusIndicator status={aiStatus.vision} label="Vision" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Voice toggle */}
            <div className="flex items-center gap-2">
              {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              <Switch checked={voiceEnabled} onCheckedChange={setVoiceEnabled} className={switchClass(darkMode)} />
            </div>

            {/* Dark mode toggle */}
            <div className="flex items-center gap-2">
              {darkMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              <Switch checked={darkMode} onCheckedChange={setDarkMode} className={switchClass(darkMode)} />
            </div>

            {/* Language selector */}
            <div className="flex items-center gap-2 bg-white rounded-full pl-3 text-gray-900 shadow-sm">
              <Globe className="w-4 h-4" />
              <Select value={selectedLanguage} onValueChange={setSelectedLanguage}>
                <SelectTrigger className="w-[150px] border-0 bg-transparent rounded-full focus:ring-0">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  {languages.map((lang) => (
                    <SelectItem key={lang.code} value={lang.code}>
                      <div className="flex flex-col">
                        <span className="font-medium">{lang.nativeName}</span>
                        <span className="text-xs text-gray-500">{lang.name} (AI Powered)</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {onBack && (
              <Button
                size="sm"
                onClick={onBack}
                className="rounded-full px-5 font-semibold bg-[#03302F] hover:bg-[#02595A] text-white"
              >
                Home
              </Button>
            )}

            {/* Emergency SOS button */}
            <Button
              size="sm"
              onClick={isEmergencyMode ? cancelSOS : startSOSCountdown}
              className={`flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-5 font-bold text-white bg-[#FD7963] hover:bg-[#f2644d] ${isEmergencyMode ? "animate-pulse" : ""}`}
            >
              {isEmergencyMode ? (
                <>
                  <Shield className="w-4 h-4" />
                  Cancel SOS ({sosCountdown})
                </>
              ) : (
                <>
                  <Zap className="w-4 h-4" />
                  SOS
                </>
              )}
            </Button>
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 py-6">
        {/* Hero: same voice as the landing page */}
        <section className="mb-8">
          <span
            className={`inline-block rounded-full border px-4 py-1.5 text-xs font-bold ${
              darkMode ? "bg-[#02595A]/40 border-[#0a7a77] text-[#68DEC4]" : "bg-[#DDF5EE] border-[#BFE9DD] text-[#02595A]"
            }`}
          >
            First aid guidance, powered by AI
          </span>
          <h1
            className={`mt-4 text-4xl md:text-6xl font-extrabold leading-[1.05] tracking-tight ${darkMode ? "text-white" : "text-[#02595A]"}`}
          >
            Help for the moment that matters<span className="text-[#FD7963]">.</span>
          </h1>
          <p className={`mt-3 max-w-xl text-base ${mutedText}`}>{t.subtitle}</p>
        </section>

        {/* Emergency disclaimer */}
        <div
          className={`mb-6 flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm ${
            darkMode ? "bg-[#FD7963]/10 border-[#FD7963]/40 text-[#ffb3a5]" : "bg-white border-[#FD7963]/40 text-[#7a2e1f]"
          }`}
        >
          <Phone className="w-4 h-4 mt-0.5 shrink-0 text-[#FD7963]" />
          <p>
            <strong>{t.emergencyDisclaimer}</strong> {t.emergencyText}
          </p>
        </div>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList
            className={`grid w-full grid-cols-6 h-auto rounded-full p-1.5 shadow-sm ${darkMode ? "bg-gray-800" : "bg-white"}`}
          >
            <TabsTrigger value="chat" className={TAB_CLASS}>
              <Bot className="w-4 h-4" />
              <span className="hidden sm:inline">AI Chat</span>
            </TabsTrigger>
            <TabsTrigger value="scan" className={TAB_CLASS}>
              <Eye className="w-4 h-4" />
              <span className="hidden sm:inline">Scan</span>
            </TabsTrigger>
            <TabsTrigger value="clinics" className={TAB_CLASS}>
              <MapPin className="w-4 h-4" />
              <span className="hidden sm:inline">AI Clinics</span>
            </TabsTrigger>
            <TabsTrigger value="achievements" className={TAB_CLASS}>
              <Award className="w-4 h-4" />
              <span className="hidden sm:inline">Achievements</span>
            </TabsTrigger>
            <TabsTrigger value="emergency" className={TAB_CLASS}>
              <Phone className="w-4 h-4" />
              <span className="hidden sm:inline">Emergency</span>
            </TabsTrigger>
            <TabsTrigger value="futuristic" className={TAB_CLASS}>
              <Zap className="w-4 h-4" />
              <span className="hidden sm:inline">AI Tech</span>
            </TabsTrigger>
          </TabsList>

          {/* ---------------- CHAT TAB ---------------- */}
          <TabsContent value="chat" className="space-y-6">
            {/* Quick actions */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Card
                className={`cursor-pointer transition-transform duration-200 hover:-translate-y-1 ${cardCls}`}
                onClick={() => window.open(`tel:${EMERGENCY_NUMBER}`, "_self")}
              >
                <CardContent className="p-4 text-center">
                  <div className="bg-[#FD7963] p-3 rounded-full w-fit mx-auto mb-3">
                    <Phone className="w-6 h-6 text-white" />
                  </div>
                  <h3 className="font-semibold text-sm">{t.emergencyCall}</h3>
                  <p className={`text-xs ${mutedText}`}>{t.emergencyCallDesc}</p>
                </CardContent>
              </Card>

              <Card className={`cursor-pointer transition-transform duration-200 hover:-translate-y-1 ${cardCls}`}>
                <CardContent className="p-4 text-center">
                  <div className="bg-[#02595A] p-3 rounded-full w-fit mx-auto mb-3">
                    <Brain className="w-6 h-6 text-white" />
                  </div>
                  <h3 className="font-semibold text-sm">AI First Aid</h3>
                  <p className={`text-xs ${mutedText}`}>Step-by-step guidance</p>
                </CardContent>
              </Card>

              <Card
                className={`cursor-pointer transition-transform duration-200 hover:-translate-y-1 ${cardCls}`}
                onClick={() => setActiveTab("scan")}
              >
                <CardContent className="p-4 text-center">
                  <div className="bg-[#0a7a77] p-3 rounded-full w-fit mx-auto mb-3">
                    <Eye className="w-6 h-6 text-white" />
                  </div>
                  <h3 className="font-semibold text-sm">Situation Scanner</h3>
                  <p className={`text-xs ${mutedText}`}>Assess a scene from a photo</p>
                </CardContent>
              </Card>

              <Card className={`cursor-pointer transition-transform duration-200 hover:-translate-y-1 ${cardCls}`}>
                <CardContent className="p-4 text-center">
                  <div className="bg-[#03302F] p-3 rounded-full w-fit mx-auto mb-3">
                    <Globe className="w-6 h-6 text-white" />
                  </div>
                  <h3 className="font-semibold text-sm">Translation</h3>
                  <p className={`text-xs ${mutedText}`}>English and Kiswahili</p>
                </CardContent>
              </Card>
            </div>

            {/* Chat */}
            <div className="relative pt-4 pb-3">
              <FloatPill darkMode={darkMode} className="top-0 left-4 text-[#FD7963]">
                999 / 112 SOS
              </FloatPill>
              <FloatPill darkMode={darkMode} className={`-bottom-0 right-6 ${darkMode ? "text-white" : "text-[#02595A]"}`}>
                Voice or text
              </FloatPill>

              <Card className={`h-[560px] flex flex-col ${cardCls}`}>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <img src={logo} alt={translatedTitle} className="h-10 w-10 object-contain" />
                      <div>
                        <CardTitle className="text-base font-bold">AfyaBuddy</CardTitle>
                        <p className="text-xs font-semibold text-[#2BA58A] flex items-center gap-1">
                          {isLoading ? "Thinking..." : isSpeaking ? "Speaking..." : "Online, responds instantly"}
                          {isSpeaking && <Volume2 className="w-3 h-3 animate-pulse" />}
                        </p>
                      </div>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => window.open(`tel:${EMERGENCY_NUMBER}`, "_self")}
                      className="rounded-full bg-[#FD7963] hover:bg-[#f2644d] text-white font-bold px-4"
                    >
                      SOS
                    </Button>
                  </div>
                  <Separator className="mt-3" />
                </CardHeader>

                <CardContent className="flex-1 overflow-y-auto space-y-4 pb-4">
                  {messages.map((message) => (
                    <div
                      key={message.id}
                      className={`flex gap-3 ${message.type === "user" ? "justify-end" : "justify-start"}`}
                    >
                      {message.type === "assistant" && (
                        <Avatar className={`w-8 h-8 ${BRAND_GRADIENT}`}>
                          <AvatarFallback className="text-white text-xs bg-transparent">
                            {message.isAI ? "🤖" : "AI"}
                          </AvatarFallback>
                        </Avatar>
                      )}

                      <div className={`max-w-[80%] ${message.type === "user" ? "order-first" : ""}`}>
                        <div
                          className={`px-4 py-3 text-sm font-medium ${
                            message.type === "user"
                              ? "bg-[#02595A] text-white ml-auto rounded-3xl rounded-br-md"
                              : message.isError
                                ? "bg-[#FFE8E3] text-[#7a2e1f] border border-[#FD7963]/40 rounded-3xl rounded-bl-md"
                                : darkMode
                                  ? "bg-gray-700 text-gray-100 rounded-3xl rounded-bl-md"
                                  : "bg-[#DDF5EE] text-[#17302C] rounded-3xl rounded-bl-md"
                          }`}
                        >
                          {message.image && (
                            <img
                              src={message.image || "/placeholder.svg"}
                              alt="Uploaded"
                              className="max-w-full h-32 object-cover rounded mb-2"
                            />
                          )}
                          {typeof message.content === "object" && message.content.steps ? (
                            <FirstAidInstructions data={message.content} darkMode={darkMode} />
                          ) : (
                            <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                          )}

                          <div className="flex gap-2 mt-2 flex-wrap">
                            {message.isVoice && (
                              <Badge variant="secondary" className="text-xs">
                                <Mic className="w-3 h-3 mr-1" />
                                Voice Message
                              </Badge>
                            )}
                            {message.isAI && (
                              <Badge variant="outline" className="text-xs">
                                <Bot className="w-3 h-3 mr-1" />
                                AI Powered
                              </Badge>
                            )}
                            {message.confidence && (
                              <Badge variant="secondary" className="text-xs">
                                {Math.round(message.confidence * 100)}% Confidence
                              </Badge>
                            )}
                            {message.urgencyLevel === "high" && (
                              <Badge variant="destructive" className="text-xs">
                                <AlertTriangle className="w-3 h-3 mr-1" />
                                High Urgency
                              </Badge>
                            )}
                          </div>

                          {message.urgencyLevel === "high" && (
                            <Button
                              size="sm"
                              onClick={() => window.open(`tel:${EMERGENCY_NUMBER}`, "_self")}
                              className="mt-3 w-full rounded-full bg-[#FD7963] hover:bg-[#f2644d] text-white font-bold"
                            >
                              <Phone className="w-4 h-4 mr-2" />
                              Call {EMERGENCY_NUMBER} now
                            </Button>
                          )}
                        </div>
                        <p className={`text-xs mt-1 px-1 ${darkMode ? "text-gray-400" : "text-gray-500"}`}>
                          {message.timestamp.toLocaleTimeString()}
                        </p>
                      </div>

                      {message.type === "user" && (
                        <Avatar className="w-8 h-8 bg-[#FD7963]">
                          <AvatarFallback className="text-white text-xs bg-transparent">You</AvatarFallback>
                        </Avatar>
                      )}
                    </div>
                  ))}

                  {isLoading && (
                    <div className="flex gap-3 justify-start">
                      <Avatar className={`w-8 h-8 ${BRAND_GRADIENT}`}>
                        <AvatarFallback className="text-white text-xs bg-transparent">🤖</AvatarFallback>
                      </Avatar>
                      <div className={`rounded-3xl rounded-bl-md px-4 py-3 ${darkMode ? "bg-gray-700" : "bg-[#DDF5EE]"}`}>
                        <div className="flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span className="text-sm">{t.analyzing}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </CardContent>

                <Separator />

                {/* Input area */}
                <div className="p-4">
                  {uploadedImage && (
                    <div className="mb-3 relative inline-block">
                      <img
                        src={uploadedImage || "/placeholder.svg"}
                        alt="Preview"
                        className="h-20 w-20 object-cover rounded-2xl border"
                      />
                      <Button
                        size="sm"
                        variant="destructive"
                        className="absolute -top-2 -right-2 h-6 w-6 rounded-full p-0"
                        onClick={() => setUploadedImage(null)}
                      >
                        ×
                      </Button>
                      <Badge className="absolute bottom-0 left-0 text-xs">
                        <Eye className="w-3 h-3 mr-1" />
                        AI Ready
                      </Badge>
                    </div>
                  )}

                  <form onSubmit={handleSubmit} className="flex gap-2">
                    <Input
                      value={input}
                      onChange={(e) => setInput(e.target.value)}
                      placeholder={t.placeholder}
                      className={`flex-1 rounded-full px-5 ${darkMode ? "" : "bg-[#F1FAF7] border-[#DDF5EE]"}`}
                      disabled={isLoading}
                    />

                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleImageUpload}
                      accept="image/*"
                      className="hidden"
                    />

                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={isLoading}
                      title="AI Image Analysis"
                      className="rounded-full"
                    >
                      <Upload className="w-4 h-4" />
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={startVoiceRecognition}
                      disabled={isLoading || isListening}
                      className={`rounded-full ${isListening ? "animate-pulse bg-[#FD7963] text-white" : ""}`}
                      title="AI Voice Recognition"
                    >
                      {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    </Button>

                    <Button
                      type="submit"
                      disabled={isLoading || (!input.trim() && !uploadedImage)}
                      className="rounded-full bg-[#03302F] hover:bg-[#02595A] text-white"
                      title="Send to AI"
                    >
                      {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                    </Button>
                  </form>
                </div>
              </Card>
            </div>
          </TabsContent>

          {/* ---------------- SCAN TAB ---------------- */}
          <TabsContent value="scan" className="space-y-6">
            <Card className={cardCls}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-xl font-extrabold">
                  <Mic className="w-5 h-5 text-[#02595A]" />
                  Talk to Zuri
                </CardTitle>
                <p className={`text-sm ${mutedText}`}>
                  Speak, point your camera, and Zuri talks you through it step by step.
                </p>
              </CardHeader>
              <CardContent>
                <ZuriLive language={selectedLanguage} darkMode={darkMode} mutedText={mutedText} />
              </CardContent>
            </Card>

            <Card className={cardCls}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-xl font-extrabold">
                  <Eye className="w-5 h-5 text-[#02595A]" />
                  Photo check
                </CardTitle>
                <p className={`text-sm ${mutedText}`}>
                  Point the camera at the scene or upload a photo. Zuri checks the situation and tells you what to do next.
                </p>
              </CardHeader>
              <CardContent>
                <SituationScanner
                  language={selectedLanguage}
                  darkMode={darkMode}
                  mutedText={mutedText}
                  onAssessed={handleScanCompleted}
                />
              </CardContent>
            </Card>
          </TabsContent>

          {/* ---------------- CLINICS TAB ---------------- */}
          <TabsContent value="clinics" className="space-y-6">
            {showClinics && nearbyClinics.length > 0 ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2 mb-4">
                  <Bot className="w-5 h-5 text-[#02595A]" />
                  <h3 className="text-xl font-extrabold">AI-Recommended Healthcare Facilities</h3>
                  <Badge variant="outline" className="text-xs">
                    Powered by Google Maps
                  </Badge>
                </div>

                {nearbyClinics.map((clinic) => (
                  <Card key={clinic.id} className={`transition-transform duration-200 hover:-translate-y-0.5 ${cardCls}`}>
                    <CardContent className="p-6">
                      <div className="flex justify-between items-start mb-4">
                        <div className="flex-1">
                          <h3 className="font-semibold text-lg flex flex-wrap items-center gap-2">
                            {clinic.name}
                            <div className="flex items-center">
                              {[...Array(5)].map((_, i) => (
                                <Star
                                  key={i}
                                  className={`w-4 h-4 ${i < Math.floor(clinic.rating) ? "text-yellow-400 fill-current" : "text-gray-300"}`}
                                />
                              ))}
                              <span className="ml-1 text-sm text-gray-500">({clinic.rating})</span>
                            </div>
                          </h3>
                          <p className={`${mutedText} text-sm`}>{clinic.address}</p>
                          <div className="flex flex-wrap items-center gap-4 mt-2">
                            <Badge variant={clinic.isOpen ? "default" : "secondary"} className="text-xs">
                              <Clock className="w-3 h-3 mr-1" />
                              {clinic.isOpen ? "Open" : "Closed"}
                            </Badge>
                            <span className="text-sm text-gray-500">{clinic.type}</span>
                            {clinic.specializations?.length > 0 && (
                              <Badge variant="outline" className="text-xs">
                                <Stethoscope className="w-3 h-3 mr-1" />
                                {clinic.specializations[0]}
                              </Badge>
                            )}
                          </div>

                          {clinic.aiRecommendation && (
                            <Alert
                              className={`mt-3 rounded-2xl ${darkMode ? "bg-[#02595A]/20 border-[#0a7a77]" : "bg-[#DDF5EE] border-[#BFE9DD]"}`}
                            >
                              <Bot className="h-4 w-4 text-[#02595A]" />
                              <AlertDescription className={`text-sm ${darkMode ? "text-[#68DEC4]" : "text-[#02595A]"}`}>
                                <strong>AI Recommendation:</strong> {clinic.aiRecommendation}
                              </AlertDescription>
                            </Alert>
                          )}
                        </div>
                        <div className="text-right">
                          <div className={`text-lg font-semibold ${darkMode ? "text-[#68DEC4]" : "text-[#02595A]"}`}>
                            {clinic.distance.toFixed(1)} km
                          </div>
                          <div className="text-xs text-gray-500">away</div>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => window.open(`tel:${clinic.phone}`, "_self")}
                          className="flex items-center gap-1 rounded-full"
                        >
                          <Phone className="w-3 h-3" />
                          Call
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const destination = clinic.coordinates
                              ? `${clinic.coordinates.lat},${clinic.coordinates.lng}`
                              : encodeURIComponent(clinic.address)
                            window.open(`https://www.google.com/maps/dir/?api=1&destination=${destination}`, "_blank")
                          }}
                          className="flex items-center gap-1 rounded-full"
                        >
                          <Navigation className="w-3 h-3" />
                          Directions
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex items-center gap-1 rounded-full"
                          onClick={() => {
                            const shareData = {
                              title: clinic.name,
                              text: `Check out this clinic: ${clinic.name}\nAddress: ${clinic.address}\nRating: ${clinic.rating}\nType: ${clinic.type}`,
                              url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(clinic.address)}`,
                            }
                            if (navigator.share) {
                              navigator.share(shareData).catch(() => {})
                            } else {
                              const textToCopy = `${shareData.text}\n${shareData.url}`
                              navigator.clipboard.writeText(textToCopy)
                              alert("Clinic info copied to clipboard!")
                            }
                          }}
                        >
                          <Share2 className="w-3 h-3" />
                          Share
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <Card className={cardCls}>
                <CardContent className="p-8 text-center">
                  <Bot className="w-16 h-16 mx-auto mb-4 text-[#02595A]" />
                  <h3 className="text-xl font-extrabold mb-2">AI-Powered Clinic Finder</h3>
                  <p className={`${mutedText} mb-4`}>
                    Allow location access to let our AI discover and recommend the best medical facilities near you
                  </p>
                  {location.error && <p className="text-sm text-[#E0543D] mb-4">{location.error}</p>}
                  <Button
                    onClick={getCurrentLocation}
                    disabled={location.loading}
                    className={`mx-auto flex items-center justify-center gap-2 px-6 py-3 rounded-full font-semibold transition-all duration-200 ${
                      location.loading
                        ? "bg-gradient-to-r from-[#02595A]/50 to-[#68DEC4]/50 text-gray-100 cursor-not-allowed"
                        : "bg-[#03302F] hover:bg-[#02595A] text-white"
                    }`}
                  >
                    {location.loading ? (
                      <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    ) : (
                      <MapPin className="w-4 h-4 mr-2" />
                    )}
                    {location.loading ? "AI Analyzing Location..." : "Find Clinics with AI"}
                  </Button>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* ---------------- ACHIEVEMENTS TAB ---------------- */}
          <TabsContent value="achievements" className="space-y-6">
            <div className="flex items-center gap-2 mb-4">
              <Bot className="w-5 h-5 text-[#02595A]" />
              <h3 className="text-xl font-extrabold">{t.achievements}</h3>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {achievements.map((achievement) => (
                <Card key={achievement.id} className={`${cardCls} ${achievement.unlocked ? "ring-2 ring-[#68DEC4]" : ""}`}>
                  <CardContent className="p-6">
                    <div className="flex items-center gap-4">
                      <div className={`text-4xl ${achievement.unlocked ? "grayscale-0" : "grayscale"}`}>
                        {achievement.icon}
                      </div>
                      <div className="flex-1">
                        <h3 className="font-semibold">{achievement.title}</h3>
                        <p className={`text-sm ${mutedText}`}>{achievement.description}</p>
                        <div className="mt-2">
                          <Progress value={achievement.progress} className="h-2" />
                          <p className="text-xs text-gray-500 mt-1">{achievement.progress}% Complete</p>
                        </div>
                      </div>
                      {achievement.unlocked && (
                        <Badge className="bg-[#68DEC4] text-[#02595A]">
                          <Award className="w-3 h-3 mr-1" />
                          Unlocked
                        </Badge>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* ---------------- EMERGENCY TAB ---------------- */}
          <TabsContent value="emergency" className="space-y-6">
            <Card className={cardCls}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-xl font-extrabold">
                  <Users className="w-5 h-5" />
                  {t.emergencyContacts}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {emergencyContacts.length === 0 ? (
                  <p className={`text-sm ${mutedText}`}>
                    No contacts yet. Add a family member or friend below to call them in one tap.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {emergencyContacts.map((contact) => (
                      <div
                        key={contact.id}
                        className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-[#FD7963]/10"
                      >
                        <div className="min-w-0">
                          <h3 className="font-semibold truncate">{contact.name}</h3>
                          <p className={`text-sm ${mutedText}`}>{contact.relation}</p>
                          <p className={`text-sm ${mutedText}`}>{contact.phone}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            size="sm"
                            onClick={() => window.open(`tel:${contact.phone.replace(/[^\d+]/g, "")}`, "_self")}
                            className="flex items-center gap-1 rounded-full font-semibold bg-[#FD7963] hover:bg-[#f2644d] text-white"
                          >
                            <Phone className="w-4 h-4" />
                            Call
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="rounded-full"
                            onClick={() => removeContact(contact.id)}
                            aria-label={`Remove ${contact.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <Separator />

                <form onSubmit={addContact} className="space-y-3">
                  <h4 className="font-semibold flex items-center gap-2">
                    <UserPlus className="w-4 h-4" />
                    Add a contact
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <Input
                      className="rounded-full px-5"
                      placeholder="Full name"
                      value={newContact.name}
                      onChange={(e) => setNewContact((p) => ({ ...p, name: e.target.value }))}
                    />
                    <Input
                      className="rounded-full px-5"
                      type="tel"
                      placeholder="Phone, e.g. +254 712 345678"
                      value={newContact.phone}
                      onChange={(e) => setNewContact((p) => ({ ...p, phone: e.target.value }))}
                    />
                    <Input
                      className="rounded-full px-5"
                      placeholder="Relationship, e.g. Mother"
                      value={newContact.relation}
                      onChange={(e) => setNewContact((p) => ({ ...p, relation: e.target.value }))}
                    />
                  </div>
                  {contactError && <p className="text-sm text-[#E0543D]">{contactError}</p>}
                  <Button
                    type="submit"
                    className="flex items-center gap-2 rounded-full bg-[#03302F] hover:bg-[#02595A] text-white"
                  >
                    <UserPlus className="w-4 h-4" />
                    Save contact
                  </Button>
                  <p className={`text-xs ${mutedText}`}>Contacts are saved on this device only.</p>
                </form>
              </CardContent>
            </Card>

            <Card className={cardCls}>
              <CardHeader>
                <CardTitle className="text-xl font-extrabold">Quick Emergency Actions</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Button
                    size="lg"
                    className="flex items-center justify-center gap-3 h-20 px-8 py-6 rounded-full font-bold text-lg bg-[#FD7963] hover:bg-[#f2644d] text-white shadow-lg focus:outline-none focus:ring-2 focus:ring-[#FD7963]/50 transition-all duration-200"
                    onClick={() => window.open(`tel:${EMERGENCY_NUMBER}`, "_self")}
                  >
                    <Phone className="w-6 h-6 mr-2" />
                    Call {EMERGENCY_NUMBER}
                  </Button>
                  <Button
                    size="lg"
                    variant="outline"
                    className="flex items-center justify-center gap-3 h-20 px-8 py-6 rounded-full font-bold text-lg border-2 border-[#02595A] text-[#02595A] bg-gradient-to-r from-[#effaf7] to-white hover:from-[#68DEC4]/30 hover:to-[#effaf7] focus:outline-none focus:ring-2 focus:ring-[#68DEC4] transition-all duration-200"
                    onClick={shareLiveLocation}
                  >
                    <Share2 className="w-6 h-6 mr-2" />
                    Share Live Location
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ---------------- AI TECH TAB ---------------- */}
          <TabsContent value="futuristic" className="space-y-6">
            <DemoNotice darkMode={darkMode}>
              <strong>Experimental / demo features:</strong> the predictions and wellness coach on this tab are samples.
              They are not connected to real services yet.
            </DemoNotice>

            {/* Health predictions */}
            <Card className={cardCls}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-xl font-extrabold">
                  <Snowflake className="w-5 h-5 text-[#02595A]" />
                  Health Predictions (demo)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {healthPredictions.map((prediction, index) => (
                    <div key={index} className="p-4 rounded-2xl border border-[#E4F1EC] dark:border-gray-700">
                      <div className="flex justify-between items-start mb-2">
                        <h4 className="font-semibold flex items-center gap-2">
                          <Bot className="w-4 h-4" />
                          {prediction.condition}
                        </h4>
                        <Badge
                          variant={
                            prediction.probability > 50
                              ? "destructive"
                              : prediction.probability > 25
                                ? "default"
                                : "secondary"
                          }
                        >
                          {prediction.probability}% Risk
                        </Badge>
                      </div>
                      <p className={`text-sm mb-2 ${mutedText}`}>{prediction.timeframe}</p>
                      <p className={`text-sm font-medium ${darkMode ? "text-[#68DEC4]" : "text-[#02595A]"}`}>
                        🤖 Suggestion: {prediction.prevention}
                      </p>
                    </div>
                  ))}
                </div>
                <Button
                  onClick={startAIHealthCoach}
                  className="w-full mt-6 flex items-center justify-center gap-2 px-8 py-6 text-base font-semibold rounded-full bg-[#03302F] hover:bg-[#02595A] text-white"
                >
                  <Brain className="w-5 h-5" />
                  Activate AI Health Coach
                </Button>
              </CardContent>
            </Card>

            {aiCoachMessages.length > 0 && (
              <Card className={cardCls}>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-xl font-extrabold">
                    <Bell className="w-5 h-5 text-[#FD7963]" />
                    AI Coach Messages
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {aiCoachMessages.map((message, index) => (
                      <Alert
                        key={index}
                        className={`rounded-2xl ${darkMode ? "bg-yellow-900/20 border-yellow-700" : "bg-yellow-50 border-yellow-200"}`}
                      >
                        <Bot className="h-4 w-4 text-yellow-600" />
                        <AlertDescription className={darkMode ? "text-yellow-300" : "text-yellow-800"}>
                          {message}
                        </AlertDescription>
                      </Alert>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

export default App