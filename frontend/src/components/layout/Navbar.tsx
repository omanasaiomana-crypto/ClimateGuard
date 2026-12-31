import React, { useState, useEffect, useRef } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import clsx from 'clsx'
import {
  ShieldAlert,
  ChevronDown,
  Clock,
  Calendar,
  Layers,
  Activity,
  Bot,
  CheckCircle,
  FileText,
  Bell,
  BarChart2,
  Lock,
  Menu,
  X,
  Radio,
  Sliders,
  Globe,
} from 'lucide-react'
import { useRole } from '@/lib/roleContext'
import { useAsOf } from '@/lib/asOfContext'
import { useLive } from '@/lib/ws'
import { useLoraPackets } from '@/hooks'
import type { Role } from '@/lib/types'
import { TagChip } from '@/components/cc/TagChip'
import { MicroLabel } from '@/components/cc/MicroLabel'

export function LogoMark({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <div className="w-6 h-6 rounded-[2px] bg-lime text-lime-ink flex items-center justify-center shrink-0 font-mono font-bold text-[12px] shadow-sm">
      <svg
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={clsx('w-4 h-4', className)}
      >
        <path
          d="M12 2L3 6v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V6l-9-4z"
          fill="currentColor"
          fillOpacity="0.25"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M7 16l3.5-5 3 4 3.5-5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}

const PRIMARY_TABS = [
  { label: 'Mission Control', to: '/mission', icon: Activity },
  { label: 'Digital Twin', to: '/digital-twin', icon: Globe },
  { label: 'LoRa Portal', to: '/lora-portal', icon: Radio },
  { label: 'Simulation Lab', to: '/simulation', icon: Sliders },
  { label: 'Alert Center', to: '/alerts', icon: Bell },
  { label: 'Approvals', to: '/approvals', icon: CheckCircle },
  { label: 'Risk & Data', to: '/risk-data', icon: BarChart2 },
]

const MORE_LINKS = [
  { label: 'Agent Console', to: '/agents', icon: Bot, desc: 'DAG graph, plans & mission Q&A' },
  { label: 'Sensor Network', to: '/sensors', icon: Radio, desc: 'ESP32 nodes live telemetry' },
  { label: 'Field Reports', to: '/field-reports', icon: FileText, desc: 'Citizen reports & offline sync' },
  { label: 'Audit Log', to: '/audit', icon: Lock, desc: 'SHA-256 tamper-evident ledger' },
  { label: 'Climate Action', to: '/climate-action', icon: Layers, desc: 'Rainwater & heat calculators' },
  { label: 'Overview / Landing', to: '/', icon: Globe, desc: 'System mission & digital twin' },
  { label: 'About & Integrity', to: '/about', icon: ShieldAlert, desc: 'Model card & team' },
  { label: 'UI Showcase', to: '/dev/ui', icon: Layers, desc: 'Component library (/dev/ui)' },
]

export const Navbar: React.FC = () => {
  const { role, setRole } = useRole()
  const { asOf, setAsOf } = useAsOf()
  const { status: wsStatus } = useLive()
  const { data: loraPackets } = useLoraPackets(1)
  const latestLora = loraPackets?.[0]
  const location = useLocation()

  const [timeStr, setTimeStr] = useState<string>('')
  const [roleMenuOpen, setRoleMenuOpen] = useState(false)
  const [moreMenuOpen, setMoreMenuOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [datePickerOpen, setDatePickerOpen] = useState(false)

  const roleMenuRef = useRef<HTMLDivElement>(null)
  const moreMenuRef = useRef<HTMLDivElement>(null)
  const datePickerRef = useRef<HTMLDivElement>(null)

  // Live IST Clock (Asia/Kolkata)
  useEffect(() => {
    function updateClock() {
      const now = new Date()
      const istTime = now.toLocaleTimeString('en-GB', {
        timeZone: 'Asia/Kolkata',
        hour12: false,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
      setTimeStr(`${istTime} IST`)
    }
    updateClock()
    const timer = setInterval(updateClock, 1000)
    return () => clearInterval(timer)
  }, [])

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (roleMenuRef.current && !roleMenuRef.current.contains(e.target as Node)) {
        setRoleMenuOpen(false)
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false)
      }
      if (datePickerRef.current && !datePickerRef.current.contains(e.target as Node)) {
        setDatePickerOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const roleLabels: Record<Role, { title: string; micro: string }> = {
    Approver: { title: 'District Collector', micro: 'APPROVER' },
    Operator: { title: 'Control Room Ops', micro: 'OPERATOR' },
    'Field Reporter': { title: 'Field Patrol Unit', micro: 'FIELD REPORTER' },
  }

  const roleInfo = roleLabels[role] || { title: role, micro: 'USER' }

  return (
    <header className="sticky top-0 z-40 bg-bg-1/95 backdrop-blur-sm border-b border-line select-none">
      <div className="h-[50px] px-4 lg:px-6 flex items-center justify-between gap-4">
        {/* Left: Brand Identity */}
        <div className="flex items-center gap-3 shrink-0">
          <NavLink
            to="/"
            className="flex items-center gap-2.5 group focus:outline-none"
            title="ClimateGuard AI - Western Ghats Decision Support"
          >
            <LogoMark />
            <div className="flex flex-col leading-none font-mono">
              <span className="text-[13px] font-bold text-ink tracking-wider uppercase group-hover:text-lime transition-colors">
                CLIMATEGUARD
              </span>
              <span className="text-[10px] font-semibold text-lime tracking-[0.22em] mt-0.5">
                AI · OPERATIONS
              </span>
            </div>
          </NavLink>
        </div>

        {/* Center: Desktop Navigation TabBar */}
        <nav className="hidden xl:flex items-center h-full gap-0.5 shrink-0">
          {PRIMARY_TABS.map((tab) => {
            const isActive =
              tab.to === '/'
                ? location.pathname === '/'
                : location.pathname.startsWith(tab.to)

            const Icon = tab.icon

            return (
              <NavLink
                key={tab.to}
                to={tab.to}
                className={clsx(
                  'relative h-[50px] px-2.5 2xl:px-3.5 flex items-center gap-1.5 2xl:gap-2 font-mono text-[11.5px] 2xl:text-[12px] uppercase tracking-wider transition-colors shrink-0',
                  isActive
                    ? 'text-lime font-semibold'
                    : 'text-ink-2 hover:text-ink hover:bg-bg-2/60'
                )}
              >
                <Icon className={clsx('w-3.5 h-3.5', isActive ? 'text-lime' : 'text-ink-3')} />
                <span>{tab.label}</span>
                {isActive && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-lime shadow-sm" />
                )}
              </NavLink>
            )
          })}

          {/* More Dropdown */}
          <div className="relative h-full flex items-center" ref={moreMenuRef}>
            <button
              type="button"
              onClick={() => setMoreMenuOpen(!moreMenuOpen)}
              className={clsx(
                'h-[50px] px-2.5 2xl:px-3 flex items-center gap-1.5 font-mono text-[11.5px] 2xl:text-[12px] uppercase tracking-wider text-ink-2 hover:text-ink hover:bg-bg-2/60 transition-colors',
                moreMenuOpen && 'text-ink bg-bg-2'
              )}
            >
              <span>More</span>
              <ChevronDown className={clsx('w-3.5 h-3.5 text-ink-3 transition-transform', moreMenuOpen && 'rotate-180')} />
            </button>

            {moreMenuOpen && (
              <div className="absolute top-[50px] left-0 w-72 bg-bg-1 border border-line rounded-[3px] shadow-2xl py-2 z-50">
                <div className="px-3 pb-1.5 mb-1 border-b border-line/60">
                  <MicroLabel variant="muted">ADDITIONAL CONSOLES</MicroLabel>
                </div>
                {MORE_LINKS.map((link) => {
                  const Icon = link.icon
                  return (
                    <NavLink
                      key={link.to}
                      to={link.to}
                      onClick={() => setMoreMenuOpen(false)}
                      className="flex items-start gap-2.5 px-3 py-2 text-ink-2 hover:text-lime hover:bg-bg-2 transition-colors group"
                    >
                      <Icon className="w-4 h-4 text-ink-3 group-hover:text-lime mt-0.5 shrink-0" />
                      <div className="flex flex-col">
                        <span className="font-mono text-[11.5px] uppercase tracking-wider font-semibold text-ink group-hover:text-lime">
                          {link.label}
                        </span>
                        {link.desc && (
                          <span className="text-[10.5px] text-ink-3 font-sans">
                            {link.desc}
                          </span>
                        )}
                      </div>
                    </NavLink>
                  )
                })}
              </div>
            )}
          </div>
        </nav>

        {/* Right Side: Chips, Clock, As-of, Role switcher */}
        <div className="flex items-center gap-2.5 shrink-0">
          {/* Prototype tag chip (only on extra large screens where ample horizontal space exists) */}
          <div className="hidden 2xl:flex shrink-0">
            <TagChip variant="amber" size="xs">
              PROTOTYPE · SIMULATED DATA
            </TagChip>
          </div>

          {/* Live LoRa RX Pill (shown across entire website when LoRa station is streaming) */}
          {latestLora && (
            <NavLink
              to="/lora-portal"
              className="hidden lg:flex items-center gap-1.5 px-2 py-1 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-400/50 rounded-[2px] font-mono text-[10.5px] text-cyan-300 transition-colors"
              title="Live packets arriving from Software LoRa Station"
            >
              <Radio className="w-3 h-3 animate-pulse" />
              <span>LORA #{latestLora.seq}</span>
              <span className="text-lime">{latestLora.decoded.rainPct.toFixed(0)}%</span>
            </NavLink>
          )}

          {/* IST Live Clock & WS Indicator */}
          <div className="hidden md:flex items-center gap-1.5 px-2 py-1 bg-bg-0/60 border border-line rounded-[2px] font-mono text-[11px] text-ink-2 tabular-nums">
            <span
              className={clsx(
                'w-1.5 h-1.5 rounded-full shrink-0',
                wsStatus === 'live' ? 'bg-lime animate-pulse' : 'bg-amber'
              )}
              title={`WebSocket: ${wsStatus}`}
            />
            <Clock className="w-3 h-3 text-lime" />
            <span>{timeStr || 'LIVE IST'}</span>
          </div>

          {/* As-Of Date Selector */}
          <div className="relative" ref={datePickerRef}>
            <button
              type="button"
              onClick={() => setDatePickerOpen(!datePickerOpen)}
              className="flex items-center gap-1.5 px-2 py-1 bg-bg-2/80 hover:bg-bg-3 border border-line rounded-[2px] font-mono text-[11px] text-ink transition-colors"
              title="Change simulated data as-of date"
            >
              <Calendar className="w-3 h-3 text-lime" />
              <span className="font-semibold">{asOf}</span>
              <ChevronDown className="w-2.5 h-2.5 text-ink-3" />
            </button>

            {datePickerOpen && (
              <div className="absolute right-0 top-[38px] w-56 bg-bg-1 border border-line rounded-[2px] p-2.5 shadow-2xl z-50 space-y-2">
                <MicroLabel>SIMULATED AS-OF DATE</MicroLabel>
                <div className="space-y-1">
                  {[
                    { date: '2024-07-31', label: '31 Jul 2024 (Heavy Storm / Peak)' },
                    { date: '2024-07-20', label: '20 Jul 2024 (Pre-monsoon build)' },
                    { date: '2024-06-15', label: '15 Jun 2024 (Season Baseline)' },
                  ].map((item) => (
                    <button
                      key={item.date}
                      type="button"
                      onClick={() => {
                        setAsOf(item.date)
                        setDatePickerOpen(false)
                      }}
                      className={clsx(
                        'w-full text-left px-2 py-1.5 font-mono text-[11px] rounded-[2px] transition-colors',
                        asOf === item.date
                          ? 'bg-lime text-lime-ink font-semibold'
                          : 'text-ink-2 hover:bg-bg-2 hover:text-ink'
                      )}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Role Indicator & Switcher */}
          <div className="relative" ref={roleMenuRef}>
            <button
              type="button"
              onClick={() => setRoleMenuOpen(!roleMenuOpen)}
              className="flex items-center gap-2 pl-2 pr-1.5 py-0.5 bg-bg-2/60 hover:bg-bg-3 border border-line rounded-[2px] transition-colors text-left"
            >
              <div className="flex flex-col text-right leading-none">
                <span className="text-[11.5px] font-medium text-ink truncate max-w-[110px]">
                  {roleInfo.title}
                </span>
                <span className="font-mono text-[9px] uppercase tracking-wider text-lime font-semibold">
                  {roleInfo.micro}
                </span>
              </div>
              <ChevronDown className="w-3 h-3 text-ink-3" />
            </button>

            {roleMenuOpen && (
              <div className="absolute right-0 top-[38px] w-56 bg-bg-1 border border-line rounded-[2px] shadow-2xl py-1 z-50">
                <div className="px-3 py-1.5 border-b border-line">
                  <MicroLabel>SWITCH ACTIVE ROLE</MicroLabel>
                </div>
                {(['Approver', 'Operator', 'Field Reporter'] as Role[]).map((r) => {
                  const meta = roleLabels[r]
                  const isActive = role === r
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        setRole(r)
                        setRoleMenuOpen(false)
                      }}
                      className={clsx(
                        'w-full text-left px-3 py-2 flex flex-col font-mono text-[11.5px] transition-colors',
                        isActive
                          ? 'bg-lime text-lime-ink font-semibold'
                          : 'text-ink-2 hover:bg-bg-2 hover:text-ink'
                      )}
                    >
                      <span className="font-sans font-medium text-[12px]">{meta.title}</span>
                      <span className={clsx('text-[9.5px]', isActive ? 'text-lime-ink/80' : 'text-lime')}>
                        {meta.micro}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Mobile Menu Hamburger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="xl:hidden p-1.5 text-ink-2 hover:text-ink hover:bg-bg-2 rounded-[2px] border border-line"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="xl:hidden bg-bg-1 border-b border-line px-3 py-3 space-y-3">
          <div className="grid grid-cols-2 gap-1.5">
            {[...PRIMARY_TABS, ...MORE_LINKS].map((tab) => {
              const Icon = tab.icon
              const isActive = location.pathname === tab.to
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={clsx(
                    'flex items-center gap-2 p-2 rounded-[2px] font-mono text-[11px] uppercase tracking-wider border',
                    isActive
                      ? 'bg-lime text-lime-ink border-lime font-semibold'
                      : 'bg-bg-2 text-ink-2 border-line hover:text-ink'
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span className="truncate">{tab.label}</span>
                </NavLink>
              )
            })}
          </div>

          <div className="pt-2 border-t border-line flex items-center justify-between text-[11px] font-mono text-ink-3">
            <span>{timeStr}</span>
            <TagChip variant="amber" size="xs">
              SIMULATED DATA
            </TagChip>
          </div>
        </div>
      )}
    </header>
  )
}
