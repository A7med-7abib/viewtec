"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ApiRequestError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import type { UserRole } from "@/types/api";

export default function LoginPage() {
  const { login, backendOffline, locale, changeLocale } = useAuth();
  const [role, setRole] = useState<UserRole>("engineer");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      await login(email, password, role);
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setError(err.message);
        if (err.errors) setFieldErrors(err.errors);
      } else {
        setError("Login failed. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoRole: UserRole) => {
    setRole(demoRole);
    setEmail(
      demoRole === "engineer"
        ? "ahmed.mahmoud@viewtec.com.eg"
        : "nada.hassan@viewtec.com.eg"
    );
    setPassword("password123");
    setError(null);
  };

  return (
    <div
      className="min-vh-100 d-flex align-items-center justify-content-center p-3"
      style={{ background: "linear-gradient(135deg, #f8fafc 0%, #ecfdf5 100%)" }}
    >
      <div className="card shadow-sm border-0" style={{ maxWidth: 460, width: "100%" }}>
        <div className="card-body p-4 p-md-5">
          <div className="d-flex justify-content-end mb-2">
            <div className="btn-group btn-group-sm" role="group">
              <button
                type="button"
                className={`btn ${locale === "en" ? "btn-success" : "btn-outline-secondary"}`}
                onClick={() => void changeLocale("en")}
              >
                EN
              </button>
              <button
                type="button"
                className={`btn ${locale === "ar" ? "btn-success" : "btn-outline-secondary"}`}
                onClick={() => void changeLocale("ar")}
              >
                AR
              </button>
            </div>
          </div>
          <div className="text-center mb-4">
            <Image
              src="/Logo.png"
              alt="ViewTec Logo"
              width={140}
              height={48}
              style={{ width: "auto", height: "auto", maxHeight: 48 }}
            />
            <h1 className="h4 fw-bold mt-3 mb-1">ViewTec FieldOps</h1>
            <p className="text-muted small mb-0">
              Sign in with your account role to continue
            </p>
          </div>

          {backendOffline && (
            <div className="alert alert-warning small py-2">
              Backend server is currently unreachable. Ensure the API tunnel is running.
            </div>
          )}

          {error && (
            <div className="alert alert-danger small py-2" role="alert">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit}>
            <div className="mb-3">
              <label className="form-label small fw-semibold">Select Role</label>
              <div className="row g-2">
                {(["engineer", "admin"] as UserRole[]).map((r) => (
                  <div className="col-6" key={r}>
                    <button
                      type="button"
                      onClick={() => {
                        setRole(r);
                        setError(null);
                      }}
                      className={`btn w-100 py-2 text-capitalize ${
                        role === r ? "btn-success" : "btn-outline-secondary"
                      }`}
                    >
                      {r}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="mb-3">
              <label htmlFor="email" className="form-label small fw-semibold">
                Email Address
              </label>
              <input
                id="email"
                type="email"
                required
                className={`form-control ${fieldErrors.email ? "is-invalid" : ""}`}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@viewtec.com.eg"
              />
              {fieldErrors.email && (
                <div className="invalid-feedback">{fieldErrors.email[0]}</div>
              )}
            </div>

            <div className="mb-3">
              <div className="d-flex justify-content-between align-items-center mb-1">
                <label htmlFor="password" className="form-label small fw-semibold mb-0">
                  Password
                </label>
                <Link href="/forgot-password" className="small text-decoration-none">
                  Forgot password?
                </Link>
              </div>
              <input
                id="password"
                type="password"
                required
                className={`form-control ${fieldErrors.password ? "is-invalid" : ""}`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
              {fieldErrors.password && (
                <div className="invalid-feedback">{fieldErrors.password[0]}</div>
              )}
            </div>

            <button
              type="submit"
              className="btn btn-success w-100 py-2 fw-semibold"
              disabled={submitting}
            >
              {submitting ? "Signing in..." : "Sign In"}
            </button>
          </form>

          <hr className="my-4" />
          <div className="text-center">
            <p className="text-muted small mb-2">Seeded Demo Accounts</p>
            <div className="d-flex gap-2 justify-content-center">
              <button
                type="button"
                className="btn btn-sm btn-outline-success"
                onClick={() => fillDemo("engineer")}
              >
                Fill Engineer
              </button>
              <button
                type="button"
                className="btn btn-sm btn-outline-dark"
                onClick={() => fillDemo("admin")}
              >
                Fill Admin
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
