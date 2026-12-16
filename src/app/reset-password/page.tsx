"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { config } from "@fortawesome/fontawesome-svg-core";
import "@fortawesome/fontawesome-svg-core/styles.css";
config.autoAddCss = false;

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCircleExclamation,
  faEye,
  faEyeSlash,
  faTriangleExclamation,
} from "@fortawesome/free-solid-svg-icons";
import { ApiRequestError, authService, emitToast } from "@/lib/api";
import formImg from "@/assets/form.png";
import styles from "../login/login.module.css";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const initialEmail = searchParams.get("email") ?? "";

  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    if (!token.trim()) {
      setError("Reset token is missing or invalid. Please request a new password reset link.");
      return;
    }

    if (password !== passwordConfirmation) {
      setFieldErrors({ password_confirmation: ["Passwords do not match."] });
      return;
    }

    setSubmitting(true);
    try {
      await authService.resetPassword({
        token: token.trim(),
        email: email.trim(),
        password,
        password_confirmation: passwordConfirmation,
      });
      emitToast("success", "Password reset successfully. Please sign in.");
      router.replace("/login");
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setError(err.message);
        if (err.errors) setFieldErrors(err.errors);
      } else {
        setError("Failed to reset password.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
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
          <h1 className={styles.brandTitle}>ViewTec Company</h1>
        </div>
        <p className={styles.brandSubtitle}>Reset your account password</p>
      </div>

      {!token && (
        <div className={`${styles.alertBanner} ${styles.alertWarning}`} role="status">
          <FontAwesomeIcon icon={faTriangleExclamation} className={styles.alertIcon} />
          <div className={styles.alertContent}>
            <span>
              Reset token is missing from this link.{" "}
              <Link href="/forgot-password" className={styles.alertLink}>
                Request a new link
              </Link>
              .
            </span>
          </div>
        </div>
      )}

      {error && (
        <div className={`${styles.alertBanner} ${styles.alertDanger}`} role="alert">
          <FontAwesomeIcon icon={faCircleExclamation} className={styles.alertIcon} />
          <div className={styles.alertContent}>
            <span>{error}</span>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div className={styles.formGroup}>
          <label htmlFor="reset-email" className={styles.label}>
            Email Address
          </label>
          <input
            id="reset-email"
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
          <label htmlFor="reset-password" className={styles.label}>
            New Password
          </label>
          <div className={styles.inputWrapper}>
            <input
              id="reset-password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="new-password"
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
              <FontAwesomeIcon icon={showPassword ? faEyeSlash : faEye} />
            </button>
          </div>
          {fieldErrors.password && (
            <span className={styles.errorText}>{fieldErrors.password[0]}</span>
          )}
        </div>

        <div className={styles.formGroup}>
          <label htmlFor="reset-password-confirm" className={styles.label}>
            Confirm Password
          </label>
          <div className={styles.inputWrapper}>
            <input
              id="reset-password-confirm"
              type={showConfirmPassword ? "text" : "password"}
              required
              autoComplete="new-password"
              className={`${styles.input} ${styles.inputWithToggle} ${
                fieldErrors.password_confirmation ? styles.inputInvalid : ""
              }`}
              value={passwordConfirmation}
              onChange={(e) => setPasswordConfirmation(e.target.value)}
              placeholder="••••••••"
            />
            <button
              type="button"
              className={styles.togglePasswordBtn}
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
            >
              <FontAwesomeIcon icon={showConfirmPassword ? faEyeSlash : faEye} />
            </button>
          </div>
          {fieldErrors.password_confirmation && (
            <span className={styles.errorText}>{fieldErrors.password_confirmation[0]}</span>
          )}
        </div>

        <button
          type="submit"
          className={styles.submitBtn}
          disabled={submitting}
        >
          {submitting ? "Resetting..." : "Reset Password"}
        </button>
      </form>

      <div className={styles.dividerRow}>
        <span className={styles.dividerLine} />
        <span className={styles.dividerLabel}>Account Access</span>
        <span className={styles.dividerLine} />
      </div>

      <div className={styles.footerLinks}>
        <Link href="/login" className={styles.forgotLink}>
          Back to Sign In
        </Link>
        <Link href="/forgot-password" className={styles.forgotLink}>
          Resend reset link
        </Link>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className={styles.pageWrapper}>
      <Suspense
        fallback={
          <div className={styles.loginCard}>
            <p className={styles.brandSubtitle} style={{ textAlign: "center" }}>
              Loading...
            </p>
          </div>
        }
      >
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
