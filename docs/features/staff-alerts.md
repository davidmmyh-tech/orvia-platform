# Staff alerts

**Apps:** api, admin
**Status:** built 2026-12-13 (plan 08, step 0). Raised today by AI only: the gate, and the cost accounting (a model's price changed or could not be read, a call above its hold, a call the provider refused, a gap with the provider's bill).

## Purpose

Something needs staff now, and nobody is looking at the page that shows it. An alert is a short, typed notice: it is emailed once and stays above every admin page until an admin dismisses it. Any module can raise one.

## Main flow

```mermaid
sequenceDiagram
    participant M as a module (AI gate)
    participant S as StaffAlerts
    participant E as EMAIL_PROVIDER port
    participant A as admin
    M->>S: raise(kind, key, detail)
    S->>S: save, unless the key exists
    S->>E: one email to ALERT_EMAIL
    A->>S: alerts_list (every minute)
    A->>S: alerts_dismiss
    S->>S: audit alert.dismissed
```

- **The key makes an alert happen once.** The raiser builds it from the kind and what it is about, for example `ai_daily_cap_reached:2026-12-13`. Raising the same key again does nothing.
- **Detail is numbers and codes only:** amounts, a provider name, an error code. Never customer content or personal data. The admin turns the kind and the detail into words.
- **The email** goes to `ALERT_EMAIL`, in English, straight through the email port, not through customer notifications. Unset, there is no email and the banner is the only notice. An email that fails is tried again every hour.
- **Dismissing is for everyone:** one admin dismisses, and the alert leaves every admin's banner. It does not fix the cause; the same condition alerts again under its next key.
- Editors do not see alerts.

To add a kind: add it to `STAFF_ALERT_KINDS`, give it an email subject and text in `alert-email.ts`, and its words in the admin's `alert-text.ts`.

## Routes

| Endpoint | operationId | Who may call it |
| --- | --- | --- |
| `GET /v1/admin/alerts` | `alerts_list` | staff, `admin` |
| `POST /v1/admin/alerts/{alertId}/dismiss` | `alerts_dismiss` | staff, `admin` |

No page of its own: the banner sits in the admin layout.

## Actions

| Action | Where, who | Calls | While waiting | Result, errors |
| --- | --- | --- | --- | --- |
| Dismiss an alert | banner, **Dismiss**; `admin` | `alerts_dismiss` | leaves at once | audited; comes back with the error if refused. `not_found`, `forbidden` |

## Data

`StaffAlert`: the kind, the key (unique), the detail, when it was raised, emailed and dismissed, and by whom. Removed 365 days after it was raised (rule `alerts.staff_alerts`).

## Admin monitoring and controls

- **Audit:** `alert.dismissed` with the kind.
- **Log:** `alert.raised`, `alert.emailed`, `alert.email_failed`.
- No flag: an alert is how staff hear about a problem, and it is never switched off.
