import React from 'react'

export const Footer: React.FC = () => {
  return (
    <footer className="mt-auto bg-bg-1 border-t border-line py-2 px-4 select-none">
      <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-center sm:text-left font-mono text-[10.5px] text-ink-3 tracking-wider uppercase">
        <div>
          <span className="text-lime font-semibold">CLIMATEGUARD AI</span> · KARNATAKA WESTERN GHATS (SHIRADI · CHARMADI · AGUMBE · KODAGU)
        </div>
        <div className="truncate">
          SCREENING-LEVEL SIMULATION · NOT A CERTIFIED WARNING SERVICE · IMAGERY © ESRI · TERRAIN: AWS TERRAIN TILES
        </div>
      </div>
    </footer>
  )
}
