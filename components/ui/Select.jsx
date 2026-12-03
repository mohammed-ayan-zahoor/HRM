"use client";

import React, {
  useState,
  useRef,
  useEffect,
  useId,
  useMemo,
  useLayoutEffect,
} from "react";
import { ChevronDown, Check, Search, X as CloseIcon, RotateCw, Plus } from "lucide-react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  useFloating,
  autoUpdate,
  offset,
  flip,
  shift,
  size,
  useClick,
  useDismiss,
  useRole,
  useListNavigation,
  useTypeahead,
  useInteractions,
  FloatingPortal,
  FloatingFocusManager,
} from "@floating-ui/react";
import { cn } from "@/lib/utils";
import { usePortalRoot } from "@/components/ui/PortalRoot";

function StatusDot({ dot }) {
  if (!dot) return null;
  const isHex = typeof dot === "string" && (dot.startsWith("#") || dot.startsWith("rgb"));
  return (
    <span
      aria-hidden="true"
      className={cn("w-2 h-2 rounded-full shrink-0", !isHex && dot)}
      style={isHex ? { backgroundColor: dot } : undefined}
    />
  );
}

export default function Select({
  options = [],
  value,
  onChange,
  placeholder = "Select an option",
  label,
  error,
  disabled = false,
  className,
  buttonClassName,
  name,
  searchable = "auto",
  status = "ready",
  onRetry,
  emptyState,
  footerAction,
  onCreate,
  id: customId,
}) {
  const generatedId = useId();
  const selectId = customId || `select-${generatedId}`;
  const errorId = `${selectId}-error`;
  const shouldReduceMotion = useReducedMotion();
  const portalRoot = usePortalRoot();

  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [activeIndex, setActiveIndex] = useState(null);
  const [isMobile, setIsMobile] = useState(false);

  const listRef = useRef([]);
  const labelsRef = useRef([]);
  const searchInputRef = useRef(null);
  const [pillRect, setPillRect] = useState({ top: 0, height: 0, visible: false });

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 640);
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const showSearch =
    status === "ready" &&
    options.length > 0 &&
    (searchable === true || (searchable === "auto" && options.length > 8));

  const filteredOptions = useMemo(() => {
    if (!showSearch || !search.trim()) return options;
    const q = search.toLowerCase();
    return options.filter(
      (opt) =>
        (opt.label || "").toString().toLowerCase().includes(q) ||
        (opt.subtitle || "").toString().toLowerCase().includes(q)
    );
  }, [options, search, showSearch]);

  const selectedIndex = useMemo(
    () => filteredOptions.findIndex((opt) => opt.value === value),
    [filteredOptions, value]
  );

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value),
    [options, value]
  );

  labelsRef.current = filteredOptions.map((opt) =>
    opt.disabled ? null : String(opt.label || "")
  );

  const { refs, floatingStyles, context, placement } = useFloating({
    open: isOpen,
    onOpenChange: (nextOpen) => {
      if (disabled && nextOpen) return;
      setIsOpen(nextOpen);
      if (!nextOpen) {
        setSearch("");
        setActiveIndex(null);
      } else {
        setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
      }
    },
    placement: "bottom-start",
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(6),
      flip({ padding: 8 }),
      shift({ padding: 8 }),
      size({
        padding: 8,
        apply({ rects, elements, availableHeight }) {
          Object.assign(elements.floating.style, {
            minWidth: `${Math.max(rects.reference.width, 200)}px`,
            maxWidth: `${Math.max(rects.reference.width, 320)}px`,
            maxHeight: `${Math.min(Math.max(availableHeight, 180), 340)}px`,
          });
        },
      }),
    ],
  });

  const click = useClick(context, { event: "mousedown" });
  const dismiss = useDismiss(context, {
    escapeKey: true,
    outsidePress: true,
    bubbles: { escapeKey: false },
  });
  const role = useRole(context, { role: "listbox" });
  const listNav = useListNavigation(context, {
    listRef,
    activeIndex,
    selectedIndex,
    onNavigate: setActiveIndex,
    loop: true,
    virtual: showSearch,
  });
  const typeahead = useTypeahead(context, {
    listRef: labelsRef,
    activeIndex,
    selectedIndex,
    enabled: !showSearch && status === "ready" && options.length > 0,
    onMatch: (index) => {
      if (isOpen) {
        setActiveIndex(index);
      } else if (filteredOptions[index] && !filteredOptions[index].disabled) {
        onChange?.(filteredOptions[index].value);
      }
    },
  });

  const { getReferenceProps, getFloatingProps, getItemProps } = useInteractions([
    click,
    dismiss,
    role,
    listNav,
    typeahead,
  ]);

  useEffect(() => {
    if (isOpen && showSearch) {
      const id = requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
      return () => cancelAnimationFrame(id);
    }
  }, [isOpen, showSearch]);

  useLayoutEffect(() => {
    if (!isOpen || status !== "ready" || activeIndex === null || activeIndex < 0) {
      setPillRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const el = listRef.current[activeIndex];
    if (!el) {
      setPillRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    setPillRect({
      top: el.offsetTop,
      height: el.offsetHeight,
      visible: true,
    });
  }, [isOpen, status, activeIndex, filteredOptions.length]);

  const handleSelect = (option) => {
    if (!option || option.disabled) return;
    setIsOpen(false);
    setSearch("");
    setActiveIndex(null);
    onChange?.(option.value);
  };

  const handleContainerKeyDown = (e) => {
    if (e.key === "Escape" && isOpen) {
      e.stopPropagation();
      setIsOpen(false);
    }
  };

  const isFlippedTop = placement.startsWith("top");
  const motionTransition = shouldReduceMotion
    ? { duration: 0 }
    : { duration: 0.09, ease: [0.2, 0, 0, 1] };

  const runActionAndClose = (fn) => {
    setIsOpen(false);
    setSearch("");
    setActiveIndex(null);
    fn?.();
  };

  const menuBody = () => {
    // 1. Loading skeleton state
    if (status === "loading") {
      return (
        <div role="status" className="p-3 space-y-2">
          <span className="sr-only">Loading options</span>
          <div className="h-7 rounded-[4px] bg-[#F3F4F8] animate-pulse" />
          <div className="h-7 rounded-[4px] bg-[#F3F4F8] animate-pulse w-4/5" />
          <div className="h-7 rounded-[4px] bg-[#F3F4F8] animate-pulse w-3/5" />
        </div>
      );
    }

    // 2. Error state with Retry button
    if (status === "error") {
      return (
        <div role="status" className="p-4 text-center space-y-2.5">
          <div className="text-[13px] font-medium text-[#1B2030]">
            {emptyState?.errorTitle || "Couldn't load options"}
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={() => onRetry()}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.stopPropagation();
              }}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 h-[32px] px-3 rounded-[4px] border border-[#D5DAE5] bg-white hover:bg-[#F7F8FB] text-[12px] font-medium text-[#1B2030] cursor-pointer",
                isMobile && "w-full h-[38px]"
              )}
            >
              <RotateCw size={13} />
              <span>Retry</span>
            </button>
          )}
        </div>
      );
    }

    // 3. Ready with 0 source options -> EmptyState + CTA (outside listbox)
    if (options.length === 0) {
      return (
        <div role="status" className="p-4 text-center space-y-2.5">
          <div className="text-[13px] font-semibold text-[#1B2030]">
            {emptyState?.title || "No options available"}
          </div>
          {emptyState?.hint && (
            <p className="text-[11px] text-[#667085] leading-relaxed">
              {emptyState.hint}
            </p>
          )}
          {emptyState?.actionLabel && emptyState?.onAction && (
            <button
              type="button"
              onClick={() => runActionAndClose(emptyState.onAction)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.stopPropagation();
                  runActionAndClose(emptyState.onAction);
                }
              }}
              className={cn(
                "inline-flex items-center justify-center gap-1.5 h-[34px] px-3.5 rounded-[4px] bg-[#7A2FB0] hover:bg-[#682498] text-white text-[12px] font-semibold transition-colors cursor-pointer",
                isMobile && "w-full h-[40px]"
              )}
            >
              <span>{emptyState.actionLabel}</span>
            </button>
          )}
        </div>
      );
    }

    // 4. Ready with options
    return (
      <>
        {showSearch && (
          <div className="px-3 py-2 border-b border-[#E6E9F0] bg-[#F7F8FB] flex items-center gap-2 shrink-0">
            <Search size={14} className="text-[#667085] shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              placeholder="Search options..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  const next =
                    e.key === "ArrowDown"
                      ? Math.min((activeIndex ?? -1) + 1, filteredOptions.length - 1)
                      : Math.max((activeIndex ?? 1) - 1, 0);
                  setActiveIndex(next);
                  listRef.current[next]?.scrollIntoView({ block: "nearest" });
                } else if (e.key === "Enter" && activeIndex !== null && filteredOptions[activeIndex]) {
                  e.preventDefault();
                  handleSelect(filteredOptions[activeIndex]);
                } else if (e.key === "Escape") {
                  e.stopPropagation();
                  setIsOpen(false);
                }
              }}
              onClick={(e) => e.stopPropagation()}
              className="w-full bg-transparent border-none outline-none text-[16px] sm:text-[13px] text-[#1B2030] placeholder-[#667085]"
            />
            {search && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSearch("");
                  searchInputRef.current?.focus();
                }}
                className="text-[#667085] hover:text-[#1B2030] p-0.5 rounded"
                aria-label="Clear search"
              >
                <CloseIcon size={14} />
              </button>
            )}
          </div>
        )}

        {filteredOptions.length > 0 ? (
          <ul
            role="listbox"
            className={cn(
              "relative p-1.5 overflow-y-auto flex-1",
              isMobile ? "max-h-[calc(70dvh-110px)]" : "max-h-[240px]"
            )}
          >
            {pillRect.visible && (
              <div
                aria-hidden="true"
                className={cn(
                  "absolute top-0 left-1.5 right-1.5 rounded-[4px] bg-[#EDE3F8]/70 pointer-events-none z-0",
                  !shouldReduceMotion && "transition-[transform,height,opacity] duration-100 ease-out"
                )}
                style={{
                  transform: `translateY(${pillRect.top}px)`,
                  height: `${pillRect.height}px`,
                }}
              />
            )}

            {filteredOptions.map((option, index) => {
              const isSelected = option.value === value;
              const isActive = activeIndex === index;
              return (
                <li
                  key={`${String(option.value)}-${index}`}
                  ref={(node) => {
                    listRef.current[index] = node;
                  }}
                  role="option"
                  aria-selected={isSelected}
                  aria-disabled={option.disabled || undefined}
                  tabIndex={isActive ? 0 : -1}
                  {...getItemProps({
                    onClick: () => handleSelect(option),
                    onKeyDown: (e) => {
                      if (e.key === "Enter" || (!showSearch && e.key === " ")) {
                        e.preventDefault();
                        handleSelect(option);
                      }
                    },
                    onMouseEnter: () => !option.disabled && setActiveIndex(index),
                  })}
                  className={cn(
                    "relative z-10 w-full px-3 py-2 text-[13px] rounded-[4px] text-left flex items-center justify-between gap-2.5 select-none cursor-pointer outline-none",
                    option.disabled
                      ? "text-[#98A2B3] font-semibold text-[11px] uppercase tracking-wider cursor-default py-1.5"
                      : isSelected
                      ? "text-[#7A2FB0] font-semibold"
                      : "text-[#1B2030] font-normal"
                  )}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <StatusDot dot={option.dot} />
                    {option.icon && <span className="shrink-0">{option.icon}</span>}
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{option.label}</div>
                      {option.subtitle && (
                        <div className="text-[11px] text-[#667085] truncate">
                          {option.subtitle}
                        </div>
                      )}
                    </div>
                  </div>
                  {isSelected && !option.disabled && (
                    <motion.span
                      initial={shouldReduceMotion ? false : { scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={motionTransition}
                      className="shrink-0 text-[#7A2FB0]"
                    >
                      <Check size={14} strokeWidth={2.5} />
                    </motion.span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <div role="status" className="p-4 text-center space-y-2.5">
            <div className="text-[13px] text-[#667085]">No matching options</div>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setActiveIndex(0);
                  searchInputRef.current?.focus();
                }}
                className={cn(
                  "h-[30px] px-3 rounded-[4px] border border-[#D5DAE5] bg-white hover:bg-[#F7F8FB] text-[12px] font-medium text-[#1B2030] cursor-pointer",
                  isMobile && "w-full h-[38px]"
                )}
              >
                Clear search
              </button>
              {onCreate && search.trim() && (
                <button
                  type="button"
                  onClick={() => runActionAndClose(() => onCreate(search.trim()))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      e.stopPropagation();
                      runActionAndClose(() => onCreate(search.trim()));
                    }
                  }}
                  className={cn(
                    "inline-flex items-center justify-center gap-1 h-[30px] px-3 rounded-[4px] bg-[#7A2FB0] hover:bg-[#682498] text-white text-[12px] font-semibold cursor-pointer",
                    isMobile && "w-full h-[38px]"
                  )}
                >
                  <Plus size={13} />
                  <span>Create &ldquo;{search.trim()}&rdquo;</span>
                </button>
              )}
            </div>
          </div>
        )}

        {footerAction?.label && footerAction?.onAction && (
          <div className="px-2.5 py-2 border-t border-[#E6E9F0] bg-[#F7F8FB]/70 shrink-0">
            <button
              type="button"
              onClick={() => runActionAndClose(footerAction.onAction)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.stopPropagation();
                  runActionAndClose(footerAction.onAction);
                }
              }}
              className={cn(
                "w-full text-left px-2 py-1 rounded-[4px] text-[12px] font-medium text-[#7A2FB0] hover:bg-[#EDE3F8]/60 transition-colors cursor-pointer",
                isMobile && "text-center py-2"
              )}
            >
              {footerAction.label}
            </button>
          </div>
        )}
      </>
    );
  };

  return (
    <div
      className={cn("w-full space-y-1", className)}
      onKeyDown={handleContainerKeyDown}
    >
      {label && (
        <label
          htmlFor={selectId}
          className="block text-[12px] font-medium text-[#566077]"
        >
          {label}
        </label>
      )}

      {name && <input type="hidden" name={name} value={value ?? ""} />}

      <div className="relative">
        <button
          id={selectId}
          ref={refs.setReference}
          type="button"
          disabled={disabled}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? errorId : undefined}
          {...getReferenceProps()}
          className={cn(
            "w-full h-[40px] px-3 bg-white border border-[#D5DAE5] rounded-[4px] outline-none text-left flex items-center justify-between gap-2 text-[13px] text-[#1B2030] cursor-pointer",
            !shouldReduceMotion &&
              "transition-[border-color,box-shadow,transform] duration-150 ease-out active:scale-[0.985]",
            isOpen && "border-[#7A2FB0] ring-[3px] ring-[#EDE3F8]",
            !isOpen && "focus-visible:border-[#7A2FB0] focus-visible:ring-[3px] focus-visible:ring-[#EDE3F8]",
            error && "border-[#EF4444] ring-[3px] ring-[#EF4444]/15",
            disabled && "opacity-50 cursor-not-allowed active:scale-100 bg-[#F7F8FB]",
            buttonClassName
          )}
        >
          <span className="flex items-center gap-2 min-w-0 flex-1">
            {selectedOption && <StatusDot dot={selectedOption.dot} />}
            {selectedOption?.icon && (
              <span className="shrink-0">{selectedOption.icon}</span>
            )}
            <span
              className={cn(
                "truncate block",
                !selectedOption && "text-[#667085]"
              )}
            >
              {selectedOption ? selectedOption.label : placeholder}
            </span>
          </span>
          <ChevronDown
            size={15}
            className={cn(
              "text-[#667085] shrink-0",
              !shouldReduceMotion && "transition-transform duration-100 ease-out",
              isOpen && "rotate-180 text-[#7A2FB0]"
            )}
          />
        </button>

        <FloatingPortal root={portalRoot}>
          <AnimatePresence>
            {isOpen &&
              (isMobile ? (
                <div
                  className="fixed inset-0 z-[10000] flex items-end justify-center"
                  onKeyDown={handleContainerKeyDown}
                >
                  <motion.div
                    initial={shouldReduceMotion ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={shouldReduceMotion ? { duration: 0 } : { duration: 0.16 }}
                    className="fixed inset-0 bg-black/40"
                    onClick={() => setIsOpen(false)}
                  />
                  <FloatingFocusManager context={context} modal={true} returnFocus={true}>
                    <motion.div
                      ref={refs.setFloating}
                      {...getFloatingProps({ onKeyDown: handleContainerKeyDown })}
                      initial={shouldReduceMotion ? false : { y: "100%" }}
                      animate={{ y: 0 }}
                      exit={{ y: "100%" }}
                      transition={motionTransition}
                      className="relative z-10 w-full max-h-[70dvh] bg-white rounded-t-[12px] border-t border-[#E6E9F0] shadow-[0_-8px_24px_rgba(27,32,48,0.16)] flex flex-col overflow-hidden pb-safe"
                    >
                      <div className="px-4 py-3 border-b border-[#E6E9F0] flex items-center justify-between">
                        <span className="text-[14px] font-semibold text-[#1B2030]">
                          {label || placeholder}
                        </span>
                        <button
                          type="button"
                          onClick={() => setIsOpen(false)}
                          className="p-1 text-[#667085] hover:text-[#1B2030] rounded-[4px]"
                          aria-label="Close"
                        >
                          <CloseIcon size={18} />
                        </button>
                      </div>
                      {menuBody()}
                    </motion.div>
                  </FloatingFocusManager>
                </div>
              ) : (
                <FloatingFocusManager context={context} modal={false} returnFocus={true}>
                  <div
                    ref={refs.setFloating}
                    style={floatingStyles}
                    {...getFloatingProps({ onKeyDown: handleContainerKeyDown })}
                    className="z-[10000] outline-none"
                  >
                    <motion.div
                      initial={
                        shouldReduceMotion
                          ? false
                          : { opacity: 0, scale: 0.98, y: isFlippedTop ? 4 : -4 }
                      }
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={
                        shouldReduceMotion
                          ? { opacity: 0 }
                          : { opacity: 0, scale: 0.98, y: isFlippedTop ? 3 : -3, transition: { duration: 0.06, ease: "easeOut" } }
                      }
                      transition={motionTransition}
                      style={{
                        transformOrigin: isFlippedTop ? "bottom center" : "top center",
                      }}
                      className="bg-white border border-[#E6E9F0] rounded-[6px] shadow-[0_10px_28px_rgba(27,32,48,0.12)] overflow-hidden flex flex-col"
                    >
                      {menuBody()}
                    </motion.div>
                  </div>
                </FloatingFocusManager>
              ))}
          </AnimatePresence>
        </FloatingPortal>
      </div>

      {error && (
        <p id={errorId} className="text-[11px] text-[#EF4444] font-medium mt-1">
          {error}
        </p>
      )}
    </div>
  );
}
