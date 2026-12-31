import React, { useState, useEffect } from 'react'
import {
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Filter,
} from 'lucide-react'
import {
  Panel,
  MicroLabel,
  TagChip,
  Button,
  Skeleton,
  useToast,
} from '@/components/cc'
import { useAudit, useAuditVerify } from '@/hooks'
import { useLive } from '@/lib/ws'
import { formatDate } from '@/lib/format'

export const AuditLog: React.FC = () => {
  const { toast } = useToast()
  const { subscribe } = useLive()

  const [filterEvent, setFilterEvent] = useState<string>('')
  const [limit, setLimit] = useState<number>(100)
  const [expandedSeq, setExpandedSeq] = useState<number | null>(null)

  const { data: auditEntries, isLoading, refetch: refetchAudit } = useAudit(limit, filterEvent || undefined)
  const verifyMutation = useAuditVerify()
  const [verifyResult, setVerifyResult] = useState<{ valid: boolean; checked: number; first_bad_seq: number | null } | null>(null)

  // Listen to WebSocket audit events
  useEffect(() => {
    const unsub = subscribe('audit', (payload: { seq?: number; event?: string }) => {
      refetchAudit()
      toast({
        title: `AUDIT BLOCK #${payload.seq || ''}`,
        description: `New event committed: ${payload.event || 'update'}`,
        variant: 'info',
      })
    })
    return () => unsub()
  }, [subscribe, refetchAudit, toast])

  const handleVerifyChain = async () => {
    try {
      const res = await verifyMutation.mutateAsync()
      setVerifyResult(res)
      toast({
        title: res.valid ? 'CRYPTO HASH CHAIN VALID' : 'CHAIN INTEGRITY FAILED',
        description: res.valid
          ? `Verified ${res.checked} sequential block hashes with genesis anchor.`
          : `Hash mismatch discovered at block #${res.first_bad_seq}`,
        variant: res.valid ? 'success' : 'error',
      })
    } catch (err) {
      console.error(err)
    }
  }

  return (
    <div className="flex-1 flex flex-col bg-bg-0 text-ink min-h-screen pb-16">
      {/* 44px Subheader */}
      <div className="h-[44px] px-4 bg-bg-1 border-b border-line flex items-center justify-between gap-2 select-none z-20">
        <div className="flex items-center gap-2">
          <span className="font-display text-[17px] font-bold tracking-wider uppercase text-ink">
            TAMPER-EVIDENT AUDIT LOG
          </span>
          <span className="text-line-strong">|</span>
          <MicroLabel variant="accent">SHA-256 HASH-CHAINED IMMUTABLE RECORD</MicroLabel>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="gate"
            size="sm"
            icon={<ShieldCheck className="w-3.5 h-3.5" />}
            loading={verifyMutation.isPending}
            onClick={handleVerifyChain}
          >
            Verify Hash Chain
          </Button>
          <TagChip variant="lime" size="xs">
            GENESIS: 64 ZERO ANCHOR
          </TagChip>
        </div>
      </div>

      <div className="p-4 max-w-[1440px] mx-auto w-full space-y-4">
        {/* Verification Result Banner */}
        {verifyResult && (
          <div
            className={`p-3 rounded-[2px] border font-mono text-[11px] flex items-center justify-between ${
              verifyResult.valid
                ? 'bg-lime/10 border-lime text-lime'
                : 'bg-risk-red-bg border-risk-red text-risk-red'
            }`}
          >
            <div className="flex items-center gap-2">
              {verifyResult.valid ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-lime" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0 text-risk-red" />
              )}
              <span className="font-bold">
                {verifyResult.valid
                  ? `HASH CHAIN VERIFIED INTEGRITY: ${verifyResult.checked} SEQUENTIAL ENTRIES VALIDATED`
                  : `CRYPTO INTEGRITY BREACH: Corrupted hash detected at block #${verifyResult.first_bad_seq}`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setVerifyResult(null)}
              className="text-[10px] uppercase underline opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Filter Controls Bar */}
        <div className="p-3 bg-bg-1 border border-line rounded-[2px] flex flex-wrap items-center justify-between gap-3 font-mono text-[11px]">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-ink-3">
              <Filter className="w-3.5 h-3.5" />
              <span>EVENT FILTER:</span>
            </div>
            <select
              value={filterEvent}
              onChange={(e) => setFilterEvent(e.target.value)}
              className="bg-bg-2 border border-line rounded-[2px] px-2 py-1 text-lime focus:outline-none"
            >
              <option value="">ALL EVENTS (UNFILTERED)</option>
              <option value="incident_created">incident_created</option>
              <option value="plan_generated">plan_generated</option>
              <option value="event_injected">event_injected</option>
              <option value="plan_approved">plan_approved</option>
              <option value="commands_dispatched">commands_dispatched</option>
              <option value="field_report_verified">field_report_verified</option>
            </select>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-ink-3">PAGE LIMIT:</span>
            <div className="flex items-center gap-1">
              {[100, 250, 500].map((lim) => (
                <button
                  key={lim}
                  type="button"
                  onClick={() => setLimit(lim)}
                  className={`px-2 py-0.5 rounded-[2px] border ${
                    limit === lim
                      ? 'bg-lime text-lime-ink border-lime font-bold'
                      : 'bg-bg-2 text-ink-3 border-line hover:text-ink'
                  }`}
                >
                  {lim}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Audit Log Table */}
        <Panel
          title={
            <div className="flex items-center justify-between w-full">
              <MicroLabel variant="accent">AUDIT CHAIN LEDGER ({auditEntries?.length || 0} BLOCKS)</MicroLabel>
              <span className="font-mono text-[10px] text-ink-3">HASH: SHA-256 (PREV_HASH + PAYLOAD)</span>
            </div>
          }
          noPadding
        >
          {isLoading ? (
            <div className="p-4 space-y-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} variant="rectangular" className="h-10 w-full" />
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left font-mono text-[11px] border-collapse">
                <thead>
                  <tr className="bg-bg-2 border-b border-line text-ink-3 text-[10px] uppercase tracking-wider">
                    <th className="p-2.5 w-16">#SEQ</th>
                    <th className="p-2.5 w-40">TIMESTAMP (IST)</th>
                    <th className="p-2.5 w-28">ACTOR ROLE</th>
                    <th className="p-2.5 w-48">EVENT TYPE</th>
                    <th className="p-2.5">PAYLOAD DETAILS</th>
                    <th className="p-2.5 w-32 text-right">BLOCK HASH</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/60">
                  {auditEntries?.map((entry) => {
                    const isExpanded = expandedSeq === entry.seq
                    return (
                      <React.Fragment key={entry.seq}>
                        <tr
                          onClick={() => setExpandedSeq(isExpanded ? null : entry.seq)}
                          className="hover:bg-bg-2/50 cursor-pointer transition-colors"
                        >
                          <td className="p-2.5 font-bold text-lime">#{entry.seq}</td>
                          <td className="p-2.5 text-ink-3">{formatDate(entry.ts)}</td>
                          <td className="p-2.5">
                            <span
                              className={`px-1.5 py-0.2 rounded-[1px] text-[9.5px] uppercase font-bold border ${
                                entry.actor_role === 'Approver'
                                  ? 'text-lime border-lime/40 bg-lime/10'
                                  : entry.actor_role === 'Operator'
                                  ? 'text-amber border-amber/40 bg-amber/10'
                                  : 'text-ink-2 border-line bg-bg-2'
                              }`}
                            >
                              {entry.actor_role}
                            </span>
                          </td>
                          <td className="p-2.5 font-semibold text-ink">{entry.event}</td>
                          <td className="p-2.5 text-ink-2 truncate max-w-md">
                            <span className="flex items-center gap-1">
                              {isExpanded ? (
                                <ChevronDown className="w-3 h-3 text-lime shrink-0" />
                              ) : (
                                <ChevronRight className="w-3 h-3 text-ink-3 shrink-0" />
                              )}
                              <span className="truncate">{JSON.stringify(entry.payload)}</span>
                            </span>
                          </td>
                          <td className="p-2.5 text-right font-mono text-ink-3">
                            <span className="text-lime">{entry.hash.slice(0, 8)}</span>...
                          </td>
                        </tr>

                        {isExpanded && (
                          <tr className="bg-bg-0/90">
                            <td colSpan={6} className="p-3 border-b border-line">
                              <div className="p-3 bg-bg-1 border border-line rounded-[2px] space-y-2 text-[10.5px]">
                                <div className="flex justify-between border-b border-line pb-1 text-ink-3">
                                  <span>PREVIOUS HASH: {entry.prev_hash}</span>
                                  <span>FULL SHA-256: {entry.hash}</span>
                                </div>
                                <pre className="text-lime overflow-x-auto p-2 bg-bg-0 rounded-[2px] leading-normal select-all">
                                  {JSON.stringify(entry.payload, null, 2)}
                                </pre>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  )
}

export default AuditLog
