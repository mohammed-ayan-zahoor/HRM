"use client";

import React, { createContext, useContext } from "react";

const PortalRootContext = createContext(null);

export function PortalRootProvider({ rootRef, children }) {
  return (
    <PortalRootContext.Provider value={rootRef}>
      {children}
    </PortalRootContext.Provider>
  );
}

export function usePortalRoot() {
  const ref = useContext(PortalRootContext);
  return ref?.current || undefined;
}
