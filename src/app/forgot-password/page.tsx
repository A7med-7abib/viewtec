"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { config } from "@fortawesome/fontawesome-svg-core";
import "@fortawesome/fontawesome-svg-core/styles.css";
config.autoAddCss = false;

import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleCheck, faCircleExclamation } from "@fortawesome/free-solid-svg-icons";
import { ApiRequestError, authService } from "@/lib/api";
import formImg from "@/assets/Logo.png";
import styles from "../login/login.module.css";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      const res = await authService.forgotPassword(email.trim());
      setMessage(res.message || "Password reset instructions have been sent to your email.");
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setError(err.message);
        if (err.errors) setFieldErrors(err.errors);
      } else {
        setError("Failed to send reset link.");
      }
    } finally {
      setSubmitting(false);
    }
  };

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
            <h1 className={styles.brandTitle}>Forgot Password</h1>
          </div>
          <p className={styles.brandSubtitle}>
            Enter your account email and we will send you a password reset link
          </p>
        </div>

        {message && (
          <div className={`${styles.alertBanner} ${styles.alertSuccess}`} role="status">
            <FontAwesomeIcon icon={faCircleCheck} className={styles.alertIcon} />
            <div className={styles.alertContent}>
              <span className={styles.alertTitle}>Reset Link Sent</span>
              <span>{message}</span>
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
            <label htmlFor="forgot-email" className={styles.label}>
              Email Address
            </label>
            <input
              id="forgot-email"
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

          <button
            type="submit"
            className={styles.submitBtn}
            disabled={submitting}
          >
            {submitting ? "Sending..." : "Send Reset Link"}
          </button>
        </form>

        <div className={styles.dividerRow}>
          <span className={styles.dividerLine} />
          <span className={styles.dividerLabel}>Account Access</span>
          <span className={styles.dividerLine} />
        </div>

        <div className={styles.footerCentered}>
          <Link href="/login" className={styles.forgotLink}>
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
