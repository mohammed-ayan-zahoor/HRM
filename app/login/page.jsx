"use client";

import React, { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Lock, Mail, ArrowRight, AlertCircle, CheckCircle2 } from "lucide-react";

export default function LoginPage() {
    const router = useRouter();
    const isDev = process.env.NODE_ENV === "development";
    const [email, setEmail] = useState(isDev ? "admin@hrm.local" : "");
    const [password, setPassword] = useState(isDev ? "admin123" : "");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleLogin = async (e) => {
        e.preventDefault();
        setError("");
        setLoading(true);

        try {
            const res = await signIn("credentials", {
                redirect: false,
                email,
                password,
            });

            if (res?.error) {
                setError(
                    res.error === "CredentialsSignin"
                        ? "Invalid email or password."
                        : res.error || "Invalid credentials. Please try again."
                );
                setLoading(false);
            } else {
                router.push("/");
                router.refresh();
            }
        } catch (err) {
            setError("An unexpected error occurred. Please try again.");
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#F7F8FB] flex flex-col justify-center items-center p-4">
            <div className="w-full max-w-[420px]">
                {/* Brand Logo & Header */}
                <div className="flex flex-col items-center mb-8">
                    <div className="w-12 h-12 rounded-[8px] bg-gradient-to-tr from-[#9B51E0] to-[#FD6D8E] flex items-center justify-center shadow-[0_4px_12px_rgba(155,81,224,0.3)] mb-3">
                        <span className="text-white font-extrabold text-2xl tracking-tighter">V</span>
                    </div>
                    <h1 className="text-[22px] font-bold text-[#1E2238] tracking-tight">
                        Sign In to HRM
                    </h1>
                    <p className="text-[13px] text-[#7E84A3] mt-1">
                        Attendance, Payroll & Human Resource Management
                    </p>
                </div>

                {/* Login Card */}
                <div className="bg-white rounded-[6px] border border-[#E3E5EA] p-8 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
                    {error && (
                        <div className="mb-5 p-3 rounded-[4px] bg-[#FD6D8E]/10 border border-[#FD6D8E]/30 flex items-center gap-2.5 text-[#E02D58] text-[13px]">
                            <AlertCircle className="w-4 h-4 shrink-0" />
                            <span>{error}</span>
                        </div>
                    )}

                    <form onSubmit={handleLogin} className="space-y-4">
                        <div>
                            <label htmlFor="login-email" className="block text-[12px] font-semibold text-[#4F586D] uppercase tracking-wider mb-1.5">
                                Email Address
                            </label>
                            <div className="relative">
                                <Mail className="w-4 h-4 text-[#7E84A3] absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    id="login-email"
                                    type="email"
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="admin@hrm.local"
                                    className="w-full h-[40px] pl-9 pr-3 text-[13px] text-[#1E2238] rounded-[4px] border border-[#E3E5EA] focus:outline-none focus:border-[#9B51E0] focus:ring-1 focus:ring-[#9B51E0] transition-colors"
                                />
                            </div>
                        </div>

                        <div>
                            <label htmlFor="login-password" className="block text-[12px] font-semibold text-[#4F586D] uppercase tracking-wider mb-1.5">
                                Password
                            </label>
                            <div className="relative">
                                <Lock className="w-4 h-4 text-[#7E84A3] absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    id="login-password"
                                    type="password"
                                    required
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="••••••••"
                                    className="w-full h-[40px] pl-9 pr-3 text-[13px] text-[#1E2238] rounded-[4px] border border-[#E3E5EA] focus:outline-none focus:border-[#9B51E0] focus:ring-1 focus:ring-[#9B51E0] transition-colors"
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full h-[42px] mt-2 rounded-[6px] bg-gradient-to-r from-[#9B51E0] to-[#FD6D8E] hover:opacity-95 active:scale-[0.99] text-white text-[13px] font-medium flex items-center justify-center gap-2 transition-all disabled:opacity-50"
                        >
                            {loading ? (
                                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            ) : (
                                <>
                                    <span>Sign In</span>
                                    <ArrowRight className="w-4 h-4" />
                                </>
                            )}
                        </button>
                    </form>

                    {/* Pre-filled credentials notice (dev only) */}
                    {isDev && (
                        <div className="mt-6 pt-5 border-t border-[#F0F2F6] flex items-center justify-between text-[11px] text-[#7E84A3]">
                            <span>Seeded Default Admin:</span>
                            <code className="bg-[#F7F8FB] px-1.5 py-0.5 rounded text-[#4F586D] border border-[#E3E5EA]">
                                admin@hrm.local / admin123
                            </code>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
