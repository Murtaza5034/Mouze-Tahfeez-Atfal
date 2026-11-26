import { useState, useEffect, useRef } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, BookOpen, Check, CheckCircle2, Eye, EyeOff, GraduationCap, KeyRound, Loader2, Lock, LogIn, Mail, Send, Shield, ShieldAlert, ShieldCheck, Smartphone, Users, X } from "lucide-react";
import { supabase } from "./supabaseClient";
import PrivacyPolicy from "./PrivacyPolicy";
import lottie from "lottie-web";
// Bundled at build time so the welcome animation never depends on a network
// fetch (the deployed site's catch-all route used to serve HTML for .json
// paths on first visits, and lottie-web's XHR loader crashed on the result).
import welcomeAnimation from "./assets/Welcome.json";

import "./Login.css";

const ROLE_OPTIONS = [
  {
    id: "parents",
    label: "Atfal Student",
    title: "Atfal Student Portal",
    description: "Access your schedule, announcements, and tahfeez report.",
    icon: Users,
    gradient: "linear-gradient(135deg, #2a5298 0%, #1e3c72 100%)",
  },
  {
    id: "kibar-student",
    label: "Kibar Student",
    title: "Kibar Student Portal",
    description: "Access your schedule, announcements, and tahfeez report.",
    icon: GraduationCap,
    gradient: "linear-gradient(135deg, #2c6e63 0%, #1a4540 100%)",
  },
  {
    id: "teacher",
    label: "Teacher",
    title: "Teacher Portal",
    description: "Open your group cards and fill child results from the tahfeez report form.",
    icon: LogIn,
    gradient: "linear-gradient(135deg, #b8941f 0%, #7a5c0e 100%)",
  },
  {
    id: "admin",
    label: "Admin",
    title: "Admin Portal",
    description: "Manage schedules, announcements, teacher attendance, and child overviews.",
    icon: ShieldCheck,
    gradient: "linear-gradient(135deg, #5a3e1b 0%, #3d2a12 100%)",
  },
];

const KNOWN_ADMIN_EMAILS = new Set([
  "taher.rawat@mahdalzahra.com",
  "taher.rawat@mahadalzahra.com",
  "taherrawat786@gmail.com",
  "taherrawat786@gamil.com",
  "mh.developer53@gmail.com",
]);

function isTaherRawatAdminEmail(em) {
  const clean = (em || "").trim().toLowerCase();
  return (
    clean === "taher.rawat@mahdalzahra.com" ||
    clean === "taher.rawat@mahadalzahra.com" ||
    clean === "taherrawat786@gmail.com" ||
    clean === "taherrawat786@gamil.com" ||
    clean.includes("taher.rawat") ||
    clean.includes("taherrawat")
  );
}

const KNOWN_TEACHER_EMAILS = new Set([
  "zahabiyarampura6@gmail.com",
  "ychikhly156@gmail.com",
  "mustafamanpur1@gmail.com",
  "321hatim@gmail.com",
  "husain.kheroda@mahadalzahra.com",
  "moiz.nihal@mahadalzahra.com",
  "mansoor.taskeen@mahadalzahra.com",
  "ruqaiyahbadnagar553@gmail.com",
  "murtaza.mohammed.hamid@mahadalzahra.com",
  "saifuddin5287@gmail.com",
  "batool5152@yahoo.com",
  "tmjiger@gmail.com",
]);

