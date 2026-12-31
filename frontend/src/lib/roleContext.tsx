import React, { createContext, useContext, useState, useEffect } from "react";
import type { Role } from "./types";
import { setApiRole } from "./api";

interface RoleContextValue {
  role: Role;
  setRole: (role: Role) => void;
}

const RoleContext = createContext<RoleContextValue | undefined>(undefined);

const ROLE_STORAGE_KEY = "cg_role";
const DEFAULT_ROLE: Role = "Operator";

export function RoleProvider({ children }: { children: React.ReactNode }) {
  const [role, setRoleState] = useState<Role>(() => {
    try {
      const stored = localStorage.getItem(ROLE_STORAGE_KEY);
      if (stored === "Operator" || stored === "Approver" || stored === "Field Reporter") {
        return stored;
      }
    } catch {
      // Ignore localStorage errors (e.g. private browsing)
    }
    return DEFAULT_ROLE;
  });

  const setRole = (newRole: Role) => {
    setRoleState(newRole);
    setApiRole(newRole);
    try {
      localStorage.setItem(ROLE_STORAGE_KEY, newRole);
    } catch {
      // Ignore localStorage write errors
    }
  };

  useEffect(() => {
    setApiRole(role);
    try {
      localStorage.setItem(ROLE_STORAGE_KEY, role);
    } catch {
      // Ignore
    }
  }, [role]);

  return (
    <RoleContext.Provider value={{ role, setRole }}>
      {children}
    </RoleContext.Provider>
  );
}

export function useRole(): RoleContextValue {
  const ctx = useContext(RoleContext);
  if (!ctx) {
    throw new Error("useRole must be used within a RoleProvider");
  }
  return ctx;
}
