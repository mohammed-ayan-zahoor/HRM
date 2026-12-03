"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useConfirm } from "@/contexts/ConfirmContext";

export const HRM_ROUTES = {
  employees: "/",
  departments: "/admin/departments",
  designations: "/admin/hr/designations",
  leaveTypes: "/admin/hr/leave-types",
  salaryComponents: "/admin/hr/salary-components",
  attendance: "/admin/hr/attendance",
  settings: "/admin/hr/settings",
};

const ENTITY_CONFIG = {
  department: {
    endpoint: "/api/v1/departments",
    route: HRM_ROUTES.departments,
    extract: (data) =>
      (data.departments || []).map((d) => ({
        value: d._id,
        label: d.name,
      })),
    title: "No departments yet",
    hint: "Departments set the shift timings used to calculate late arrivals.",
    actionLabel: "+ Add Department",
    noPermHint: "Ask an admin to add departments.",
    errorTitle: "Couldn't load departments",
  },
  designation: {
    endpoint: "/api/v1/hr/designations",
    route: HRM_ROUTES.designations,
    extract: (data) =>
      (data.designations || []).map((d) => ({
        value: d._id,
        label: d.name,
      })),
    title: "No designations yet",
    hint: "Designations define standard job titles across your team.",
    actionLabel: "+ Add Designation",
    noPermHint: "Ask an admin to add designations.",
    errorTitle: "Couldn't load designations",
  },
  staff: {
    endpoint: "/api/v1/hr/staff",
    route: HRM_ROUTES.employees,
    extract: (data) =>
      (data.staffMembers || []).map((s) => ({
        value: s._id,
        label:
          s.fullName ||
          `${s.profile?.firstName || ""} ${s.profile?.lastName || ""}`.trim() ||
          s.email,
        subtitle: s.hrDetails?.designation?.name || "Staff",
      })),
    title: "No employees registered yet",
    hint: "Register an employee before logging manual attendance or linking a PIN.",
    actionLabel: "+ Register Employee",
    noPermHint: "Ask an admin to register employees.",
    errorTitle: "Couldn't load employees",
  },
  leaveType: {
    endpoint: "/api/v1/hr/leave-types",
    route: HRM_ROUTES.leaveTypes,
    extract: (data) =>
      (data.leaveTypes || []).map((t) => ({
        value: t._id,
        label: t.name,
        subtitle: t.code ? `${t.code} · ${t.maxDaysPerYear ?? t.defaultDaysPerYear ?? 0}d/yr` : undefined,
      })),
    title: "No leave types yet",
    hint: "Define leave types (e.g. Casual, Sick) before recording employee leaves.",
    actionLabel: "+ Add Leave Type",
    noPermHint: "Ask an admin to configure leave types.",
    errorTitle: "Couldn't load leave types",
  },
};

export function useCanManageOrg() {
  const { data: session } = useSession();
  // Single-tenant dev fallback has no session and runs as admin;
  // when signed in, require admin / super_admin / hr role.
  if (!session?.user) return true;
  const role = String(session.user.role || "").toLowerCase();
  return ["super_admin", "admin", "hr"].includes(role);
}

export function useEntityOptions(
  entityType,
  { enabled = true, valueKey = "id", query = "", isDirty, onNavigate } = {}
) {
  const router = useRouter();
  const confirm = useConfirm();
  const canManage = useCanManageOrg();
  const cfg = ENTITY_CONFIG[entityType];
  const [rawData, setRawData] = useState(null);
  const [status, setStatus] = useState("loading");

  const refetch = useCallback(async () => {
    if (!cfg) return;
    try {
      setStatus((prev) => (rawData === null ? "loading" : prev));
      const res = await fetch(cfg.endpoint);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setRawData(json);
      setStatus("ready");
    } catch (err) {
      console.error(`Failed to load ${entityType}:`, err);
      setStatus("error");
    }
  }, [cfg, entityType]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!enabled) return;
    refetch();
  }, [enabled, refetch]);

  // Refetch when user returns to this tab after adding an item in a new tab
  useEffect(() => {
    if (!enabled) return;
    const onFocus = () => refetch();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [enabled, refetch]);

  const options = useMemo(() => {
    if (!cfg || !rawData) return [];
    const base = cfg.extract(rawData);
    if (valueKey === "name") {
      return base.map((o) => ({ ...o, value: o.label }));
    }
    return base;
  }, [cfg, rawData, valueKey]);

  const emptyState = useMemo(() => {
    if (!cfg) return undefined;
    const targetUrl = query ? `${cfg.route}${query}` : cfg.route;
    return {
      title: cfg.title,
      hint: canManage ? cfg.hint : cfg.noPermHint,
      actionLabel: canManage ? cfg.actionLabel : undefined,
      onAction: canManage
        ? async () => {
            if (isDirty?.()) {
              const ok = await confirm({
                title: "Discard unsaved form?",
                message: "You have unsaved details in this form. Navigating away will clear them.",
                confirmText: "Continue",
                type: "warning",
              });
              if (!ok) return;
            }
            onNavigate?.();
            router.push(targetUrl);
          }
        : undefined,
      errorTitle: cfg.errorTitle,
    };
  }, [cfg, canManage, query, isDirty, onNavigate, confirm, router]);

  return { options, status, refetch, emptyState, canManage };
}
