# Zephyr 2026 — Multi-URL Deployment & Architecture Guide

## Three Separately Addressable Interfaces

| Purpose | Route | Suggested Custom Subdomain | Access Control |
|---|---|---|---|
| Invitation Generator | `/admin/invitations` | `invites.zephyr2026.com/admin/invitations` | Authenticated School Admin Login |
| Guest Gate Check-In | `/check-in/:uniqueId?token=...` | `entry.zephyr2026.com/check-in/:uniqueId?token=...` | Server-verified QR Token + `CHECKIN_PIN` |
| Private Attendance | `/attendance` | `records.zephyr2026.com/attendance` | Authenticated School Admin Login |

## Environment Variables

Configure these variables on your server/Netlify environment (never expose server secrets in frontend `VITE_*` variables):

- `CHECKIN_PIN`: Registration desk security code (change from demonstration `1001` before the festival).
- `TOKEN_ENCRYPTION_SECRET`: 32+ character secret used to encrypt stored QR tokens and sign staff session tokens.
- `ADMIN_EMAILS`: Comma-separated list of authorized school administrator Google email addresses.
- `PUBLIC_INVITE_URL`: Base URL of the Invitation Generator site (e.g. `https://invites.zephyr2026.com`).
- `PUBLIC_CHECKIN_URL`: Base URL embedded into every generated QR code (e.g. `https://entry.zephyr2026.com`).
- `PUBLIC_ADMIN_URL`: Base URL of the Private Attendance portal (e.g. `https://records.zephyr2026.com`).

## Deploying Independently on Netlify + Supabase

1. Run `supabase/migrations/001_zephyr_2026.sql` in your Supabase SQL Editor to create tables, Row Level Security policies, and the `admit_guest_atomic` PostgreSQL function.
2. Deploy the repository to one or three Netlify sites pointing to the same codebase and database environment variables (`SUPABASE_SERVICE_ROLE_KEY`, `CHECKIN_PIN`, `PUBLIC_CHECKIN_URL`).
3. Map `invites.zephyr2026.com`, `entry.zephyr2026.com`, and `records.zephyr2026.com` to their respective Netlify sites; `PUBLIC_CHECKIN_URL` ensures every generated QR code always targets `entry.zephyr2026.com/check-in/...`.