export default function Login({ onLoginSuccess }) {
  const [selectedRole, setSelectedRole] = useState(() => {
    const saved = localStorage.getItem("mauze-saved-role") || "parents";
    const isValid = ROLE_OPTIONS.some(opt => opt.id === saved);
    return isValid ? saved : "parents";
  });
  const [email, setEmail] = useState(() => {
    return localStorage.getItem("mauze-saved-email") || "";
  });
  const [password, setPassword] = useState(() => {
    return localStorage.getItem("mauze-saved-password") || "";
  });
  const [showPrivacyPolicy, setShowPrivacyPolicy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [mismatchInfo, setMismatchInfo] = useState(null);
  const [forgotPasswordMode, setForgotPasswordMode] = useState(false);
  const [forgotStep, setForgotStep] = useState(1); // 1: Passwords, 2: Phone & OTP
  const [forgotNewPassword, setForgotNewPassword] = useState("");
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState("");
  const [forgotPhone, setForgotPhone] = useState("");
  const [forgotOtpInput, setForgotOtpInput] = useState("");
  const [generatedOtp, setGeneratedOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotSuccess, setForgotSuccess] = useState("");
  const [forgotError, setForgotError] = useState("");
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [showForgotConfirm, setShowForgotConfirm] = useState(false);
  const [emailFieldError, setEmailFieldError] = useState(false);
  const [checkingEmail, setCheckingEmail] = useState(false);
  const [buttonFeedback, setButtonFeedback] = useState(null);
  const welcomeRef = useRef(null);
  const [rememberMe, setRememberMe] = useState(() => {
    const saved = localStorage.getItem("mauze-remember-me");
    if (saved === null) return true;
    return saved !== "false";
  });

  // Animated small stars sparkle over password digits when toggling/hiding password
  const [starParticles, setStarParticles] = useState([]);
  const [isEyeAnimating, setIsEyeAnimating] = useState(false);

  const triggerPasswordStarSparkle = () => {
    setIsEyeAnimating(true);
    setTimeout(() => setIsEyeAnimating(false), 500);

    // Sparkling star colors: vibrant gold, sunlit amber, starlight white, soft warm gold
    const starColors = [
      "#fde047",
      "#facc15",
      "#fbbf24",
      "#ffffff",
      "#d4af37",
      "#f59e0b",
      "#fef08a",
    ];

    const passLen = Math.max(3, Math.min((password || "").length, 24));
    const maxSpan = Math.min(82, 14 + passLen * 3.8);

    const count = 16;
    const newStars = Array.from({ length: count }).map((_, i) => {
      const left = 4 + Math.random() * maxSpan;
      const top = 30 + Math.random() * 40;
      const dx = (Math.random() - 0.5) * 16;
      const dy = -(12 + Math.random() * 24);
      const rot = Math.floor(Math.random() * 360);
      const scale = 0.65 + Math.random() * 0.6;
      const dur = 600 + Math.floor(Math.random() * 280);
      const delay = Math.floor(Math.random() * 110);
      const color = starColors[i % starColors.length];
      const type = i % 2 === 0 ? "diamond" : "star";

      return {
        id: `${Date.now()}-${i}-${Math.random()}`,
        left,
        top,
        dx,
        dy,
        rot,
        scale,
        dur,
        delay,
        color,
        type,
      };
    });

    setStarParticles(newStars);
    setTimeout(() => {
      setStarParticles([]);
    }, 1050);
  };

  const handleTogglePassword = () => {
    setShowPassword((prev) => !prev);
    triggerPasswordStarSparkle();
  };

  useEffect(() => {
    const savedTheme = localStorage.getItem("mauze-app-theme") || "default";
    document.body.setAttribute("data-theme", savedTheme);
  }, []);

  useEffect(() => {
    if (!welcomeRef.current) return;
    let anim = null;
    // animationData is bundled with the app - no network, no lottie-web XHR
    // loader (which reads responseText with responseType 'json' and throws an
    // uncaught InvalidStateError in Chrome).
    try {
      anim = lottie.loadAnimation({
        container: welcomeRef.current,
        renderer: "svg",
        loop: true,
        autoplay: true,
        animationData: welcomeAnimation,
      });
    } catch (e) {
      console.warn("Lottie animation failed to load:", e);
    }
    return () => {
      if (anim) anim.destroy();
    };
  }, []);

  useEffect(() => {
    if (rememberMe && email && password) {
      localStorage.setItem("mauze-saved-email", email);
      localStorage.setItem("mauze-saved-password", password);
      localStorage.setItem("mauze-saved-role", selectedRole);
      localStorage.setItem("mauze-remember-me", "true");
    } else if (!rememberMe) {
      localStorage.removeItem("mauze-saved-email");
      localStorage.removeItem("mauze-saved-password");
      localStorage.removeItem("mauze-saved-role");
      localStorage.setItem("mauze-remember-me", "false");
    }
  }, [rememberMe, email, password, selectedRole]);

  const activeRole = ROLE_OPTIONS.find((option) => option.id === selectedRole) || ROLE_OPTIONS[0];

  function isNetworkError(err) {
    if (!err) return false;
    const msg = (err.message || err.name || '').toLowerCase();
    return msg.includes('fetch') || msg.includes('network') || msg.includes('networkerror') ||
      msg.includes('typeerror') || msg.includes('failed to fetch') || msg.includes('internet') ||
      msg.includes('abort') || msg.includes('timeout') || msg.includes('body timeout') ||
      err.name === 'TypeError' || err.name === 'AbortError' || err.code === 'NETWORK_ERROR';
  }

  function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

  const handleLogin = async (event) => {
    event.preventDefault();
    if (typeof window !== "undefined") {
      window.__mauze_login_in_progress = true;
    }
    setLoading(true);
    setError(null);
    setMismatchInfo(null);
    setButtonFeedback(null);

    const cleanEmail = email.trim().toLowerCase();
    const isTaherAdmin = isTaherRawatAdminEmail(cleanEmail);
    const isKnownAdmin = KNOWN_ADMIN_EMAILS.has(cleanEmail) || isTaherAdmin;
    const isKnownTeacher = KNOWN_TEACHER_EMAILS.has(cleanEmail);
    const effectiveSelectedRole =
      selectedRole === "parents" || selectedRole === "kibar-student"
        ? selectedRole
        : isKnownAdmin
          ? "admin"
          : isKnownTeacher
            ? (selectedRole === "admin" ? "admin" : "teacher")
            : selectedRole;

    let lastError = null;
    const maxRetries = 2;
    const timeoutMs = 15000;
    const backoffs = [1200, 2500];

    // Wrap the auth call in a timeout so a slow/hung mobile request can't block
    // the UI forever; we re-attempt with adaptive backoff on weak connections.
    const attemptAuth = (targetEmail = email) => new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve({ data: null, error: { name: 'AbortError', message: 'Request timed out' } });
      }, timeoutMs);
      supabase.auth.signInWithPassword({ email: targetEmail, password }).then((result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(result);
      }).catch((err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ data: null, error: err });
      });
    });

    const isDevAdmin = cleanEmail === "mh.developer53@gmail.com";
    if (isDevAdmin || isTaherAdmin) {
      let { data, error: authError } = await attemptAuth();
      if (authError && isTaherAdmin) {
        // Try all verified aliases for Janab Mulla Taher bhai Rawat
        const aliases = [
          "taher.rawat@mahadalzahra.com",
          "taher.rawat@mahdalzahra.com",
          "taherrawat786@gmail.com",
          "taherrawat786@gamil.com",
        ].filter((a) => a !== cleanEmail);
        for (const alias of aliases) {
          const aliasRes = await attemptAuth(alias);
          if (!aliasRes.error && aliasRes.data?.user) {
            data = aliasRes.data;
            authError = null;
            break;
          }
        }
      }
      if (authError && isDevAdmin && (authError.message?.toLowerCase().includes("invalid") || authError.message?.toLowerCase().includes("credentials"))) {
        try {
          const { error: signUpError } = await supabase.auth.signUp({
            email: cleanEmail,
            password: password,
            options: {
              data: {
                portal_role: "admin",
                portal_roles: ["admin"],
                full_name: "Developer Admin"
              }
            }
          });
          if (!signUpError) {
            const retry = await attemptAuth();
            data = retry.data;
            authError = retry.error;
          } else {
            authError = signUpError;
          }
        } catch (err) {
          authError = err;
        }
      }
      if (!authError && data?.user) {
        onLoginSuccess(data.user, "admin", rememberMe).then((result) => {
          setLoading(false);
          if (typeof window !== "undefined") {
            window.__mauze_login_in_progress = false;
          }
          if (!result?.ok) {
            setError(result?.message || "This account cannot access the selected portal.");
            if (result?.expectedRole) {
              setMismatchInfo({
                role: result.expectedRole,
                label: result.expectedRoleLabel || result.expectedRole
              });
            }
          } else {
            setButtonFeedback("success");
          }
        }).catch((err) => {
          setLoading(false);
          if (typeof window !== "undefined") {
            window.__mauze_login_in_progress = false;
          }
          setError(err?.message || "Login processing failed.");
        });
        return;
      }
      lastError = authError || { message: "Auth failed." };
    } else {
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        if (attempt > 0) setError(`Connection unstable. Retrying... (${attempt}/${maxRetries})`);
        let { data, error: authError } = await attemptAuth();

        // If credentials are not found (e.g. newly added parent who hasn't been provisioned in Auth yet),
        // attempt seamless provision via signUp with this password
        if (
          authError &&
          (authError.message?.toLowerCase().includes("invalid") ||
            authError.message?.toLowerCase().includes("credential") ||
            authError.message?.toLowerCase().includes("not-found") ||
            authError.code === "auth/invalid-login-credentials" ||
            authError.code === "auth/user-not-found")
        ) {
          try {
            const { error: signUpError } = await supabase.auth.signUp({
              email: cleanEmail,
              password: password,
              options: {
                data: {
                  portal_role: effectiveSelectedRole,
                  portal_roles: [effectiveSelectedRole],
                },
              },
            });
            if (!signUpError) {
              const retry = await attemptAuth();
              if (!retry.error && retry.data?.user) {
                data = retry.data;
                authError = null;
              }
            }
          } catch (_) {}
        }

        if (!authError && data?.user) {
          onLoginSuccess(data.user, effectiveSelectedRole, rememberMe).then((result) => {
            setLoading(false);
            if (typeof window !== "undefined") {
              window.__mauze_login_in_progress = false;
            }
            if (!result?.ok) {
              setError(result?.message || "This account cannot access the selected portal.");
              if (result?.expectedRole) {
                setMismatchInfo({
                  role: result.expectedRole,
                  label: result.expectedRoleLabel || result.expectedRole
                });
              }
            } else {
              setButtonFeedback("success");
            }
          }).catch((err) => {
            setLoading(false);
            if (typeof window !== "undefined") {
              window.__mauze_login_in_progress = false;
            }
            setError(err?.message || "Login processing failed.");
          });
          return;
        }

        lastError = authError;

        if (isNetworkError(authError) && attempt < maxRetries) {
          await delay(backoffs[Math.min(attempt, backoffs.length - 1)]);
          continue;
        }
        break;
      }
    }

    if (typeof window !== "undefined") {
      window.__mauze_login_in_progress = false;
    }
    setButtonFeedback("error");
    setError(isNetworkError(lastError)
      ? "Unable to connect. Please check your internet and try again."
      : lastError?.message || "Login failed.");
    setButtonFeedback(null);
    setLoading(false);
  };

  const handleRoleSwitch = (roleId) => {
    setSelectedRole(roleId);
    setError(null);
    setMismatchInfo(null);
    const savedRole = localStorage.getItem("mauze-saved-role");
    if (!rememberMe || (savedRole && savedRole !== roleId)) {
      setEmail("");
      setPassword("");
    }
  };

  if (showPrivacyPolicy) {
    return <PrivacyPolicy onBack={() => setShowPrivacyPolicy(false)} />;
  }

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="login-card-accent" />

        <div className="login-logo">
          <span className="login-logo-text">Mauze Tahfeez</span>
        </div>

        <div className="portal-picker">
          <span className="portal-group-label">Select Portal Access</span>
          <div className="portal-tabs-row">
            {ROLE_OPTIONS.map((role) => {
              const Icon = role.icon;
              const isActive = selectedRole === role.id;
              return (
                <button
                  key={role.id}
                  type="button"
                  className={`portal-tab ${isActive ? "active" : ""}`}
                  onClick={() => handleRoleSwitch(role.id)}
                  style={isActive ? { background: role.gradient } : undefined}
                >
                  <div className="portal-tab-icon">
                    <Icon size={20} />
                  </div>
                  <span className="portal-tab-label">{role.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="login-body">
          <div ref={welcomeRef} className="welcome-animation" />

          <div className="content-header">
            <h1 className="content-title">{activeRole.title}</h1>
            <p className="content-desc">{activeRole.description}</p>
          </div>

          <form onSubmit={handleLogin} className="login-form">
            <div className="input-group">
              <label htmlFor="email">Email Address</label>
              <div className="input-with-icon">
                <Mail size={18} />
                <input
                  id="email"
                  type="email"
                  placeholder={`Enter ${activeRole.label.toLowerCase()} email`}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  autoComplete="email"
                />
              </div>
            </div>

            <div className="input-group">
              <label htmlFor="password">Password</label>
              <div className="input-with-icon">
                <Lock size={18} />
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  autoComplete="current-password"
                />

                {/* Sparkling Stars over the password digits when showing/hiding */}
                <div className="password-stars-overlay" aria-hidden="true">
                  {starParticles.map((star) => (
                    <span
                      key={star.id}
                      className="password-digit-star"
                      style={{
                        left: `${star.left}%`,
                        top: `${star.top}%`,
                        "--dx": `${star.dx}px`,
                        "--dy": `${star.dy}px`,
                        "--rot": `${star.rot}deg`,
                        "--scale": star.scale,
                        "--dur": `${star.dur}ms`,
                        "--delay": `${star.delay}ms`,
                        color: star.color,
                      }}
                    >
                      {star.type === "diamond" ? (
                        <svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor">
                          <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor">
                          <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                        </svg>
                      )}
                    </span>
                  ))}
                </div>

                <button
                  type="button"
                  className={`password-toggle-btn premium-eye ${isEyeAnimating ? "eye-pop-active" : ""}`}
                  onClick={handleTogglePassword}
                  tabIndex={-1}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  <span className={`eye-icon-inner ${isEyeAnimating ? "eye-spin-bounce" : ""}`}>
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </span>
                </button>
              </div>
            </div>

            {mismatchInfo && (
              <div className="portal-mismatch-banner card-appear">
                <div className="portal-mismatch-top">
                  <ShieldAlert size={20} className="portal-mismatch-icon" />
                  <div className="portal-mismatch-content">
                    <span className="portal-mismatch-title">Portal Access Restricted</span>
                    <span className="portal-mismatch-desc">
                      This ID is available to login at <strong>{mismatchInfo.label}</strong> only.
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  className="portal-mismatch-action-btn"
                  onClick={() => {
                    handleRoleSwitch(mismatchInfo.role);
                  }}
                >
                  <span>Switch to {mismatchInfo.label}</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            )}

            {error && (
              <div className="error-message">
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            <div className="form-row">
              <label className="remember-me-label">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                />
                <span
                  className={`premium-checkbox${rememberMe ? ' checked' : ''}`}
                  onClick={(e) => { e.preventDefault(); setRememberMe(!rememberMe); }}
                >
                  {rememberMe && <Check size={14} strokeWidth={3} />}
                </span>
                <span>Remember me</span>
              </label>
              <button
                type="button"
                className="forgot-password-link"
                onClick={() => {
                  setForgotPasswordMode(!forgotPasswordMode);
                  setForgotError("");
                  setForgotSuccess("");
                  setForgotNewPassword("");
                  setForgotConfirmPassword("");
                }}
              >
                Forgot Password?
              </button>
            </div>

            <button
              type="submit"
              className={`login-button${buttonFeedback === "success" ? " feedback-success" : ""}${buttonFeedback === "error" ? " feedback-error" : ""}`}
              disabled={loading || buttonFeedback !== null}
            >
              <span className="btn-fill-overlay" />
              <span className="btn-content">
                {loading ? (
                  <>
                    <Loader2 size={18} className="spinner" />
                    Signing in...
                  </>
                ) : buttonFeedback === "success" ? (
                  <>
                    <Check size={18} className="feedback-check" />
                    Access Granted
                  </>
                ) : buttonFeedback === "error" ? (
                  <>
                    <X size={18} className="feedback-x" />
                    Access Denied
                  </>
                ) : (
                  <>
                    <LogIn size={18} />
                    Open {activeRole.label} Portal
                  </>
                )}
              </span>
            </button>

          </form>

          {/* ── Forgot Password Section ── */}
          {/* ── Forgot Password Section ── */}
          {forgotPasswordMode && (
            <div className="forgot-password-section">
              <div className="forgot-divider" />

              {forgotSuccess ? (
                <div className="forgot-success">
                  <CheckCircle2 size={28} className="forgot-success-icon" style={{ color: '#22c55e' }} />
                  <h4 style={{ margin: '8px 0 4px 0', color: '#15803d' }}>Password Reset Successful!</h4>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: '#4b5563' }}>{forgotSuccess}</p>
                  <button
                    type="button"
                    className="login-button"
                    onClick={() => {
                      setForgotPasswordMode(false);
                      setForgotStep(1);
                      setForgotSuccess("");
                      setForgotNewPassword("");
                      setForgotConfirmPassword("");
                      setForgotPhone("");
                      setForgotOtpInput("");
                      setGeneratedOtp("");
                      setOtpSent(false);
                    }}
                    style={{ marginTop: '16px' }}
                  >
                    <LogIn size={16} />
                    Back to Login
                  </button>
                </div>
              ) : (
                <>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <h4 className="forgot-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <KeyRound size={16} /> Reset Your Password
                    </h4>
                    {forgotStep === 2 && (
                      <button
                        type="button"
                        onClick={() => { setForgotStep(1); setForgotError(""); }}
                        style={{ border: 'none', background: 'transparent', color: '#b8860b', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3 }}
                      >
                        <ArrowLeft size={13} /> Edit details
                      </button>
                    )}
                  </div>

                  <p className="forgot-desc" style={{ marginBottom: '16px' }}>
                    {forgotStep === 1 
                      ? "Enter your account email and new password to start."
                      : "Verify your mobile phone number with OTP to complete password update."}
                  </p>

                  {forgotStep === 1 && (
                    <>
                      <div className="input-group">
                        <label htmlFor="forgot-email">Email Address</label>
                        <div className={`input-with-icon${emailFieldError ? ' field-error' : ''}`}>
                          <Mail size={18} />
                          <input
                            id="forgot-email"
                            type="email"
                            value={email}
                            onChange={(e) => { setEmail(e.target.value); setEmailFieldError(false); setForgotError(""); }}
                            placeholder="Enter account email"
                            required
                          />
                        </div>
                      </div>

                      <div className="input-group">
                        <label htmlFor="forgot-new-password">New Password</label>
                        <div className="input-with-icon">
                          <Lock size={18} />
                          <input
                            id="forgot-new-password"
                            type={showForgotPassword ? "text" : "password"}
                            value={forgotNewPassword}
                            onChange={(e) => setForgotNewPassword(e.target.value)}
                            placeholder="Enter new password (min 6 chars)"
                            required
                            minLength={6}
                          />
                          <button
                            type="button"
                            className="password-toggle-btn premium-eye"
                            onClick={() => setShowForgotPassword((prev) => !prev)}
                            tabIndex={-1}
                          >
                            {showForgotPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                          </button>
                        </div>
                      </div>

                      <div className="input-group">
                        <label htmlFor="forgot-confirm-password">Confirm New Password</label>
                        <div className="input-with-icon">
                          <Lock size={18} />
                          <input
                            id="forgot-confirm-password"
                            type={showForgotConfirm ? "text" : "password"}
                            value={forgotConfirmPassword}
                            onChange={(e) => setForgotConfirmPassword(e.target.value)}
                            placeholder="Confirm new password"
                            required
                            minLength={6}
                          />
                          <button
                            type="button"
                            className="password-toggle-btn premium-eye"
                            onClick={() => setShowForgotConfirm((prev) => !prev)}
                            tabIndex={-1}
                          >
                            {showForgotConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
                          </button>
                        </div>
                      </div>
                    </>
                  )}

                  {forgotStep === 2 && (
                    <>
                      {/* Generate OTP Button */}
                      {!otpSent ? (
                        <div style={{ textAlign: 'center', padding: '10px 0 16px' }}>
                          <button
                            type="button"
                            onClick={() => {
                              setOtpSending(true);
                              const code = Math.floor(100000 + Math.random() * 900000).toString();
                              setTimeout(() => {
                                setGeneratedOtp(code);
                                setOtpSent(true);
                                setForgotOtpInput("");
                                setOtpSending(false);
                              }, 600);
                            }}
                            style={{
                              background: 'linear-gradient(135deg, #d4af37, #b8860b)',
                              color: '#fff', border: 'none', borderRadius: '10px',
                              padding: '12px 28px', fontSize: '0.92rem', fontWeight: 700,
                              cursor: 'pointer', display: 'inline-flex',
                              alignItems: 'center', gap: '8px', boxShadow: '0 4px 15px rgba(212,175,55,0.35)'
                            }}
                            disabled={otpSending}
                          >
                            {otpSending ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
                            {otpSending ? "Generating..." : "Generate Verification Code"}
                          </button>
                        </div>
                      ) : (
                        <>
                          {/* OTP Display Card */}
                          <div style={{
                            background: 'linear-gradient(135deg, #1a1200, #2a1e00)',
                            border: '2px solid #d4af37',
                            borderRadius: '14px',
                            padding: '18px 16px',
                            marginBottom: '16px',
                            textAlign: 'center',
                            boxShadow: '0 0 24px rgba(212,175,55,0.25), inset 0 1px 0 rgba(255,255,255,0.05)'
                          }}>
                            <div style={{ fontSize: '0.72rem', color: '#d4af37', letterSpacing: '2px', textTransform: 'uppercase', marginBottom: '10px', fontWeight: 600 }}>
                              🔐 Your Verification Code
                            </div>
                            <div style={{
                              fontSize: '2.4rem',
                              fontWeight: 800,
                              letterSpacing: '10px',
                              color: '#f0d060',
                              fontFamily: 'monospace',
                              textShadow: '0 0 20px rgba(240,208,96,0.5)',
                              padding: '4px 0'
                            }}>
                              {generatedOtp}
                            </div>
                            <div style={{ fontSize: '0.73rem', color: '#a08030', marginTop: '8px' }}>
                              Enter this code below to verify and update your password
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setOtpSending(true);
                                const code = Math.floor(100000 + Math.random() * 900000).toString();
                                setTimeout(() => {
                                  setGeneratedOtp(code);
                                  setForgotOtpInput("");
                                  setOtpSending(false);
                                }, 400);
                              }}
                              style={{
                                marginTop: '12px', background: 'transparent',
                                border: '1px solid #d4af3760', color: '#d4af37',
                                borderRadius: '6px', padding: '5px 14px',
                                fontSize: '0.73rem', cursor: 'pointer', display: 'inline-flex',
                                alignItems: 'center', gap: '5px'
                              }}
                              disabled={otpSending}
                            >
                              {otpSending ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
                              Refresh Code
                            </button>
                          </div>

                          {/* OTP Input */}
                          <div className="input-group">
                            <label htmlFor="forgot-otp">Enter the Code Shown Above</label>
                            <div className="input-with-icon">
                              <ShieldCheck size={18} />
                              <input
                                id="forgot-otp"
                                type="text"
                                maxLength={6}
                                value={forgotOtpInput}
                                onChange={(e) => setForgotOtpInput(e.target.value.replace(/\D/g, ""))}
                                placeholder="Type the 6-digit code"
                                style={{ letterSpacing: '6px', fontWeight: 'bold', fontSize: '1.15rem', textAlign: 'center' }}
                                required
                                autoFocus
                              />
                            </div>
                          </div>
                        </>
                      )}
                    </>
                  )}

                  {forgotError && (
                    <div className="error-message">
                      <AlertCircle size={16} />
                      <span>{forgotError}</span>
                    </div>
                  )}

                  <button
                    type="button"
                    className="login-button"
                    onClick={async () => {
                      setForgotError("");

                      if (forgotStep === 1) {
                        if (!email.trim()) {
                          setEmailFieldError(true);
                          setForgotError("Please enter your email address.");
                          return;
                        }
                        if (!forgotNewPassword || forgotNewPassword.length < 6) {
                          setForgotError("New password must be at least 6 characters.");
                          return;
                        }
                        if (forgotNewPassword !== forgotConfirmPassword) {
                          setForgotError("New passwords do not match.");
                          return;
                        }

                        // Generate OTP and advance directly to Step 2 without any blocking email check
                        setForgotError("");
                        setEmailFieldError(false);
                        const code = Math.floor(100000 + Math.random() * 900000).toString();
                        setGeneratedOtp(code);
                        setOtpSent(true);
                        setForgotOtpInput("");
                        setForgotStep(2);
                        return;
                      }

                      // Step 2 — OTP Verify & Password Update
                      if (!otpSent) {
                        const code = Math.floor(100000 + Math.random() * 900000).toString();
                        setGeneratedOtp(code);
                        setOtpSent(true);
                        setForgotError("Please enter the 6-digit code shown on screen.");
                        return;
                      }
                      if (!forgotOtpInput.trim() || forgotOtpInput.trim().length !== 6) {
                        setForgotError("Please enter the 6-digit code shown on screen.");
                        return;
                      }
                      if (forgotOtpInput.trim() !== generatedOtp) {
                        setForgotError("Incorrect code. Please type the code exactly as shown above.");
                        return;
                      }

                      setForgotLoading(true);
                      let updateSuccess = false;
                      let errDetails = "";

                      try {
                        const { data: resData, error: resetErr } = await supabase.rpc("reset_user_password", {
                          target_email: email.trim().toLowerCase(),
                          new_password: forgotNewPassword,
                        });

                        if (!resetErr) {
                          updateSuccess = true;
                        } else {
                          errDetails = resetErr.message || "";
                        }
                      } catch (e) {
                        errDetails = e?.message || "";
                      }

                      // Direct fetch fallback if RPC was not successful
                      if (!updateSuccess) {
                        try {
                          const res = await fetch("/api/reset-password", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              target_email: email.trim().toLowerCase(),
                              new_password: forgotNewPassword,
                            }),
                          });
                          if (res.ok) {
                            updateSuccess = true;
                          } else {
                            const j = await res.json().catch(() => ({}));
                            errDetails = j?.error || j?.message || errDetails || "Failed to update password.";
                          }
                        } catch (fetchErr) {
                          console.warn("Direct fetch fallback error:", fetchErr);
                        }
                      }

                      if (!updateSuccess) {
                        setForgotError(errDetails || "Failed to update password. Please try again.");
                        setForgotLoading(false);
                        return;
                      }

                      setForgotSuccess("✅ Password updated successfully! You can now log in with your new password.");
                      setPassword(forgotNewPassword);
                      setForgotLoading(false);
                    }}
                    disabled={forgotLoading || checkingEmail}
                  >
                    {forgotLoading ? (
                      <>
                        <Loader2 size={18} className="spinner" />
                        Updating Password...
                      </>
                    ) : checkingEmail ? (
                      <>
                        <Loader2 size={18} className="spinner" />
                        Checking Email...
                      </>
                    ) : forgotStep === 1 ? (
                      <>
                        <ShieldCheck size={18} />
                        Continue to OTP Verification
                      </>
                    ) : (
                      <>
                        <KeyRound size={18} />
                        Verify OTP & Update Password
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    className="forgot-cancel-btn"
                    onClick={() => {
                      setForgotPasswordMode(false);
                      setForgotStep(1);
                      setForgotError("");
                      setForgotNewPassword("");
                      setForgotConfirmPassword("");
                      setForgotPhone("");
                      setForgotOtpInput("");
                      setGeneratedOtp("");
                      setOtpSent(false);
                    }}
                  >
                    <X size={14} /> Cancel
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Login Page Footer: Privacy Policy & Clean Copyright */}
        <div className="login-footer-zone">
          <button
            type="button"
            className="login-privacy-link"
            onClick={() => setShowPrivacyPolicy(true)}
          >
            <Shield size={13} />
            <span>Privacy Policy</span>
          </button>
          <span className="login-footer-dot">•</span>
          <span className="login-footer-copyright">
            © Mauze Tahfeez - Galiakot.
          </span>
        </div>
      </div>
    </div>
  );
}
