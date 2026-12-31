import type { RiskLevel, FsClass, NodeLevel } from './types'

export interface RiskMeta {
  level: RiskLevel
  label: 'LOW' | 'MODERATE' | 'HIGH' | 'SEVERE'
  colorToken: string
  textColor: string
  borderColor: string
  bgColor: string
  hatched: boolean
  hatchedClass: string
  icon: 'ShieldCheck' | 'AlertTriangle' | 'Siren'
}

export function getRiskMeta(level: RiskLevel): RiskMeta {
  switch (level) {
    case 'Green':
      return {
        level: 'Green',
        label: 'LOW',
        colorToken: 'var(--risk-green)',
        textColor: 'text-risk-green',
        borderColor: 'border-risk-green',
        bgColor: 'bg-risk-green/15',
        hatched: false,
        hatchedClass: '',
        icon: 'ShieldCheck',
      }
    case 'Yellow':
      return {
        level: 'Yellow',
        label: 'MODERATE',
        colorToken: 'var(--risk-yellow)',
        textColor: 'text-risk-yellow',
        borderColor: 'border-risk-yellow',
        bgColor: 'bg-risk-yellow/15',
        hatched: false,
        hatchedClass: '',
        icon: 'AlertTriangle',
      }
    case 'Orange':
      return {
        level: 'Orange',
        label: 'HIGH',
        colorToken: 'var(--risk-orange)',
        textColor: 'text-risk-orange',
        borderColor: 'border-risk-orange',
        bgColor: 'bg-risk-orange/20',
        hatched: true,
        hatchedClass: 'hatched-high',
        icon: 'AlertTriangle',
      }
    case 'Red':
      return {
        level: 'Red',
        label: 'SEVERE',
        colorToken: 'var(--risk-red)',
        textColor: 'text-risk-red',
        borderColor: 'border-risk-red',
        bgColor: 'bg-risk-red-bg',
        hatched: true,
        hatchedClass: 'hatched-severe',
        icon: 'Siren',
      }
  }
}

export interface FsMeta {
  fsClass: FsClass
  label: string
  colorToken: string
  textColor: string
  borderColor: string
  bgColor: string
}

export function getFsMeta(fsClass: FsClass): FsMeta {
  switch (fsClass) {
    case 'Stable':
      return {
        fsClass: 'Stable',
        label: 'Stable (FS > 1.1)',
        colorToken: 'var(--lime-dim)',
        textColor: 'text-lime-dim',
        borderColor: 'border-lime-dim',
        bgColor: 'bg-lime-dim/15',
      }
    case 'Marginal':
      return {
        fsClass: 'Marginal',
        label: 'Marginal (1.0 - 1.1)',
        colorToken: 'var(--map-marginal)',
        textColor: 'text-amber',
        borderColor: 'border-amber',
        bgColor: 'bg-amber/15',
      }
    case 'Failed':
      return {
        fsClass: 'Failed',
        label: 'Failed (FS < 1.0)',
        colorToken: 'var(--map-failed)',
        textColor: 'text-risk-red',
        borderColor: 'border-risk-red',
        bgColor: 'bg-risk-red-bg',
      }
  }
}

export function getNodeLevelMeta(level: NodeLevel | null) {
  switch (level) {
    case 'Normal':
      return { label: 'NORMAL', text: 'text-risk-green', border: 'border-risk-green', bg: 'bg-risk-green/10' }
    case 'Watch':
      return { label: 'WATCH', text: 'text-risk-yellow', border: 'border-risk-yellow', bg: 'bg-risk-yellow/10' }
    case 'Warning':
      return { label: 'WARNING', text: 'text-risk-orange', border: 'border-risk-orange', bg: 'bg-risk-orange/15' }
    case 'Critical':
      return { label: 'CRITICAL', text: 'text-risk-red', border: 'border-risk-red', bg: 'bg-risk-red-bg' }
    default:
      return { label: 'UNKNOWN', text: 'text-ink-3', border: 'border-line', bg: 'bg-bg-2' }
  }
}
