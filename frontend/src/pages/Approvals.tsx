import React, { useState, useMemo } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import {
  CheckCircle,
  RotateCcw,
} from 'lucide-react'
import {
  Panel,
  MicroLabel,
  TagChip,
  HatchBadge,
  Button,
  EmptyState,
  useToast,
} from '@/components/cc'
import { Modal } from '@/components/ui/Modal'
import { useRole } from '@/lib/roleContext'
import { usePendingPlans, usePlan, useDecision } from '@/hooks'
import { formatDate } from '@/lib/format'
import { playSirenBurst } from '@/lib/sirenAudio'
import type { Decision } from '@/lib/types'

export const Approvals: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const { role } = useRole()
  const { toast } = useToast()

  const { data: pendingPlans, isLoading: isPendingLoading, refetch: refetchPending } = usePendingPlans()

  const activePlanId = useMemo(() => {
    const fromParam = searchParams.get('plan')
    if (fromParam) return parseInt(fromParam, 10)
    return pendingPlans?.[0]?.id || 1
  }, [searchParams, pendingPlans])

  const { data: planData } = usePlan(activePlanId)
  const decisionMutation = useDecision(activePlanId)

  // Confirmation Modal states
  const [decisionModalType, setDecisionModalType] = useState<Decision | null>(null)
  const [decisionNotes, setDecisionNotes] = useState<string>('')
  const [confirmVersionInput, setConfirmVersionInput] = useState<string>('')
  const [validationError, setValidationError] = useState<string | null>(null)

  const isApprover = role === 'Approver'

  const handleOpenDecisionModal = (type: Decision) => {
    setDecisionModalType(type)
    setValidationError(null)
    setConfirmVersionInput('')
    setDecisionNotes('')
  }

  const handleExecuteDecision = async () => {
    if (!decisionModalType) return

    // Validation
    if (decisionModalType === 'RequestChanges' && !decisionNotes.trim()) {
      setValidationError('Official decision notes are strictly required when requesting plan changes.')
      return
    }

    if (decisionModalType === 'Approve') {
      const requiredInput = `V${planData?.version || 1}`
      if (confirmVersionInput.trim().toUpperCase() !== requiredInput) {
        setValidationError(`Please type "${requiredInput}" to confirm authorization.`)
        return
      }
    }

    try {
      await decisionMutation.mutateAsync({
        decision: decisionModalType,
        notes: decisionNotes || `${decisionModalType} confirmed by District Collector (${role})`,
      })

      const closedType = decisionModalType
      setDecisionModalType(null)
      setConfirmVersionInput('')
      await refetchPending()

      toast({
        title: `PLAN V${planData?.version || 1} ${closedType.toUpperCase()}`,
        description:
          closedType === 'Approve'
            ? 'Signed HMAC device commands dispatched & public alerts released.'
            : `Decision recorded in tamper-evident audit chain.`,
        variant: closedType === 'Approve' ? 'success' : closedType === 'Reject' ? 'error' : 'warning',
      })

      if (closedType === 'Approve') {
        playSirenBurst(2800, 0.6)
        navigate(`/alerts?plan=${activePlanId}`)
      }
    } catch (err: unknown) {
      setValidationError(err instanceof Error ? err.message : 'Failed to submit authorization decision.')
    }
  }

  return (
    <div className="flex-1 flex flex-col bg-bg-0 text-ink min-h-screen pb-16">
      {/* 44px Subheader */}
      <div className="h-[44px] px-4 bg-bg-1 border-b border-line flex items-center justify-between gap-2 select-none z-20">
        <div className="flex items-center gap-2">
          <span className="font-display text-[17px] font-bold tracking-wider uppercase text-ink">
            APPROVALS GATE
          </span>
          <span className="text-line-strong">|</span>
          <MicroLabel variant="accent">MANDATORY HUMAN AUTHORIZATION GATE (DDMA / DISTRICT COLLECTOR)</MicroLabel>
        </div>

        <div className="flex items-center gap-2">
          <TagChip variant={isApprover ? 'lime' : 'amber'} size="xs">
            ROLE: {role.toUpperCase()} {isApprover ? '(AUTHORIZED)' : '(READ-ONLY)'}
          </TagChip>
        </div>
      </div>

      <div className="p-4 max-w-[1440px] mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Column: Pending Plans List (4 cols) */}
        <div className="lg:col-span-4 flex flex-col gap-3">
          <Panel
            title={<MicroLabel variant="accent">PENDING AUTHORIZATION QUEUE ({pendingPlans?.length || 0})</MicroLabel>}
            footer="ALL PUBLIC WARNINGS & SIRENS REMAIN LOCKED UNTIL SIGNED"
          >
            {isPendingLoading ? (
              <div className="space-y-2">
                {[1, 2].map((i) => (
                  <div key={i} className="p-3 bg-bg-2 border border-line rounded-[2px] animate-pulse h-20" />
                ))}
              </div>
            ) : pendingPlans && pendingPlans.length > 0 ? (
              <div className="space-y-2 font-mono">
                {pendingPlans.map((plan) => {
                  const isSelected = plan.id === activePlanId
                  return (
                    <div
                      key={plan.id}
                      onClick={() => setSearchParams({ plan: String(plan.id) })}
                      className={`p-3 rounded-[2px] border transition-all cursor-pointer select-none space-y-2 ${
                        isSelected
                          ? 'bg-bg-3 border-l-4 border-l-lime border-line text-ink'
                          : 'bg-bg-2/70 border-line text-ink-2 hover:bg-bg-2 hover:text-ink'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="font-bold text-[13px] text-ink flex items-center gap-1.5">
                            <span>Plan V{plan.version}</span>
                            <span className="text-[10px] text-ink-3">#{plan.id}</span>
                          </div>
                          <div className="text-[10px] text-ink-3 mt-0.5">
                            INCIDENT #{plan.incident_id} · {formatDate(plan.created_at)}
                          </div>
                        </div>
                        <HatchBadge level={plan.level} size="sm" />
                      </div>

                      <div className="flex items-center justify-between text-[10.5px] pt-1 border-t border-line/40">
                        <span>
                          SCORE: <span className="text-lime font-bold">{plan.risk_score}</span>
                        </span>
                        <span className="text-amber">
                          {plan.actions_needing_approval} actions locked
                        </span>
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <EmptyState
                title="NO PLANS PENDING APPROVAL"
                message="All synthesized agent plans have been approved, dispatched, or resolved."
              />
            )}
          </Panel>

          {/* Planned Device Commands (Not Sent) */}
          <Panel
            title={<MicroLabel>PLANNED DEVICE COMMANDS (LOCKED)</MicroLabel>}
            footer="DISPATCHES OVER ENCRYPTED HMAC MQTT TOPICS ON APPROVAL"
          >
            <div className="space-y-2 font-mono text-[10.5px]">
              <div className="p-2.5 bg-bg-2 border border-line rounded-[2px] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-lime font-bold">node-shiradi-01</span>
                  <TagChip variant="red" size="xs">ALERT_CRITICAL</TagChip>
                </div>
                <div className="text-ink-2">Trigger dual-tone acoustic warning siren (112 dB)</div>
                <div className="text-ink-3 text-[9.5px]">STATUS: PLANNED · NOT DISPATCHED</div>
              </div>

              <div className="p-2.5 bg-bg-2 border border-line rounded-[2px] space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-lime font-bold">node-charmadi-02</span>
                  <TagChip variant="amber" size="xs">ALERT_HIGH</TagChip>
                </div>
                <div className="text-ink-2">Activate roadside LED alert matrix: HAZARD WARNING</div>
                <div className="text-ink-3 text-[9.5px]">STATUS: PLANNED · NOT DISPATCHED</div>
              </div>
            </div>
          </Panel>
        </div>

        {/* Right Column: Active Plan Detail & Decision Gate (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-3">
          {planData ? (
            <>
              {/* Situation & Intent Panel */}
              <Panel
                title={
                  <div className="flex items-center justify-between w-full">
                    <div className="flex items-center gap-2">
                      <MicroLabel variant="accent">PLAN V{planData.version} DOSSIER</MicroLabel>
                      <HatchBadge
                        label={planData.status}
                        color="amber"
                        hatched={planData.status === 'PendingApproval'}
                        size="sm"
                      />
                    </div>
                    <span className="font-mono text-[11px] text-ink-3">
                      CONFIDENCE <span className="text-lime font-bold">{Math.round(planData.confidence.value * 100)}%</span>
                    </span>
                  </div>
                }
              >
                <div className="space-y-3 font-mono text-[11.5px]">
                  <div className="space-y-1.5 font-sans">
                    <p className="text-ink leading-relaxed">
                      <span className="font-mono text-[11px] text-lime font-bold uppercase mr-1">Situation:</span>
                      {planData.summary.situation}
                    </p>
                    <p className="text-ink-2 leading-relaxed">
                      <span className="font-mono text-[11px] text-amber font-bold uppercase mr-1">Intent:</span>
                      {planData.summary.intent}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-line/60">
                    <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                      <div className="text-ink-3 text-[10px]">EXPOSED POPULATION</div>
                      <div className="text-lime text-[15px] font-bold mt-0.5">
                        {planData.summary.population_exposed.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                      <div className="text-ink-3 text-[10px]">AFFECTED LOCATIONS</div>
                      <div className="text-ink text-[15px] font-bold mt-0.5">
                        {planData.summary.affected.length} Stations
                      </div>
                    </div>
                    <div className="p-2 bg-bg-2 border border-line rounded-[2px]">
                      <div className="text-ink-3 text-[10px]">NARRATIVE SOURCE</div>
                      <div className="text-lime text-[15px] font-bold mt-0.5 uppercase">
                        {planData.summary.narrative_source}
                      </div>
                    </div>
                  </div>
                </div>
              </Panel>

              {/* Action Syntheses Table */}
              <Panel title={<MicroLabel variant="accent">ACTIONS REQUIRING APPROVAL ({planData.summary.actions.length})</MicroLabel>}>
                <div className="space-y-2 max-h-[220px] overflow-y-auto no-scrollbar font-mono text-[11px]">
                  {planData.summary.actions.map((act) => (
                    <div
                      key={act.id}
                      className="p-2.5 bg-bg-2 border border-line rounded-[2px] flex items-start justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-lime">[{act.priority}]</span>
                          <span className="text-ink uppercase font-semibold">{act.kind}</span>
                          <span className="text-ink-3 text-[10px]">· OWNER: {act.owner}</span>
                        </div>
                        <div className="text-ink-2 font-sans text-[12px] leading-relaxed">
                          {act.description}
                        </div>
                      </div>
                      <TagChip variant="amber" size="xs">REQUIRES APPROVAL</TagChip>
                    </div>
                  ))}
                </div>
              </Panel>

              {/* THE AMBER HUMAN DECISION GATE */}
              <div className="p-4 bg-amber/10 border-2 border-amber/60 rounded-[3px] space-y-3 font-mono">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber/40 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber animate-pulse" />
                    <span className="font-bold text-[13px] text-amber uppercase tracking-wider">
                      HUMAN DECISION GATE · PLAN V{planData.version}
                    </span>
                  </div>
                  <TagChip variant="amber" size="xs">ALL ACTIONS CRYPTOGRAPHICALLY BOUND</TagChip>
                </div>

                {!isApprover ? (
                  <div className="p-3 bg-bg-1 border border-line rounded-[2px] text-[11.5px] text-amber space-y-1">
                    <div className="font-bold">READ-ONLY ACCESS (OPERATOR / FIELD PATROL)</div>
                    <p className="text-ink-2 text-[11px] font-sans">
                      Only the District Collector or authorized DDMA Approver role may execute official approval decisions. Use the role switcher in the top navbar to switch to "Approver".
                    </p>
                  </div>
                ) : planData.status !== 'PendingApproval' ? (
                  <div className="p-3 bg-bg-1 border border-lime/40 rounded-[2px] flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="font-bold text-[12px] text-lime">
                        PLAN V{planData.version} STATUS: {planData.status.toUpperCase()}
                      </div>
                      <p className="text-ink-2 text-[11px] font-sans">
                        This plan version has already been finalized and cannot be approved again.
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => navigate(`/alerts?plan=${planData.id}`)}
                    >
                      View Plan Alerts
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-[11.5px] text-ink-2 font-sans">
                      Select official decision. Executing approval will lock Plan V{planData.version}, sign device siren commands, and release multilingual broadcast advisories:
                    </p>

                    <div className="flex flex-wrap items-center gap-3">
                      <Button
                        variant="gate"
                        size="md"
                        icon={<CheckCircle className="w-4 h-4" />}
                        onClick={() => handleOpenDecisionModal('Approve')}
                      >
                        Approve V{planData.version}
                      </Button>

                      <Button
                        variant="ghost"
                        size="md"
                        icon={<RotateCcw className="w-4 h-4 text-amber" />}
                        onClick={() => handleOpenDecisionModal('RequestChanges')}
                      >
                        Request Changes
                      </Button>

                      <Button
                        variant="danger-ghost"
                        size="md"
                        onClick={() => handleOpenDecisionModal('Reject')}
                      >
                        Reject Plan
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <EmptyState
              title="NO PLAN SELECTED"
              message="Select a pending plan version from the authorization queue to review details."
            />
          )}
        </div>
      </div>

      {/* Decision Confirmation Modal */}
      {decisionModalType && (
        <Modal
          isOpen={true}
          onClose={() => setDecisionModalType(null)}
          title={`CONFIRM OFFICIAL DECISION: ${decisionModalType.toUpperCase()}`}
          description={`Binding action for Plan V${planData?.version || 1} under District Collector authority.`}
          footer={
            <div className="flex items-center gap-2 font-mono">
              <Button size="sm" variant="ghost" onClick={() => setDecisionModalType(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant={decisionModalType === 'Approve' ? 'gate' : decisionModalType === 'Reject' ? 'danger-ghost' : 'ghost'}
                loading={decisionMutation.isPending}
                disabled={decisionMutation.isPending}
                onClick={handleExecuteDecision}
              >
                Confirm {decisionModalType}
              </Button>
            </div>
          }
        >
          <div className="space-y-3 font-mono text-[11.5px] text-ink">
            {decisionModalType === 'Approve' && (
              <div className="p-3 bg-bg-2 border border-line rounded-[2px] space-y-2">
                <div className="text-lime font-bold uppercase">ACTIONS DISPATCHED UPON APPROVAL:</div>
                <ul className="space-y-1 text-ink-2 text-[11px] list-disc list-inside">
                  <li>3 Multilingual public advisories published to dispatch queue (EN, KN, HI)</li>
                  <li>Signed HMAC siren trigger commands published to sensor nodes (node-shiradi-01)</li>
                  <li>Plan V{planData?.version || 1} locked as approved response baseline</li>
                  <li>Decision recorded with timestamp in immutable SHA-256 audit ledger</li>
                </ul>
                <div className="pt-2 border-t border-line/50">
                  <label className="text-[10px] text-ink-3 uppercase block mb-1">
                    TYPE "V{planData?.version || 1}" TO CONFIRM:
                  </label>
                  <input
                    type="text"
                    value={confirmVersionInput}
                    onChange={(e) => setConfirmVersionInput(e.target.value)}
                    placeholder={`V${planData?.version || 1}`}
                    className="w-full bg-bg-0 border border-line rounded-[2px] px-2.5 py-1 text-lime font-bold uppercase focus:outline-none focus:ring-1 focus:ring-lime"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="text-[10px] text-ink-3 uppercase block mb-1">
                OFFICIAL DECISION NOTES {decisionModalType === 'RequestChanges' && <span className="text-risk-red">* (REQUIRED)</span>}
              </label>
              <textarea
                value={decisionNotes}
                onChange={(e) => setDecisionNotes(e.target.value)}
                placeholder="Enter official reasoning, conditions, or requested modifications..."
                className="w-full bg-bg-2 border border-line rounded-[2px] p-2 text-ink text-[11.5px] h-20 focus:outline-none focus:ring-1 focus:ring-amber"
              />
            </div>

            {validationError && (
              <div className="p-2 bg-risk-red-bg border border-risk-red/50 rounded-[2px] text-risk-red text-[11px]">
                {validationError}
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}

export default Approvals
