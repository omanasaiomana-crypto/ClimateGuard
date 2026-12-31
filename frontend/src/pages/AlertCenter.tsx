import React, { useState, useRef, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { FileCode, Languages, Volume2, Sparkles } from 'lucide-react'
import clsx from 'clsx'
import { MicroLabel } from '@/components/cc/MicroLabel'
import { TagChip } from '@/components/cc/TagChip'
import { Button } from '@/components/cc/Button'
import { HatchBadge } from '@/components/cc/HatchBadge'
import type { RiskLevel, ScheduledLanguage, AlertStatus } from '@/lib/types'
import { OFFICIAL_INDIAN_LANGUAGES, getAlertMessage } from '@/lib/languages'
import { apiPost } from '@/lib/api'
import { useAlerts } from '@/hooks'
import { formatDate } from '@/lib/format'
import { speakOfflineBrowser } from '@/lib/sirenAudio'

interface LocalAlertCardData {
  id: number
  planId: number
  planVersion: number
  incidentId: string
  locationName: string
  level: RiskLevel
  status: AlertStatus
  timestamp: string
  baseText?: string
  defaultLang?: ScheduledLanguage
}

const SAMPLE_ALERTS: LocalAlertCardData[] = [
  {
    id: 101,
    planId: 1,
    planVersion: 1,
    incidentId: 'INC-42785c9eff96',
    locationName: 'Sakleshpur, Shiradi Ghat (NH-75)',
    level: 'Red',
    status: 'Drafted',
    timestamp: '10:14:02 IST',
  },
  {
    id: 102,
    planId: 1,
    planVersion: 1,
    incidentId: 'INC-f888eaf9eb14',
    locationName: 'Charmadi Ghat (NH-73), Mudigere',
    level: 'Orange',
    status: 'Drafted',
    timestamp: '10:12:30 IST',
  },
  {
    id: 103,
    planId: 1,
    planVersion: 1,
    incidentId: 'INC-89e0fb592b05',
    locationName: 'Agumbe Ghat (SH-37), Thirthahalli',
    level: 'Yellow',
    status: 'Approved',
    timestamp: '09:45:18 IST',
  },
]

export const AlertCenter: React.FC = () => {
  const [searchParams] = useSearchParams()
  const planIdParam = useMemo(() => {
    const raw = searchParams.get('plan')
    if (!raw) return undefined
    const parsed = parseInt(raw, 10)
    return Number.isNaN(parsed) ? undefined : parsed
  }, [searchParams])

  const { data: liveAlerts } = useAlerts(undefined, planIdParam)

  const alertsToRender: LocalAlertCardData[] = useMemo(() => {
    if (liveAlerts && liveAlerts.length > 0) {
      return liveAlerts.slice(0, 12).map((a) => ({
        id: a.id,
        planId: a.plan_id,
        planVersion: a.plan_version,
        incidentId: `PLAN-${a.plan_id}`,
        locationName: a.location_name,
        level: a.level,
        status: a.status,
        timestamp: formatDate(a.created_at),
        baseText: a.text,
        defaultLang: a.language as ScheduledLanguage,
      }))
    }
    return SAMPLE_ALERTS
  }, [liveAlerts])

  const [selectedLanguages, setSelectedLanguages] = useState<Record<number, ScheduledLanguage>>({
    101: 'kn',
    102: 'kn',
    103: 'en',
  })
  const [capXmlModalAlert, setCapXmlModalAlert] = useState<LocalAlertCardData | null>(null)
  const [sarvamTranslations, setSarvamTranslations] = useState<Record<string, string>>({})
  const [translatingKey, setTranslatingKey] = useState<string | null>(null)
  const [speakingAlertId, setSpeakingAlertId] = useState<number | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  const getBaseMessage = (alert: LocalAlertCardData, lang: ScheduledLanguage) => {
    if (alert.baseText && (lang === (alert.defaultLang || 'en') || lang === 'en')) {
      return alert.baseText
    }
    return getAlertMessage(alert.id, lang)
  }

  const handleLangChange = async (alert: LocalAlertCardData, lang: ScheduledLanguage) => {
    setSelectedLanguages((prev) => ({ ...prev, [alert.id]: lang }))
    const key = `${alert.id}:${lang}`
    if (lang === 'en' || sarvamTranslations[key]) return

    setTranslatingKey(key)
    try {
      const enText = alert.baseText || getAlertMessage(alert.id, 'en')
      const res = await apiPost<{ translated_text: string; provider: string }>(
        '/api/alerts/translate',
        { text: enText, target_lang: lang, source_lang: 'en' }
      )
      if (res.provider !== 'fallback' && res.translated_text) {
        setSarvamTranslations((prev) => ({ ...prev, [key]: res.translated_text }))
      }
    } catch {
      // keep local template text smoothly offline
    } finally {
      setTranslatingKey(null)
    }
  }

  const handleSpeakAlert = async (alert: LocalAlertCardData, lang: ScheduledLanguage) => {
    const key = `${alert.id}:${lang}`
    const text = sarvamTranslations[key] || getBaseMessage(alert, lang)
    setSpeakingAlertId(alert.id)
    try {
      if (audioRef.current) {
        audioRef.current.pause()
      }
      const res = await apiPost<{ audio_base64: string; mime: string }>('/api/alerts/speak', {
        text,
        lang,
      })
      const audio = new Audio(`data:${res.mime};base64,${res.audio_base64}`)
      audioRef.current = audio
      audio.onended = () => setSpeakingAlertId(null)
      audio.onerror = async () => {
        await speakOfflineBrowser(text, lang)
        setSpeakingAlertId(null)
      }
      await audio.play()
    } catch {
      // Offline / mobile data off fallback: speak via local browser TTS or Web Audio buzzer
      await speakOfflineBrowser(text, lang)
      setSpeakingAlertId(null)
    }
  }

  // Pipeline Stepper Progress
  const pipelineSteps = [
    { key: 'Draft', label: 'DRAFT' },
    { key: 'PendingApproval', label: 'PENDING APPROVAL' },
    { key: 'Approved', label: 'APPROVED' },
    { key: 'Dispatched', label: 'DISPATCHED' },
    { key: 'Acknowledged', label: 'ACKNOWLEDGED' },
  ]

  const getStepIndex = (status: string) => {
    switch (status) {
      case 'Drafted':
      case 'Draft':
        return 0
      case 'PendingApproval':
        return 1
      case 'Approved':
        return 2
      case 'Dispatched':
        return 3
      case 'Acknowledged':
        return 4
      default:
        return 1
    }
  }

  return (
    <div className="flex-1 flex flex-col bg-bg-0 text-ink min-h-screen">
      {/* 40px Header */}
      <div className="h-[44px] px-3 bg-bg-1 border-b border-line flex items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2">
          <span className="font-display text-[17px] font-bold tracking-wider uppercase text-ink">
            ALERT CENTER
          </span>
          <span className="text-line-strong">|</span>
          <MicroLabel variant="accent">DISPATCHER MULTILINGUAL REPOSITORY</MicroLabel>
        </div>

        <div className="flex items-center gap-2">
          <TagChip variant="amber" size="xs">
            SMS / IVR / WHATSAPP GATEWAYS SIMULATED
          </TagChip>
        </div>
      </div>

      {/* Subheader Banner */}
      <div className="py-2.5 px-4 lg:px-6 bg-bg-1/60 border-b border-line font-mono text-[11px] text-ink-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-lime font-bold">22 OFFICIAL LANGUAGES (8TH SCHEDULE) SUPPORTED:</span> Automated synthesis by Dispatcher Agent in English, Kannada, Konkani, Malayalam, Tamil, Telugu, Marathi, Hindi, and all 22 official scheduled languages.
        </div>
        <TagChip variant="lime" size="xs">
          22 LANGUAGES OPERATIONAL
        </TagChip>
      </div>

      {/* Main Alert Cards Stack Container */}
      <div className="flex-1 p-4 lg:p-6 max-w-5xl mx-auto w-full space-y-5">
        {alertsToRender.map((alert) => {
          const currentLang = selectedLanguages[alert.id] || alert.defaultLang || 'en'
          const stepIdx = getStepIndex(alert.status)
          const activeMeta = OFFICIAL_INDIAN_LANGUAGES.find((l) => l.code === currentLang)

          return (
            <div
              key={alert.id}
              className="bg-bg-1 border border-line rounded-[3px] p-4 lg:p-5 space-y-4 relative hover:border-line-strong transition-all shadow-md"
            >
              {/* Card Top Line */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 pb-3 font-mono text-[11px]">
                <div className="flex flex-wrap items-center gap-2">
                  <HatchBadge level={alert.level} size="sm" />
                  <span className="text-lime font-bold">plan V{alert.planVersion}</span>
                  <span className="text-ink-3">·</span>
                  <span className="text-ink-3">{alert.incidentId}</span>
                  <span className="text-ink-3">·</span>
                  <span className="text-ink font-semibold">{alert.locationName}</span>
                  <TagChip variant="amber" size="xs">
                    SIMULATED DELIVERY
                  </TagChip>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={`font-semibold uppercase tracking-wider text-[10.5px] ${
                      alert.status === 'Approved' ? 'text-lime' : 'text-amber'
                    }`}
                  >
                    {alert.status.toUpperCase()}
                  </span>
                </div>
              </div>

              {/* Status Pipeline Horizontal Stepper */}
              <div className="space-y-1.5">
                <div className="grid grid-cols-5 gap-1 text-[9.5px] font-mono uppercase tracking-wider text-ink-3">
                  {pipelineSteps.map((s, idx) => (
                    <div
                      key={s.key}
                      className={`truncate ${idx <= stepIdx ? 'text-lime font-semibold' : ''}`}
                    >
                      {s.label}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-5 gap-1 h-[4px]">
                  {pipelineSteps.map((s, idx) => (
                    <div
                      key={s.key}
                      className={`h-full rounded-[1px] transition-all ${
                        idx <= stepIdx ? 'bg-lime' : 'bg-bg-3'
                      }`}
                    />
                  ))}
                </div>
                <div className="flex justify-between text-[10px] font-mono text-ink-3 pt-0.5">
                  <span>{alert.timestamp}</span>
                  <span>ESCALATION WINDOW 60 MIN</span>
                </div>
              </div>

              {/* Multilingual 22-Language Selector Strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 pt-1 pb-2.5">
                <div className="flex flex-wrap items-center gap-1 font-mono text-[11px]">
                  <span className="text-ink-3 text-[10px] mr-1 flex items-center gap-1">
                    <Languages className="w-3.5 h-3.5 text-lime" />
                    <span>LANGUAGE:</span>
                  </span>

                  {/* Primary Regional Quick Buttons */}
                  {[
                    { code: 'kn', label: 'ಕನ್ನಡ (kn)' },
                    { code: 'en', label: 'English' },
                    { code: 'hi', label: 'हिन्दी (hi)' },
                    { code: 'kok', label: 'कोंकणी (kok)' },
                    { code: 'ml', label: 'മലയാളം (ml)' },
                    { code: 'ta', label: 'தமிழ் (ta)' },
                    { code: 'te', label: 'తెలుగు (te)' },
                    { code: 'mr', label: 'मराठी (mr)' },
                  ].map((l) => (
                    <button
                      key={l.code}
                      type="button"
                      onClick={() => handleLangChange(alert, l.code as ScheduledLanguage)}
                      className={clsx(
                        'px-2 py-0.5 rounded-[2px] transition-colors',
                        currentLang === l.code
                          ? 'bg-lime text-lime-ink font-semibold'
                          : 'text-ink-3 hover:text-ink hover:bg-bg-2'
                      )}
                    >
                      {l.label}
                    </button>
                  ))}

                  {/* All 22 Scheduled Indian Languages Dropdown */}
                  <div className="relative inline-block ml-1">
                    <select
                      value={currentLang}
                      onChange={(e) => handleLangChange(alert, e.target.value as ScheduledLanguage)}
                      className="bg-bg-2 border border-line rounded-[2px] px-2 py-0.5 text-[11px] font-mono text-lime focus:outline-none"
                    >
                      <optgroup label="22 Official Languages (8th Schedule of India)">
                        {OFFICIAL_INDIAN_LANGUAGES.map((lang) => (
                          <option key={lang.code} value={lang.code}>
                            {lang.nativeName} ({lang.name}) — {lang.code.toUpperCase()}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="gate"
                    size="sm"
                    loading={speakingAlertId === alert.id}
                    icon={<Volume2 className="w-3 h-3" />}
                    onClick={() => handleSpeakAlert(alert, currentLang)}
                  >
                    {speakingAlertId === alert.id ? 'Broadcasting...' : 'Speak / Broadcast'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<FileCode className="w-3 h-3 text-lime" />}
                    onClick={() => setCapXmlModalAlert(alert)}
                  >
                    CAP 1.2 XML
                  </Button>
                </div>
              </div>

              {/* Message Content Box with Native Script & Region Provenance */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[10.5px] font-mono text-ink-3">
                  <span className="text-lime font-semibold">
                    {activeMeta?.name.toUpperCase()} ({activeMeta?.nativeName}) · SCRIPT: {activeMeta?.script}
                  </span>
                  <span className="flex items-center gap-2">
                    {sarvamTranslations[`${alert.id}:${currentLang}`] && (
                      <span className="text-cyan-300 flex items-center gap-1">
                        <Sparkles className="w-3 h-3" /> SARVAM AI LIVE
                      </span>
                    )}
                    {translatingKey === `${alert.id}:${currentLang}` && (
                      <span className="text-amber">TRANSLATING...</span>
                    )}
                    <span>{activeMeta?.region}</span>
                  </span>
                </div>
                <div className="p-3.5 bg-bg-2/80 border border-line rounded-[2px] font-sans text-[13.5px] leading-relaxed text-ink select-text">
                  {sarvamTranslations[`${alert.id}:${currentLang}`] || getBaseMessage(alert, currentLang)}
                </div>
              </div>

              {/* Card Footer Info & Consequential Action State */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 font-mono text-[10.5px] text-ink-3">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-lime" />
                  <span>Sarvam AI active (sarvam-105b · mayura:v1 · bulbul:v3 TTS)</span>
                  <span>· channels: Voice, SMS, IVR, WhatsApp</span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-amber">Approved only via plan human gate</span>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* CAP 1.2 XML Modal */}
      {capXmlModalAlert && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-bg-1 border border-line rounded-[3px] max-w-2xl w-full p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between border-b border-line pb-2">
              <div className="flex items-center gap-2 font-mono text-[12px] text-lime font-bold">
                <FileCode className="w-4 h-4" />
                <span>CAP 1.2 XML EXERCISE FEED · ALERT #{capXmlModalAlert.id}</span>
              </div>
              <button
                type="button"
                onClick={() => setCapXmlModalAlert(null)}
                className="text-ink-3 hover:text-ink font-mono text-[12px]"
              >
                [CLOSE]
              </button>
            </div>

            <pre className="bg-bg-0 border border-line p-3 rounded-[2px] font-mono text-[10.5px] text-lime overflow-x-auto max-h-[340px] select-all leading-normal">
{`<?xml version="1.0" encoding="UTF-8"?>
<alert xmlns="urn:oasis:names:tc:emergency:cap:1.2">
  <identifier>CG-ALERT-${capXmlModalAlert.id}</identifier>
  <sender>resq-orchestrator@climateguard.gov.in</sender>
  <sent>${new Date().toISOString()}</sent>
  <status>Exercise</status>
  <msgType>Alert</msgType>
  <scope>Public</scope>
  <info>
    <category>Geo</category>
    <event>Landslide Hazard Warning</event>
    <urgency>Immediate</urgency>
    <severity>${capXmlModalAlert.level === 'Red' ? 'Extreme' : 'Severe'}</severity>
    <certainty>Observed</certainty>
    <headline>${getAlertMessage(capXmlModalAlert.id, 'en').slice(0, 70)}...</headline>
    <description>${getAlertMessage(capXmlModalAlert.id, 'en')}</description>
    <area>
      <areaDesc>${capXmlModalAlert.locationName}</areaDesc>
    </area>
  </info>
</alert>`}
            </pre>

            <div className="flex justify-between items-center pt-2 font-mono text-[10.5px] text-ink-3">
              <span>MIME TYPE: application/xml · STATUS: Exercise</span>
              <Button variant="ghost" size="sm" onClick={() => setCapXmlModalAlert(null)}>
                Dismiss
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default AlertCenter
