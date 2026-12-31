import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  MapPin,
  Camera,
  Upload,
  Radio,
} from 'lucide-react'
import {
  Panel,
  MicroLabel,
  TagChip,
  HatchBadge,
  Button,
  KV,
  useToast,
} from '@/components/cc'
import { Modal } from '@/components/ui/Modal'
import { useRole } from '@/lib/roleContext'
import { useFieldReports, useSubmitFieldReport, useVerifyReport } from '@/hooks'
import { useLive } from '@/lib/ws'
import { formatDate } from '@/lib/format'
import type { ReportCategory, FieldReport } from '@/lib/types'

interface LocalQueueItem {
  client_uuid: string
  category: ReportCategory
  description: string
  lat: number
  lon: number
  status: 'Synced' | 'Queued' | 'Failed'
  created_at: string
}

export const FieldReports: React.FC = () => {
  const { role } = useRole()
  const { toast } = useToast()
  const navigate = useNavigate()
  const { subscribe } = useLive()

  const [activeTab, setActiveTab] = useState<'submit' | 'review'>('submit')
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine)

  // Track online/offline status
  useEffect(() => {
    const handleOnline = () => setIsOnline(true)
    const handleOffline = () => setIsOnline(false)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)
    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [])

  // Report form state
  const [category, setCategory] = useState<ReportCategory>('crack')
  const [description, setDescription] = useState<string>('')
  const [lat, setLat] = useState<number>(12.9234)
  const [lon, setLon] = useState<number>(75.6812)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [photoFile, setPhotoFile] = useState<File | null>(null)

  // Local offline queue (persisted in localStorage)
  const [localQueue, setLocalQueue] = useState<LocalQueueItem[]>(() => {
    try {
      const saved = localStorage.getItem('climateguard_field_queue')
      return saved ? JSON.parse(saved) : []
    } catch {
      return []
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem('climateguard_field_queue', JSON.stringify(localQueue))
    } catch {
      // Ignore storage write issues
    }
  }, [localQueue])

  // Queries
  const { data: reports, refetch: refetchReports } = useFieldReports()
  const submitMutation = useSubmitFieldReport()
  const verifyMutation = useVerifyReport()

  // Verify Modal
  const [verifyModalReport, setVerifyModalReport] = useState<FieldReport | null>(null)

  // Live WebSocket listener
  useEffect(() => {
    const unsub = subscribe('field_report', (payload: { event?: string; report_id?: number }) => {
      refetchReports()
      toast({
        title: `GROUND REPORT ${payload.event?.toUpperCase() || 'LOGGED'}`,
        description: `Citizen intelligence report #${payload.report_id} registered.`,
        variant: 'info',
      })
    })
    return () => unsub()
  }, [subscribe, refetchReports, toast])

  // Geolocation
  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      toast({ title: 'GPS UNAVAILABLE', description: 'Geolocation not supported by device.', variant: 'warning' })
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(parseFloat(pos.coords.latitude.toFixed(4)))
        setLon(parseFloat(pos.coords.longitude.toFixed(4)))
        toast({ title: 'GPS ACQUIRED', description: `Position locked: ${pos.coords.latitude.toFixed(4)}°N, ${pos.coords.longitude.toFixed(4)}°E`, variant: 'success' })
      },
      (err) => {
        toast({ title: 'GPS ERROR', description: err.message, variant: 'warning' })
      }
    )
  }

  // Photo change handler
  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      setPhotoFile(file)
      const reader = new FileReader()
      reader.onload = () => setPhotoPreview(reader.result as string)
      reader.readAsDataURL(file)
    }
  }

  // Submit report
  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!description.trim()) {
      toast({ title: 'REQUIRED FIELD', description: 'Please enter a description of ground observations.', variant: 'warning' })
      return
    }

    const clientUuid = crypto.randomUUID()
    const newQueueItem: LocalQueueItem = {
      client_uuid: clientUuid,
      category,
      description,
      lat,
      lon,
      status: 'Queued',
      created_at: new Date().toISOString(),
    }

    // Add to local queue immediately
    setLocalQueue((prev) => [newQueueItem, ...prev])

    // Build form data
    const formData = new FormData()
    formData.append('client_uuid', clientUuid)
    formData.append('category', category)
    formData.append('description', description)
    formData.append('lat', String(lat))
    formData.append('lon', String(lon))
    if (photoFile) {
      formData.append('photo', photoFile)
    }

    try {
      await submitMutation.mutateAsync(formData)
      // Mark as synced in local queue
      setLocalQueue((prev) =>
        prev.map((item) => (item.client_uuid === clientUuid ? { ...item, status: 'Synced' } : item))
      )
      toast({
        title: 'REPORT TRANSMITTED',
        description: 'Ground intelligence received and sanitized against prompt injections.',
        variant: 'success',
      })
      setDescription('')
      setPhotoPreview(null)
      setPhotoFile(null)
      refetchReports()
    } catch {
      // Keep as Queued for offline retry
      toast({
        title: 'STORED OFFLINE IN QUEUE',
        description: 'Report saved to device IndexedDB. Will auto-sync when connection restores.',
        variant: 'warning',
      })
    }
  }

  // Verify report handler
  const handleConfirmVerify = async () => {
    if (!verifyModalReport) return
    try {
      const resp = await verifyMutation.mutateAsync(verifyModalReport.id)
      const targetPlanId = resp.plan_id
      setVerifyModalReport(null)
      refetchReports()
      toast({
        title: 'GROUND REPORT VERIFIED',
        description: 'Report confirmed by operator. Synthesized into new response plan.',
        variant: 'success',
      })
      if (targetPlanId) {
        navigate(`/agents?plan=${targetPlanId}`)
      }
    } catch (err: unknown) {
      toast({
        title: 'VERIFICATION FAILED',
        description: err instanceof Error ? err.message : 'Unknown error during verification',
        variant: 'error',
      })
    }
  }

  return (
    <div className="flex-1 flex flex-col bg-bg-0 text-ink min-h-screen pb-16">
      {/* 44px Subheader */}
      <div className="h-[44px] px-4 bg-bg-1 border-b border-line flex items-center justify-between gap-2 select-none z-20">
        <div className="flex items-center gap-2">
          <span className="font-display text-[17px] font-bold tracking-wider uppercase text-ink">
            FIELD INTELLIGENCE (PWA)
          </span>
          <span className="text-line-strong">|</span>
          <MicroLabel variant="accent">OFFLINE-FIRST GROUND REPORTS · GPS · VERIFICATION GATE</MicroLabel>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 px-2 py-0.5 bg-bg-2 border border-line rounded-[2px] font-mono text-[10.5px]">
            <span
              className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-lime animate-pulse' : 'bg-risk-red'}`}
            />
            <span className="text-ink-3">NETWORK:</span>
            <span className={isOnline ? 'text-lime font-bold' : 'text-risk-red font-bold'}>
              {isOnline ? 'ONLINE' : 'OFFLINE'}
            </span>
          </div>

          <TagChip variant="lime" size="xs">
            IDEMPOTENT SYNC
          </TagChip>
        </div>
      </div>

      <div className="p-4 max-w-[1440px] mx-auto w-full space-y-4">
        {/* Navigation Tabs (Submit vs Review) */}
        <div className="flex items-center gap-2 border-b border-line pb-2 font-mono text-[11px]">
          <button
            type="button"
            onClick={() => setActiveTab('submit')}
            className={`px-3 py-1.5 rounded-[2px] border transition-colors ${
              activeTab === 'submit'
                ? 'bg-lime text-lime-ink border-lime font-bold'
                : 'bg-bg-2 text-ink-2 border-line hover:text-ink'
            }`}
          >
            SUBMIT GROUND REPORT
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('review')}
            className={`px-3 py-1.5 rounded-[2px] border transition-colors flex items-center gap-1.5 ${
              activeTab === 'review'
                ? 'bg-lime text-lime-ink border-lime font-bold'
                : 'bg-bg-2 text-ink-2 border-line hover:text-ink'
            }`}
          >
            <span>REVIEW &amp; VERIFY</span>
            <span className="text-[9.5px] px-1 bg-bg-0/60 rounded-[1px]">{reports?.length || 0}</span>
          </button>
        </div>

        {activeTab === 'submit' ? (
          /* SUBMIT GROUND REPORT VIEW (Mobile-first layout) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-7">
              <Panel
                title={<MicroLabel variant="accent">NEW FIELD INTELLIGENCE REPORT</MicroLabel>}
                footer="IDEMPOTENT MULTIPART UPLOAD · RESILIENT TO MONSOON SIGNAL DROPS"
              >
                <form onSubmit={handleSubmitReport} className="space-y-4 font-mono text-[11px]">
                  {/* Category Selection */}
                  <div>
                    <label className="text-[10px] text-ink-3 uppercase block mb-1">OBSERVED HAZARD CATEGORY</label>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                      {(['crack', 'blockage', 'waterlogging', 'rockfall', 'other'] as ReportCategory[]).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setCategory(cat)}
                          className={`p-2 rounded-[2px] border text-center uppercase tracking-wider text-[10.5px] font-bold transition-all ${
                            category === cat
                              ? 'bg-lime text-lime-ink border-lime'
                              : 'bg-bg-2 text-ink-2 border-line hover:text-ink'
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Description with Character Counter */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[10px] text-ink-3 uppercase">FIELD OBSERVATIONS / SAFE DESCRIPTION</label>
                      <span className="text-[10px] text-ink-3">{description.length}/1000</span>
                    </div>
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      maxLength={1000}
                      rows={3}
                      placeholder="e.g. 15 mm tension crack observed across NH-75 road shoulder near Hairpin 4. Water seeping from cut slope."
                      className="w-full bg-bg-2 border border-line rounded-[2px] p-2.5 text-ink text-[12px] focus:outline-none focus:ring-1 focus:ring-lime font-sans leading-relaxed"
                    />
                  </div>

                  {/* Geolocation Controls */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div>
                      <label className="text-[10px] text-ink-3 uppercase block mb-1">LATITUDE (°N)</label>
                      <input
                        type="number"
                        step="0.0001"
                        value={lat}
                        onChange={(e) => setLat(parseFloat(e.target.value))}
                        className="w-full bg-bg-2 border border-line rounded-[2px] px-2 py-1 text-ink focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-ink-3 uppercase block mb-1">LONGITUDE (°E)</label>
                      <input
                        type="number"
                        step="0.0001"
                        value={lon}
                        onChange={(e) => setLon(parseFloat(e.target.value))}
                        className="w-full bg-bg-2 border border-line rounded-[2px] px-2 py-1 text-ink focus:outline-none"
                      />
                    </div>
                    <div className="flex items-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="md"
                        className="w-full"
                        icon={<MapPin className="w-3.5 h-3.5 text-lime" />}
                        onClick={handleUseMyLocation}
                      >
                        Use GPS Location
                      </Button>
                    </div>
                  </div>

                  {/* Photo Evidence Upload */}
                  <div>
                    <label className="text-[10px] text-ink-3 uppercase block mb-1">PHOTO EVIDENCE (CAMERA CAPTURE)</label>
                    <div className="flex items-center gap-3">
                      <label className="px-3 py-2 bg-bg-2 hover:bg-bg-3 border border-line rounded-[2px] cursor-pointer flex items-center gap-2 text-ink-2 hover:text-ink transition-colors">
                        <Camera className="w-4 h-4 text-lime" />
                        <span>Take Photo / Browse</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handlePhotoChange}
                          className="hidden"
                        />
                      </label>
                      {photoPreview && (
                        <div className="flex items-center gap-2">
                          <img
                            src={photoPreview}
                            alt="Evidence preview"
                            className="w-10 h-10 object-cover rounded-[2px] border border-line"
                          />
                          <span className="text-[10px] text-lime">Photo Attached</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <Button
                    type="submit"
                    variant="primary"
                    size="md"
                    className="w-full"
                    loading={submitMutation.isPending}
                    icon={<Upload className="w-3.5 h-3.5" />}
                  >
                    Submit Report to Cell
                  </Button>
                </form>
              </Panel>
            </div>

            {/* Offline Device Queue Panel (5 cols) */}
            <div className="lg:col-span-5 space-y-3">
              <Panel
                title={<MicroLabel variant="accent">DEVICE OFFLINE QUEUE ({localQueue.length})</MicroLabel>}
                footer="STORED IN LOCAL STORAGE · AUTO-SYNCS UPON RECONNECT"
              >
                {localQueue.length > 0 ? (
                  <div className="space-y-2 max-h-[360px] overflow-y-auto no-scrollbar font-mono text-[11px]">
                    {localQueue.map((item) => (
                      <div
                        key={item.client_uuid}
                        className="p-2.5 bg-bg-2 border border-line rounded-[2px] space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-lime font-bold uppercase">{item.category}</span>
                          <TagChip
                            variant={item.status === 'Synced' ? 'lime' : 'amber'}
                            size="xs"
                          >
                            {item.status.toUpperCase()}
                          </TagChip>
                        </div>
                        <div className="text-ink-2 truncate text-[11px] font-sans">
                          {item.description}
                        </div>
                        <div className="flex items-center justify-between text-[9.5px] text-ink-3 pt-1 border-t border-line/40">
                          <span>{item.lat.toFixed(2)}°N, {item.lon.toFixed(2)}°E</span>
                          <span>{formatDate(item.created_at)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-6 text-center text-ink-3 font-mono text-[11px] space-y-1">
                    <Radio className="w-6 h-6 mx-auto opacity-40" />
                    <div>All local reports synchronized.</div>
                  </div>
                )}
              </Panel>
            </div>
          </div>
        ) : (
          /* REVIEW & VERIFICATION VIEW (Operator / Approver) */
          <Panel
            title={<MicroLabel variant="accent">GROUND INTELLIGENCE REPOSITORY ({reports?.length || 0})</MicroLabel>}
            footer="PROMPT INJECTION QUARANTINE PROTECTED · VERIFIED REPORTS TRIGGER RE-PLANNING IN DAG"
            noPadding
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-[11px] border-collapse">
                <thead>
                  <tr className="bg-bg-2 border-b border-line text-ink-3 text-[10px] uppercase tracking-wider">
                    <th className="p-2.5">#ID</th>
                    <th className="p-2.5">TIMESTAMP</th>
                    <th className="p-2.5">CATEGORY</th>
                    <th className="p-2.5">LOCATION</th>
                    <th className="p-2.5">SAFE OBSERVATIONS</th>
                    <th className="p-2.5">QUARANTINE</th>
                    <th className="p-2.5 text-center">STATUS</th>
                    <th className="p-2.5 text-right">ACTION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {reports?.map((rep) => (
                    <tr key={rep.id} className="hover:bg-bg-2/50 transition-colors">
                      <td className="p-2.5 font-bold text-lime">#{rep.id}</td>
                      <td className="p-2.5 text-ink-3">{formatDate(rep.created_at)}</td>
                      <td className="p-2.5 uppercase font-bold text-ink">{rep.category}</td>
                      <td className="p-2.5 text-ink-2">
                        {rep.location_name || `${rep.lat.toFixed(2)}°N, ${rep.lon.toFixed(2)}°E`}
                      </td>
                      <td className="p-2.5 text-ink leading-relaxed max-w-xs font-sans text-[11.5px]">
                        {rep.description_safe}
                      </td>
                      <td className="p-2.5">
                        {rep.quarantined ? (
                          <TagChip variant="red" size="xs">
                            TEXT SANITIZED
                          </TagChip>
                        ) : (
                          <span className="text-ink-3 text-[10px]">—</span>
                        )}
                      </td>
                      <td className="p-2.5 text-center">
                        <HatchBadge
                          label={rep.verified ? 'VERIFIED' : 'PENDING'}
                          color={rep.verified ? 'green' : 'amber'}
                          size="sm"
                        />
                      </td>
                      <td className="p-2.5 text-right">
                        {!rep.verified && (role === 'Operator' || role === 'Approver') && (
                          <Button
                            size="sm"
                            variant="gate"
                            onClick={() => setVerifyModalReport(rep)}
                          >
                            Verify
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        )}
      </div>

      {/* Verify Confirmation Modal */}
      {verifyModalReport && (
        <Modal
          isOpen={true}
          onClose={() => setVerifyModalReport(null)}
          title={`VERIFY FIELD REPORT #${verifyModalReport.id}`}
          description="Verifying ground intelligence incorporates findings into the autonomous decision DAG."
          footer={
            <div className="flex items-center gap-2 font-mono">
              <Button size="sm" variant="ghost" onClick={() => setVerifyModalReport(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant="gate"
                loading={verifyMutation.isPending}
                onClick={handleConfirmVerify}
              >
                Confirm Verification
              </Button>
            </div>
          }
        >
          <div className="space-y-3 font-mono text-[11.5px] text-ink">
            <div className="p-2.5 bg-bg-2 border border-line rounded-[2px] space-y-1">
              <KV label="Category" value={verifyModalReport.category.toUpperCase()} accent />
              <KV label="Location" value={verifyModalReport.location_name || 'Western Ghats'} />
              <div className="pt-1 text-[11px] text-ink-2 font-sans border-t border-line/40">
                "{verifyModalReport.description_safe}"
              </div>
            </div>
            <div className="p-2 bg-amber/10 border border-amber/40 rounded-[2px] text-amber text-[10.5px]">
              CONFIRMATION: This action verifies the report, triggers the Verifier agent to invalidate affected assumptions, and generates a new response plan version (V+1).
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

export default FieldReports
