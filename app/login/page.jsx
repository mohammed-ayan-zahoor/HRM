"use client";

import React, { useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import PixelBlast from "@/components/ui/PixelBlast";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [formError, setFormError] = useState("");
  const [forgotNotice, setForgotNotice] = useState(false);
  const [loading, setLoading] = useState(false);

  const validateEmail = (val) => {
    const trimmed = val.trim();
    if (!trimmed) return "Enter your work email";
    if (!/^\S+@\S+\.\S+$/.test(trimmed)) return "Enter a valid work email";
    return "";
  };

  const validatePassword = (val) => {
    if (!val) return "Enter your password";
    return "";
  };

  const handleCapsCheck = (e) => {
    if (typeof e.getModifierState === "function") {
      setCapsLockOn(e.getModifierState("CapsLock"));
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (loading) return;

    const eErr = validateEmail(email);
    const pErr = validatePassword(password);
    setEmailError(eErr);
    setPasswordError(pErr);
    setFormError("");
    if (eErr || pErr) return;

    setLoading(true);
    try {
      const res = await signIn("credentials", {
        redirect: false,
        email: email.trim(),
        password,
      });

      if (res?.error) {
        setFormError(
          res.error === "CredentialsSignin"
            ? "Incorrect email or password"
            : res.error || "Incorrect email or password"
        );
        setLoading(false);
      } else {
        router.push("/");
        router.refresh();
      }
    } catch {
      setFormError("Unable to sign in right now. Please try again.");
      setLoading(false);
    }
  };

  const emailActive = emailFocused || email.length > 0;
  const passwordActive = passwordFocused || password.length > 0;

  return (
    <main className="login-page relative min-h-screen bg-[#FFFFFF] flex flex-col items-center justify-center px-6 py-12 overflow-hidden">
      {/* Interactive PixelBlast Background in Valueans Brand Violet */}
      <div className="login-dots fixed inset-0 z-0 pointer-events-none opacity-40" aria-hidden="true">
        <PixelBlast
          variant="square"
          pixelSize={3}
          pixelSizeJitter={0.35}
          color="#E4D9F4"
          accentColor="#B99CE4"
          patternScale={2}
          patternDensity={0.65}
          softness={0.6}
          glow={0.25}
          twinkle={0.25}
          drift={0.2}
          hoverEffect="reveal"
          enableRipples
          edgeFade={0.35}
          lightMode={true}
          transparent={true}
        />
      </div>

      <div className="relative z-10 w-full max-w-[320px]">
        {/* 1. Centered unboxed logo lockup */}
        <div className="flex items-center justify-center gap-3">
          <svg
            width="44"
            height="44"
            viewBox="0 0 36 36"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="shrink-0"
          >
            <polygon points="4,6 18,32 32,6 24,6 18,20 12,6" fill="#9359D5" />
          </svg>
          <span className="text-[28px] font-semibold tracking-[-0.02em] text-[#1B2030] leading-none">
            valueans
          </span>
        </div>

        {/* 2. Form: 88px below logo */}
        <form onSubmit={handleLogin} noValidate className="mt-[88px]">
          {/* Work email field */}
          <div className="relative">
            <div className="relative flex items-end min-h-[48px] pt-4 pb-2">
              <label
                htmlFor="login-email"
                className={`login-label pointer-events-none absolute left-0 origin-left transition-all duration-200 ease-[cubic-bezier(0.2,0,0,1)] ${
                  emailActive
                    ? `top-0 text-[12px] leading-[1.25] tracking-[0.01em] ${
                        emailError
                          ? "text-[#B3382F] font-semibold"
                          : emailFocused
                          ? "text-[#6B3FB5] font-semibold"
                          : "text-[#52525B] font-medium"
                      }`
                    : "top-[18px] text-[16px] leading-[1.25] tracking-[0.01em] text-[#52525B] font-medium"
                }`}
              >
                Work email
              </label>
              <input
                id="login-email"
                type="email"
                autoFocus
                autoComplete="username"
                aria-invalid={Boolean(emailError)}
                aria-describedby={emailError ? "login-email-error" : undefined}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError(validateEmail(e.target.value));
                  if (formError) setFormError("");
                }}
                onFocus={() => setEmailFocused(true)}
                onBlur={() => {
                  setEmailFocused(false);
                  setEmailError(validateEmail(email));
                }}
                className="login-input w-full bg-transparent text-[16px] font-normal leading-[1.25] text-[#3D3D46] transition-colors duration-200"
              />
            </div>
            {/* 1px rest underline + 2px animated accent/error line */}
            <div className="relative h-[2px] w-full">
              <div
                className={`login-rest-line absolute inset-x-0 bottom-0 h-[1px] ${
                  emailError ? "bg-[#B3382F] h-[2px]" : "bg-[#E8E8E8]"
                }`}
              />
              {!emailError && (
                <div
                  className={`login-focus-line absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#8A5DCD] origin-left transition-transform duration-300 ease-[cubic-bezier(0.2,0,0,1)] ${
                    emailFocused ? "scale-x-100" : "scale-x-0"
                  }`}
                />
              )}
            </div>
            <div aria-live="polite" className="min-h-[18px] mt-1">
              {emailError && (
                <p id="login-email-error" className="text-[12px] leading-[1.25] tracking-[0.01em] text-[#B3382F]">
                  {emailError}
                </p>
              )}
            </div>
          </div>

          {/* Password field: 48px rhythm from previous underline */}
          <div className="relative mt-[30px]">
            <div className="relative flex items-end min-h-[48px] pt-4 pb-2">
              <label
                htmlFor="login-password"
                className={`login-label pointer-events-none absolute left-0 origin-left transition-all duration-200 ease-[cubic-bezier(0.2,0,0,1)] ${
                  passwordActive
                    ? `top-0 text-[12px] leading-[1.25] tracking-[0.01em] ${
                        passwordError
                          ? "text-[#B3382F] font-semibold"
                          : passwordFocused
                          ? "text-[#6B3FB5] font-semibold"
                          : "text-[#52525B] font-medium"
                      }`
                    : "top-[18px] text-[16px] leading-[1.25] tracking-[0.01em] text-[#52525B] font-medium"
                }`}
              >
                Password
              </label>
              <input
                id="login-password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                aria-invalid={Boolean(passwordError)}
                aria-describedby={passwordError ? "login-password-error" : undefined}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (passwordError) setPasswordError(validatePassword(e.target.value));
                  if (formError) setFormError("");
                }}
                onKeyUp={handleCapsCheck}
                onKeyDown={handleCapsCheck}
                onFocus={() => setPasswordFocused(true)}
                onBlur={() => {
                  setPasswordFocused(false);
                  setCapsLockOn(false);
                  setPasswordError(validatePassword(password));
                }}
                className="login-input w-full pr-11 bg-transparent text-[16px] font-normal leading-[1.25] text-[#3D3D46] transition-colors duration-200"
              />
              <button
                type="button"
                aria-pressed={showPassword}
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-0 bottom-0 min-w-[44px] min-h-[44px] flex items-center justify-end text-[#52525B] hover:text-[#6B3FB5] transition-colors cursor-pointer focus:outline-none"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {/* 1px rest underline + 2px animated accent/error line */}
            <div className="relative h-[2px] w-full">
              <div
                className={`login-rest-line absolute inset-x-0 bottom-0 h-[1px] ${
                  passwordError ? "bg-[#B3382F] h-[2px]" : "bg-[#E8E8E8]"
                }`}
              />
              {!passwordError && (
                <div
                  className={`login-focus-line absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#8A5DCD] origin-left transition-transform duration-300 ease-[cubic-bezier(0.2,0,0,1)] ${
                    passwordFocused ? "scale-x-100" : "scale-x-0"
                  }`}
                />
              )}
            </div>
            <div aria-live="polite" className="min-h-[18px] mt-1 space-y-0.5">
              {passwordError && (
                <p id="login-password-error" className="text-[12px] leading-[1.25] tracking-[0.01em] text-[#B3382F]">
                  {passwordError}
                </p>
              )}
              {!passwordError && capsLockOn && (
                <p className="text-[12px] leading-[1.25] tracking-[0.01em] text-[#6E6E6E]">
                  Caps Lock is on
                </p>
              )}
            </div>
          </div>

          {/* 3. Helper link: left-aligned under password field */}
          <div className="mt-1">
            <button
              type="button"
              onClick={() => setForgotNotice((v) => !v)}
              className="login-helper inline-flex items-center min-h-[44px] -ml-1 px-1 text-[12px] font-medium leading-[1.25] tracking-[0.01em] text-[#52525B] hover:text-[#6B3FB5] transition-colors cursor-pointer focus:outline-none"
            >
              Forgot password?
            </button>
            {forgotNotice && (
              <p className="text-[12px] leading-[1.35] tracking-[0.01em] text-[#6E6E6E] -mt-2 mb-2">
                Contact your HR administrator to reset your password.
              </p>
            )}
          </div>

          {/* Server auth error */}
          <div aria-live="polite" className="min-h-[20px]">
            {formError && (
              <p className="text-[12px] leading-[1.25] tracking-[0.01em] text-[#B3382F]">
                {formError}
              </p>
            )}
          </div>

          {/* 4. Primary button: centered, 180px wide (~57% of 320px), 52px tall, 18px radius, flat brand violet */}
          <div className="mt-[28px] flex justify-center">
            <button
              type="submit"
              disabled={loading}
              className="login-btn w-[180px] h-[52px] rounded-[18px] bg-[#9359D5] hover:bg-[#864AC9] active:bg-[#7D40C0] active:scale-[0.97] transition-[transform,background-color] duration-100 ease-out text-[#FFFFFF] text-[18px] font-semibold leading-[1.25] tracking-[0.01em] flex items-center justify-center cursor-pointer disabled:opacity-80 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9359D5] focus-visible:ring-offset-2"
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin login-spinner" aria-hidden="true" />
                  <span className="sr-only login-reduced-text">Signing in…</span>
                </>
              ) : (
                "Sign in"
              )}
            </button>
          </div>
        </form>
      </div>

      <style jsx>{`
        .login-dots {
          -webkit-mask-image: radial-gradient(
            ellipse 420px 460px at 50% 50%,
            rgba(0, 0, 0, 0.08) 0 55%,
            #000 100%
          );
          mask-image: radial-gradient(
            ellipse 420px 460px at 50% 50%,
            rgba(0, 0, 0, 0.08) 0 55%,
            #000 100%
          );
          pointer-events: none;
        }
        .login-input:focus,
        .login-input:focus-visible {
          outline: none !important;
          box-shadow: none !important;
          caret-color: #8a5dcd;
        }
        @media (prefers-reduced-motion: reduce) {
          .login-label,
          .login-focus-line,
          .login-btn {
            transition-duration: 120ms !important;
            transition-property: color, opacity, background-color !important;
            transform: none !important;
          }
          .login-spinner {
            display: none;
          }
          .login-reduced-text {
            position: static !important;
            width: auto !important;
            height: auto !important;
            clip: auto !important;
            margin: 0 !important;
            overflow: visible !important;
            font-size: 16px;
          }
        }
        @media (prefers-contrast: more) {
          .login-dots {
            display: none !important;
          }
          .login-rest-line {
            background-color: #8a8a8a !important;
          }
          .login-label,
          .login-helper {
            color: #3d3d46 !important;
          }
        }
      `}</style>
    </main>
  );
}
