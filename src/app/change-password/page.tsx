"use client";

import React, { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faEye, faEyeSlash } from "@fortawesome/free-solid-svg-icons";
import { ApiRequestError, authService, emitToast } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import formImg from "@/assets/form.png";
import styles from "../login/login.module.css";

export default function ChangePasswordPage() {
  const router = useRouter();
  const { refreshAuth } = useAuth();
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    if (password !== passwordConfirmation) {
      setFieldErrors({ password_confirmation: ["Passwords do not match."] });
      return;
    }

    setSubmitting(true);
    try {
      await authService.updatePassword({
        current_password: currentPassword || undefined,
        password,
        password_confirmation: passwordConfirmation,
      });
      emitToast("success", "Password updated successfully.");
      await refreshAuth();
      router.replace("/");
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setError(err.message);
        if (err.errors) setFieldErrors(err.errors);
      } else {
        setError("Failed to update password.");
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
            <h1 className={styles.brandTitle}>ViewTec Company</h1>
          </div>
          <p className={styles.brandSubtitle}>
            You must update your password before accessing the workspace
          </p>
        </div>

        {error && (
          <div className="alert alert-danger small py-2 mb-3" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className={styles.formGroup}>
            <label htmlFor="current-password" className={styles.label}>
              Current Password
            </label>
            <div className={styles.inputWrapper}>
              <input
                id="current-password"
                type={showCurrentPassword ? "text" : "password"}
                autoComplete="current-password"
                className={`${styles.input} ${styles.inputWithToggle} ${
                  fieldErrors.current_password ? styles.inputInvalid : ""
                }`}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
              />
              <button
                type="button"
                className={styles.togglePasswordBtn}
                onClick={() => setShowCurrentPassword((prev) => !prev)}
                aria-label={showCurrentPassword ? "Hide current password" : "Show current password"}
              >
                <FontAwesomeIcon icon={showCurrentPassword ? faEyeSlash : faEye} />
              </button>
            </div>
            {fieldErrors.current_password && (
              <span className={styles.errorText}>{fieldErrors.current_password[0]}</span>
            )}
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="new-password" className={styles.label}>
              New Password
            </label>
            <div className={styles.inputWrapper}>
              <input
                id="new-password"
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
                aria-label={showPassword ? "Hide new password" : "Show new password"}
              >
                <FontAwesomeIcon icon={showPassword ? faEyeSlash : faEye} />
              </button>
            </div>
            {fieldErrors.password && (
              <span className={styles.errorText}>{fieldErrors.password[0]}</span>
            )}
          </div>

          <div className={styles.formGroup}>
            <label htmlFor="confirm-new-password" className={styles.label}>
              Confirm New Password
            </label>
            <div className={styles.inputWrapper}>
              <input
                id="confirm-new-password"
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
                aria-label={
                  showConfirmPassword ? "Hide confirm password" : "Show confirm password"
                }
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
            {submitting ? "Updating..." : "Update Password"}
          </button>
        </form>
      </div>
    </div>
  );
}
