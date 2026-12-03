"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import { Search, Bell, ChevronDown, Play, Pause, Menu, LogOut, RotateCcw, User as UserIcon } from "lucide-react";

export default function Header({ onMenuClick, globalSearch, setGlobalSearch }) {
  const { data: session } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const userName = session?.user?.name || "Admin";
  const userRole = session?.user?.role
    ? String(session.user.role).replace(/_/g, " ").toUpperCase()
    : "HR";
  const userEmail = session?.user?.email || "";
  const userAvatar = session?.user?.profile?.avatar || null;
  const userInitials = userName
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase() || "A";
  // Live Timer State persisted in localStorage across route changes
  const [seconds, setSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [timerHydrated, setTimerHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("hrm_header_timer") || "null");
      if (saved && typeof saved.seconds === "number") {
        const extra =
          saved.isRunning && saved.updatedAt
            ? Math.max(0, Math.floor((Date.now() - saved.updatedAt) / 1000))
            : 0;
        setSeconds(saved.seconds + extra);
        setIsRunning(Boolean(saved.isRunning));
      }
    } catch {}
    setTimerHydrated(true);
  }, []);

  useEffect(() => {
    if (!timerHydrated) return;
    try {
      localStorage.setItem(
        "hrm_header_timer",
        JSON.stringify({ seconds, isRunning, updatedAt: Date.now() })
      );
    } catch {}
  }, [seconds, isRunning, timerHydrated]);

  useEffect(() => {
    let interval = null;
    if (isRunning) {
      interval = setInterval(() => {
        setSeconds((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isRunning]);

  const formatTimer = (totalSeconds) => {
    const hrs = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
    const mins = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
    const secs = String(totalSeconds % 60).padStart(2, "0");
    return `${hrs} : ${mins} : ${secs}`;
  };

  return (
    <header className="h-[72px] bg-white border-b border-[#E6E9F0] px-4 sm:px-8 flex items-center justify-between sticky top-0 z-30 select-none">
      {/* Left section: Mobile Menu + Timer Widget */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          className="p-2 -ml-2 text-[#2B3147] hover:bg-[#F3F4F8] rounded-[4px] lg:hidden"
          aria-label="Open navigation menu"
        >
          <Menu size={22} />
        </button>

        {/* Timer Widget */}
        <div className="h-[48px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] flex items-center gap-2.5 shrink-0">
          <span className="text-[18px] sm:text-[20px] font-semibold text-[#1B2030] tabular-nums tracking-normal font-sans whitespace-nowrap">
            {formatTimer(seconds)}
          </span>

          <button
            type="button"
            onClick={() => setIsRunning(!isRunning)}
            className="w-[32px] h-[32px] rounded-full bg-[#6C2BD9] text-white flex items-center justify-center shrink-0 active:scale-[0.94] transition-transform duration-100 cursor-pointer"
            title={isRunning ? "Pause timer" : "Start timer"}
            aria-label={isRunning ? "Pause timer" : "Start timer"}
          >
            {isRunning ? (
              <Pause size={14} fill="white" strokeWidth={0} />
            ) : (
              <Play
                size={12}
                fill="white"
                strokeWidth={0}
                className="translate-x-[1px]"
              />
            )}
          </button>

          {seconds > 0 && !isRunning && (
            <button
              type="button"
              onClick={() => setSeconds(0)}
              className="p-1 text-[#667085] hover:text-[#1B2030] rounded transition-colors cursor-pointer"
              title="Reset timer"
              aria-label="Reset timer"
            >
              <RotateCcw size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Middle section: Global Search (420 x 40) */}
      <div className="hidden md:flex items-center flex-1 max-w-[420px] mx-6">
        <div className="relative w-full">
          <Search
            size={18}
            className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#667085]"
          />
          <input
            type="text"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder="Search..."
            className="w-full h-[40px] pl-10 pr-4 bg-white border border-[#D5DAE5] rounded-[4px] text-[14px] text-[#1B2030] placeholder-[#667085] focus:outline-none focus:border-[#7A2FB0] transition-colors"
          />
        </div>
      </div>

      {/* Right section: Notification Bell + User Profile */}
      <div className="flex items-center gap-4 sm:gap-6">
        {/* Notification Bell */}
        <button
          type="button"
          className="relative p-2 text-[#4F5B93] hover:bg-[#F3F4F8] rounded-[4px] transition-colors"
          aria-label="Notifications"
        >
          <Bell size={20} className="fill-[#4F5B93]" />
          <span className="absolute top-1.5 right-1.5 w-[8px] h-[8px] rounded-full bg-[#EF4444]" />
        </button>

        {/* User Profile Dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            className="flex items-center gap-3 cursor-pointer p-1.5 rounded-[4px] hover:bg-[#F3F4F8] transition-colors"
          >
            {userAvatar ? (
              <img
                src={userAvatar}
                alt={userName}
                className="w-[36px] h-[36px] rounded-full object-cover shrink-0 border border-[#E6E9F0]"
              />
            ) : (
              <div className="w-[36px] h-[36px] rounded-full bg-gradient-to-tr from-[#7A2FB0] to-[#9B51E0] text-white text-[13px] font-semibold flex items-center justify-center shrink-0">
                {userInitials}
              </div>
            )}
            <div className="hidden sm:block text-left leading-tight">
              <div className="text-[14px] font-semibold text-[#1B2030]">
                {userName}
              </div>
              <div className="text-[11px] font-normal text-[#667085]">{userRole}</div>
            </div>
            <ChevronDown
              size={16}
              className={`text-[#667085] shrink-0 transition-transform duration-150 ${
                menuOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-56 bg-white border border-[#E6E9F0] rounded-[6px] shadow-[0_10px_28px_rgba(27,32,48,0.12)] py-1.5 z-50"
            >
              <div className="px-3.5 py-2 border-b border-[#F0F2F6]">
                <div className="text-[13px] font-semibold text-[#1B2030] truncate">
                  {userName}
                </div>
                <div className="text-[11px] text-[#667085] truncate">{userEmail}</div>
              </div>
              <Link
                href="/profile"
                role="menuitem"
                onClick={() => setMenuOpen(false)}
                className="w-full px-3.5 py-2 text-left text-[13px] font-medium text-[#1B2030] hover:bg-[#F7F8FB] flex items-center gap-2 transition-colors"
              >
                <UserIcon size={14} className="text-[#667085]" />
                <span>My Profile & Password</span>
              </Link>
              <button
                type="button"
                role="menuitem"
                onClick={async () => {
                  await signOut({ redirect: false });
                  window.location.assign("/login");
                }}
                className="w-full px-3.5 py-2 text-left text-[13px] font-medium text-[#DC2626] hover:bg-[#FEF2F2] flex items-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut size={14} />
                <span>Sign out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
