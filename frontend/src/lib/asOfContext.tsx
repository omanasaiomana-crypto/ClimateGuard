import React, { createContext, useContext, useState } from "react";

interface AsOfContextValue {
  asOf: string;
  setAsOf: (date: string) => void;
  dateMin: string;
  dateMax: string;
}

const AsOfContext = createContext<AsOfContextValue | undefined>(undefined);

const DATE_MIN = "2024-06-01";
const DATE_MAX = "2024-09-30";
const DEFAULT_AS_OF = "2024-07-31";

export function AsOfProvider({ children }: { children: React.ReactNode }) {
  const [asOf, setAsOfState] = useState<string>(DEFAULT_AS_OF);

  const setAsOf = (newDate: string) => {
    // Clamp to valid monsoon dates
    let clamped = newDate;
    if (newDate < DATE_MIN) clamped = DATE_MIN;
    else if (newDate > DATE_MAX) clamped = DATE_MAX;
    setAsOfState(clamped);
  };

  return (
    <AsOfContext.Provider
      value={{
        asOf,
        setAsOf,
        dateMin: DATE_MIN,
        dateMax: DATE_MAX,
      }}
    >
      {children}
    </AsOfContext.Provider>
  );
}

export function useAsOf(): AsOfContextValue {
  const ctx = useContext(AsOfContext);
  if (!ctx) {
    throw new Error("useAsOf must be used within an AsOfProvider");
  }
  return ctx;
}
