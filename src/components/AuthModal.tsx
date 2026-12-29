"use client";

import React, { useState } from "react";
import {
  X,
  Mail,
  Lock,
  User as UserIcon,
  Eye,
  EyeOff,
  Loader2,
  ExternalLink,
  ArrowLeft,
  CheckCircle2,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";

type ModalView = "signin" | "signup" | "forgot";

export function AuthModal() {
  const {
    authModalOpen,
    authModalMode,
    closeAuthModal,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    resetPassword,
  } = useAuth();

  if (!authModalOpen) return null;

  return (
    <AuthModalInner
      key={authModalMode}
      initialView={authModalMode}
      onClose={closeAuthModal}
      signInWithEmail={signInWithEmail}
      signUpWithEmail={signUpWithEmail}
      signInWithGoogle={signInWithGoogle}
      resetPassword={resetPassword}
    />
  );
}

interface AuthModalInnerProps {
  initialView: "signin" | "signup";
  onClose: () => void;
  signInWithEmail: ReturnType<typeof useAuth>["signInWithEmail"];
  signUpWithEmail: ReturnType<typeof useAuth>["signUpWithEmail"];
  signInWithGoogle: ReturnType<typeof useAuth>["signInWithGoogle"];
  resetPassword: ReturnType<typeof useAuth>["resetPassword"];
}

function AuthModalInner({
  initialView,
  onClose,
  signInWithEmail,
  signUpWithEmail,
  signInWithGoogle,
  resetPassword,
}: AuthModalInnerProps) {
  const [view, setView] = useState<ModalView>(initialView);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);
  const [showOpenInBrowser, setShowOpenInBrowser] = useState(false);
  const [browserUrl] = useState(() => {
    if (typeof window === "undefined") return "https://zustt.vercel.app";
    const url = new URL(window.location.href);
    if (url.hostname === "127.0.0.1") {
      url.hostname = "localhost";
    }
    return url.toString();
  });

  const switchView = (next: ModalView) => {
    setView(next);
    setError(null);
    setResetSent(false);
    setShowOpenInBrowser(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setShowOpenInBrowser(false);

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Please enter your email address.");
      return;
    }

    if (view === "forgot") {
      setLoading(true);
      const res = await resetPassword(trimmedEmail);
      setLoading(false);
      if (!res.ok) {
        setError(res.error ?? "Unable to send password reset email.");
        return;
      }
      setResetSent(true);
      return;
    }

    if (!password || password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);
    const res =
      view === "signin"
        ? await signInWithEmail(trimmedEmail, password)
        : await signUpWithEmail(trimmedEmail, password, displayName);
    setLoading(false);

    if (!res.ok) {
      setError(res.error ?? "Authentication failed.");
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setShowOpenInBrowser(false);
    setGoogleLoading(true);
    const res = await signInWithGoogle();
    setGoogleLoading(false);
    if (!res.ok) {
      setError(res.error ?? "Google sign-in failed.");
      if (res.showOpenInBrowser) {
        setShowOpenInBrowser(true);
      }
    }
  };

  const isEmbedded =
    typeof window !== "undefined" && window.self !== window.top;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={
          view === "signin"
            ? "Sign in to Zustt"
            : view === "signup"
            ? "Create a Zustt account"
            : "Reset your password"
        }
        onClick={(e) => e.stopPropagation()}
        className="animate-modal w-full max-w-md rounded-3xl overflow-hidden bg-white dark:bg-slate-900 shadow-2xl border border-slate-200/80 dark:border-white/15"
      >
        {/* Header */}
        <div
          className="px-6 pt-6 pb-5 text-white relative"
          style={{
            background: "linear-gradient(135deg, #0B1942 0%, #2563eb 65%, #06b6d4 100%)",
          }}
        >
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in modal"
            className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center transition"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-3">
            <img
              src="/icons/zustt-logo.png"
              alt="Zustt"
              className="w-10 h-10 rounded-xl object-contain shadow-md bg-white/10"
            />
            <div>
              <h2 className="font-display text-xl font-bold leading-tight">
                {view === "signin"
                  ? "Sign In to Zustt"
                  : view === "signup"
                  ? "Create Account"
                  : "Reset Password"}
              </h2>
              <p className="text-xs text-white/80">
                {view === "forgot"
                  ? "We'll email you a link to reset your password."
                  : "Sync your coins, tasks, streak & theme across devices."}
              </p>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {view !== "forgot" && (
            <>
              {/* Segmented Switch */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-white/5 border border-slate-200/70 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => switchView("signin")}
                  className={`py-2 rounded-xl text-xs font-bold transition ${
                    view === "signin"
                      ? "bg-white dark:bg-slate-800 text-blue-700 dark:text-cyan-300 shadow-sm"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchView("signup")}
                  className={`py-2 rounded-xl text-xs font-bold transition ${
                    view === "signup"
                      ? "bg-white dark:bg-slate-800 text-blue-700 dark:text-cyan-300 shadow-sm"
                      : "text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
                  }`}
                >
                  Create Account
                </button>
              </div>

              {/* Google Sign-In Button */}
              <button
                type="button"
                onClick={handleGoogle}
                disabled={googleLoading || loading}
                className="w-full py-2.5 px-4 rounded-2xl bg-white dark:bg-white/10 hover:bg-slate-50 dark:hover:bg-white/15 border border-slate-200 dark:border-white/15 text-slate-800 dark:text-white text-sm font-semibold flex items-center justify-center gap-2.5 shadow-sm transition active:scale-[0.99] disabled:opacity-60"
              >
                {googleLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                ) : (
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                )}
                <span>Continue with Google</span>
              </button>

              {(isEmbedded || showOpenInBrowser) && (
                <a
                  href={browserUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2 px-3 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-400/30 text-amber-800 dark:text-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-amber-100 transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open in Browser to Sign In</span>
                </a>
              )}

              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
                <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                  or with email
                </span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-white/10" />
              </div>
            </>
          )}

          {view === "forgot" && (
            <button
              type="button"
              onClick={() => switchView("signin")}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-cyan-400 hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Sign In</span>
            </button>
          )}

          {/* Error Banner */}
          {error && (
            <div
              role="alert"
              className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-400/30 text-xs text-rose-700 dark:text-rose-200 font-medium leading-relaxed"
            >
              {error}
            </div>
          )}

          {/* Password Reset Success */}
          {resetSent ? (
            <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-400/30 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <p className="text-sm font-bold text-emerald-800 dark:text-emerald-200">
                Reset link sent!
              </p>
              <p className="text-xs text-emerald-700/90 dark:text-emerald-300/90">
                Check your inbox at <span className="font-semibold">{email.trim()}</span>{" "}
                to reset your password.
              </p>
              <button
                type="button"
                onClick={() => switchView("signin")}
                className="mt-2 inline-flex items-center justify-center px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition"
              >
                Return to Sign In
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              {view === "signup" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Display Name (optional)
                  </label>
                  <div className="relative">
                    <UserIcon className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      maxLength={100}
                      placeholder="Your name"
                      className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-100/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 focus:border-cyan-400 focus:bg-white dark:focus:bg-[#0E1730] outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-400 transition"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    maxLength={320}
                    autoComplete="email"
                    placeholder="you@example.com"
                    className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-slate-100/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 focus:border-cyan-400 focus:bg-white dark:focus:bg-[#0E1730] outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-400 transition"
                  />
                </div>
              </div>

              {view !== "forgot" && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Password
                    </label>
                    {view === "signin" && (
                      <button
                        type="button"
                        onClick={() => switchView("forgot")}
                        className="text-[11px] font-semibold text-blue-600 dark:text-cyan-400 hover:underline"
                      >
                        Forgot Password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete={
                        view === "signin" ? "current-password" : "new-password"
                      }
                      placeholder={
                        view === "signin" ? "Enter your password" : "Min. 6 characters"
                      }
                      className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-slate-100/80 dark:bg-white/5 border border-slate-200 dark:border-white/10 focus:border-cyan-400 focus:bg-white dark:focus:bg-[#0E1730] outline-none text-sm text-slate-900 dark:text-white placeholder:text-slate-400 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={loading || googleLoading}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-display font-bold text-sm shadow-md hover:opacity-95 active:scale-[0.99] transition flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {view === "signin"
                    ? "Sign In"
                    : view === "signup"
                    ? "Create Account"
                    : "Send Reset Link"}
                </span>
              </button>
            </form>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full py-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 transition"
          >
            Continue in Guest Mode
          </button>
        </div>
      </div>
    </div>
  );
}
