"use client";
import { createContext, useContext, type ReactNode } from "react";
import type { ShellKind } from "./shellKind";

const ShellContext = createContext<ShellKind>("member");
export const useShell = () => useContext(ShellContext);
export function ShellProvider({ kind, children }: { kind: ShellKind; children: ReactNode }) {
  return <ShellContext value={kind}>{children}</ShellContext>;
}
