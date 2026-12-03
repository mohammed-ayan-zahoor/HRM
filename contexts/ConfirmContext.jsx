"use client";

import { createContext, useContext, useState, useRef, useCallback } from "react";
import ConfirmDialog from "@/components/ui/ConfirmDialog";

const ConfirmContext = createContext(null);

export function ConfirmProvider({ children }) {
    const [config, setConfig] = useState({
        isOpen: false,
        title: "",
        message: "",
        type: "danger",
        confirmText: "",
        loading: false,
    });
    const resolver = useRef(null);
    const onConfirmActionRef = useRef(null);

    const confirm = useCallback(({ title, message, type = "danger", confirmText = "", onConfirm }) => {
        onConfirmActionRef.current = onConfirm || null;
        setConfig({ isOpen: true, title, message, type, confirmText, loading: false });
        return new Promise((resolve) => {
            resolver.current = resolve;
        });
    }, []);

    const handleConfirm = useCallback(async () => {
        if (onConfirmActionRef.current) {
            setConfig((prev) => ({ ...prev, loading: true }));
            try {
                await onConfirmActionRef.current();
                if (resolver.current) resolver.current(true);
                setConfig((prev) => ({ ...prev, isOpen: false, loading: false }));
            } catch (err) {
                setConfig((prev) => ({ ...prev, loading: false }));
            }
            return;
        }
        if (resolver.current) resolver.current(true);
        setConfig((prev) => ({ ...prev, isOpen: false, loading: false }));
    }, []);

    const handleCancel = useCallback(() => {
        setConfig((prev) => {
            if (prev.loading) return prev;
            if (resolver.current) resolver.current(false);
            return { ...prev, isOpen: false };
        });
    }, []);

    return (
        <ConfirmContext.Provider value={confirm}>
            {children}
            <ConfirmDialog
                isOpen={config.isOpen}
                title={config.title}
                message={config.message}
                type={config.type}
                confirmText={config.confirmText}
                loading={config.loading}
                onConfirm={handleConfirm}
                onCancel={handleCancel}
            />
        </ConfirmContext.Provider>
    );
}

export const useConfirm = () => {
    const context = useContext(ConfirmContext);
    return context || (async () => true);
};
