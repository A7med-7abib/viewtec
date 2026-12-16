"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { config } from "@fortawesome/fontawesome-svg-core";
import "@fortawesome/fontawesome-svg-core/styles.css";
config.autoAddCss = false;

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCircleExclamation,
  faEnvelopeCircleCheck,
  faEye,
  faEyeSlash,
  faTriangleExclamation,
} from "@fortawesome/free-solid-svg-icons";
import { ApiRequestError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import type { UserRole } from "@/types/api";
import formImg from "@/assets/Logo.png";
import styles from "./login.module.css";

export default function LoginPage() {
  const { login, backendOffline } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorCode(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setError(err.message);
        setErrorCode(err.code || null);
        if (err.errors) setFieldErrors(err.errors);
      } else {
        setError("Login failed. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoRole: UserRole) => {
    setEmail(
      demoRole === "engineer"
        ? "ahmed.mahmoud@viewtec.com.eg"
        : "nada.hassan@viewtec.com.eg"
    );
    setPassword("password123");
    setError(null);
    setErrorCode(null);
  };

  const isEmailNotVerified = errorCode === "email_not_verified";

  return (
    <div className={styles.pageWrapper}>
      <div className={styles.loginCard}>
        <div className={styles.brandHeader}>
          <div className={styles.brandLockup}>
            <Image
              src={formImg}
              alt="ViewTec Logo"
              width={128}
              height={128}
              priority
              className={styles.brandLogo}
            />
            {/* <h1 className={styles.brandTitle}>ViewTec Company</h1> */}
          </div>
          {/* <p className={styles.brandSubtitle}>Sign in to access your workspace</p> */}
        </div>

        {backendOffline && (
          <div className={`${styles.alertBanner} ${styles.alertWarning}`} role="status">
            <FontAwesomeIcon icon={faTriangleExclamation} className={styles.alertIcon} />
            <div className={styles.alertContent}>
              <span>
                Backend server is currently unreachable. Ensure the API tunnel is running.
              </span>
            </div>
          </div>
        )}

        {isEmailNotVerified ? (
          <div className={`${styles.alertBanner} ${styles.alertWarning}`} role="alert">
            <FontAwesomeIcon icon={faEnvelopeCircleCheck} className={styles.alertIcon} />
            <div className={styles.alertContent}>
              <span className={styles.alertTitle}>Email Verification Required</span>
              <span>
                {error || "Your email address is not verified."} Please check your inbox for
                the verification link, or contact an Admin to resend the verification email.
              </span>
            </div>
          </div>
        ) : (
          error && (
            <div className={`${styles.alertBanner} ${styles.alertDanger}`} role="alert">
              <FontAwesomeIcon icon={faCircleExclamation} className={styles.alertIcon} />
              <div className={styles.alertContent}>
                <span>{error}</span>
              </div>
            </div>
          )
        )}

        <form onSubmit={handleSubmit}>
          <div className={styles.formGroup}>
            <label htmlFor="email" className={styles.label}>
              Email Address
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              className={`${styles.input} ${fieldErrors.email ? styles.inputInvalid : ""}`}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@viewtec.com.eg"
            />
            {fieldErrors.email && (
              <span className={styles.errorText}>{fieldErrors.email[0]}</span>
            )}
          </div>

          <div className={styles.formGroup}>
            <div className={styles.labelRow}>
              <label htmlFor="password" className={styles.label}>
                Password
              </label>
              <Link href="/forgot-password" className={styles.forgotLink}>
                Forgot password?
              </Link>
            </div>
            <div className={styles.inputWrapper}>
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                className={`${styles.input} ${styles.inputWithToggle} ${
                  fieldErrors.password ? styles.inputInvalid : ""
                }`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
              <button
                type="button"
                className={styles.togglePasswordBtn}
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                <FontAwesomeIcon icon={showPassword ?  faEye:faEyeSlash } />
              </button>
            </div>
            {fieldErrors.password && (
              <span className={styles.errorText}>{fieldErrors.password[0]}</span>
            )}
          </div>

          <button
            type="submit"
            className={styles.submitBtn}
            disabled={submitting}
          >
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className={styles.dividerRow}>
          <span className={styles.dividerLine} />
          <span className={styles.dividerLabel}>Seeded Demo Accounts</span>
          <span className={styles.dividerLine} />
        </div>

        <div className={styles.demoGrid}>
          <button
            type="button"
            className={`${styles.demoBtn} ${styles.demoBtnEngineer}`}
            onClick={() => fillDemo("engineer")}
          >
            Fill Engineer
          </button>
          <button
            type="button"
            className={`${styles.demoBtn} ${styles.demoBtnAdmin}`}
            onClick={() => fillDemo("admin")}
          >
            Fill Admin
          </button>
        </div>
      </div>
    </div>
  );
}
