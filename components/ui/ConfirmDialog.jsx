"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, HelpCircle } from "lucide-react";
import Spinner from "@/components/shared/Spinner";

export default function ConfirmDialog({
    isOpen,
    title,
    message,
    onConfirm,
    onCancel,
    type = "danger",
    confirmText,
    loading = false,
}) {
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
        return () => setMounted(false);
    }, []);

    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = "hidden";
        } else {
            document.body.style.overflow = "unset";
        }

        const handleEscape = (e) => {
            if (e.key === "Escape" && onCancel) onCancel();
        };

        if (isOpen) {
            window.addEventListener("keydown", handleEscape);
        }

        return () => {
            document.body.style.overflow = "unset";
            window.removeEventListener("keydown", handleEscape);
        };
    }, [isOpen, onCancel]);

    if (!mounted || !isOpen) return null;

    return createPortal(
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4 animate-in fade-in duration-200">
            {/* Light, clear backdrop without heavy blur */}
            <div
                className="absolute inset-0 bg-slate-900/15 transition-opacity"
                onClick={onCancel}
            />

            <div
                className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden transform animate-in zoom-in-95 duration-200 relative z-10 border border-slate-100"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby="confirm-title"
                aria-describedby="confirm-desc"
            >
                <div className="p-6">
                    <div className="flex items-start gap-4">
                        <div className={`p-3 rounded-full flex-shrink-0 ${type === 'danger' ? 'bg-red-50 text-red-600' : 'bg-[#EDE3F8] text-[#7A2FB0]'}`}>
                            {type === 'danger' ? <AlertTriangle size={24} /> : <HelpCircle size={24} />}
                        </div>
                        <div className="flex-1">
                            <h3 id="confirm-title" className="text-lg font-bold text-[#1B2030] mb-2">
                                {title || "Please Confirm"}
                            </h3>
                            <p id="confirm-desc" className="text-[#667085] text-sm leading-relaxed">
                                {message || "Are you sure you want to proceed with this action?"}
                            </p>
                        </div>
                    </div>
                </div>

                <div className="bg-[#F7F8FB] p-4 flex justify-end gap-3 border-t border-[#E6E9F0]">
                    <button
                        type="button"
                        disabled={loading}
                        onClick={onCancel}
                        className="px-4 py-2 bg-white border border-[#D5DAE5] text-[#4F586D] rounded-[4px] text-sm font-semibold hover:bg-[#F3F4F8] transition-colors cursor-pointer disabled:opacity-50"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        disabled={loading}
                        onClick={onConfirm}
                        className={`inline-flex items-center justify-center gap-2 px-4 py-2 text-white rounded-[4px] text-sm font-semibold transition-colors cursor-pointer disabled:opacity-70
                ${type === 'danger'
                                ? 'bg-[#EF4444] hover:bg-[#DC2626]'
                                : 'bg-[#7A2FB0] hover:bg-[#682498]'
                            }`}
                        autoFocus
                    >
                        {loading && <Spinner size="xs" className="text-white" />}
                        <span>{loading ? "Processing..." : (confirmText ? confirmText : (type === 'danger' ? 'Confirm Delete' : 'Confirm'))}</span>
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
}
