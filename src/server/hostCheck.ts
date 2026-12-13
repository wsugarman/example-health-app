import { isIP } from "node:net";
import type { RequestHandler } from "express";

/**
 * Checks a request's Host header the same way Vite's dev server does. Requests addressed to an
 * IP address, `localhost`, or `*.localhost` are allowed, plus any extra `allowedHosts`. An entry
 * that starts with "." also matches its subdomains, for example ".app.github.dev".
 *
 * This blocks DNS rebinding: a malicious website that points its own domain at 127.0.0.1 still
 * sends its domain in the Host header, so it can't use the app (and your Copilot sign-in) from
 * your browser.
 */
export function isHostAllowed(
  hostHeader: string | undefined,
  allowedHosts: readonly string[] = [],
): boolean {
  if (hostHeader === undefined) return true;
  const hostname = hostnameOf(hostHeader);
  if (!hostname) return false;
  if (isIP(hostname) !== 0) return true;
  if (hostname === "localhost" || hostname.endsWith(".localhost")) return true;
  return allowedHosts.some((allowed) => {
    const pattern = allowed.trim().toLowerCase();
    if (!pattern) return false;
    return pattern.startsWith(".")
      ? hostname === pattern.slice(1) || hostname.endsWith(pattern)
      : hostname === pattern;
  });
}

/** Rejects requests whose Host header isn't allowed (see {@link isHostAllowed}). */
export function requireAllowedHost(allowedHosts: readonly string[] = []): RequestHandler {
  return (req, res, next) => {
    if (isHostAllowed(req.headers.host, allowedHosts)) {
      next();
      return;
    }
    res.status(403).json({
      error: "This host is not allowed. Add it to ALLOWED_HOSTS in .env if you trust it.",
    });
  };
}

function hostnameOf(hostHeader: string): string | undefined {
  const value = hostHeader.trim().toLowerCase();
  if (value.startsWith("[")) {
    const end = value.indexOf("]");
    return end === -1 ? undefined : value.slice(1, end);
  }
  const hostname = value.replace(/:\d+$/, "");
  return /^[a-z0-9.-]+$/.test(hostname) ? hostname : undefined;
}
