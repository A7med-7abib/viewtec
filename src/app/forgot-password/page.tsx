"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ApiRequestError, authService } from "@/lib/api";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);
    try {
      const res = await authService.forgotPassword(email);
      setMessage(res.message || "Password reset instructions have been sent to your email.");
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Failed to send reset link.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-vh-100 d-flex align-items-center justify-content-center p-3 bg-light">
      <div className="card shadow-sm border-0" style={{ maxWidth: 440, width: "100%" }}>
        <div className="card-body p-4">
          <h1 className="h5 fw-bold mb-1">Forgot Password</h1>
          <p className="text-muted small mb-4">
            Enter your email address to receive a password reset link.
          </p>

          {message && <div className="alert alert-success small py-2">{message}</div>}
          {error && <div className="alert alert-danger small py-2">{error}</div>}

          <form onSubmit={handleSubmit}>
            <div className="mb-3">
              <label className="form-label small fw-semibold">Email Address</label>
              <input
                type="email"
                required
                className="form-control"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@viewtec.com.eg"
              />
            </div>
            <button
              type="submit"
              className="btn btn-success w-100 mb-3"
              disabled={submitting}
            >
              {submitting ? "Sending..." : "Send Reset Link"}
            </button>
            <div className="text-center">
              <Link href="/login" className="small text-decoration-none text-black">
                Back to Sign In
              </Link>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
