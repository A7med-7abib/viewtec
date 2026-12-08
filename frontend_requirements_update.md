# Frontend Team Requirements & API Integration Update

> [!IMPORTANT]
> All backend endpoints below are live under `/api/v1` and covered by automated tests + Scramble OpenAPI docs (`/docs/api`). Follow every section below in Next.js so UI visibility, form behavior, permissions, calendar, sales installments, and microphone voice inputs stay 100% synchronized with the backend.

---

## 1. Hide **Team** & **Products** Pages for Non-Admin Users

### What Changed on the Backend
- All `/api/v1/products*` and `/api/v1/admin/*` (including `/api/v1/admin/users*`) routes are strictly restricted to `role === "admin"` (`403 Forbidden` for any non-admin).
- **Note for Form Dropdowns:** Engineers still receive the active product catalog (`id`, `name`, `brand`, `sku`, `catalog_price`, `specializations`) inside `GET /api/v1/lookups` so they can select products in Demos, Visits, Sales, and Funnel forms without accessing `/products`.
- `GET /api/v1/auth/me` (and `POST /api/v1/auth/login`) now returns a `navigation` object on the user payload:

```json
{
  "data": {
    "id": 2,
    "role": "engineer",
    "navigation": {
      "show_team_page": false,
      "show_products_page": false,
      "show_admin_dashboard": false
    },
    "permissions": {
      "modules": {
        "centers": "view_and_edit",
        "doctors": "view_and_edit",
        "demos": "view_and_edit",
        "visits": "view_and_edit",
        "sales": "view_and_edit",
        "funnel": "view_and_edit",
        "trips": "view_and_edit",
        "tasks": "view_and_edit",
        "conferences": "view_and_edit"
      },
      "can_mark_installments_paid": false
    }
  }
}
```

### Frontend Action Items
1. **Sidebar / Navigation Menu:** Hide the **Team** and **Products** sidebar items whenever `user.role !== 'admin'` (or `!user.navigation.show_team_page` / `!user.navigation.show_products_page`).
2. **Next.js Route Guard / Middleware:** Redirect non-admin users away from `/team` and `/products` (e.g. redirect to `/dashboard`) if they attempt to visit the URL directly.
3. **Product Selects in Forms:** Always populate product `<select>` dropdowns on Sales, Demos, Visits, Centers, and Funnel from `GET /api/v1/lookups` (`lookups.products`), **never** by calling `GET /api/v1/products`.

---

## 2. Team Page — Full Engineer Permissions Control Panel (View Only vs. View & Edit + Mark Paid)

### What Changed on the Backend
Admins can now configure per-module access (`view_only` vs `view_and_edit`) plus installment collection authority (`can_mark_installments_paid`) for every engineer.
- **Default for new engineers:** All 9 workspace modules default to `"view_and_edit"`, and `can_mark_installments_paid` defaults to `false`.
- **Admins:** Always resolve to `"view_and_edit"` on all modules and `can_mark_installments_paid: true`.
- **Dedicated Endpoint:** `PUT /api/v1/admin/users/{userId}/permissions` (also accepted inside `POST /api/v1/admin/users` and `PUT /api/v1/admin/users/{userId}` under a `permissions` key).

#### Request Payload — `PUT /api/v1/admin/users/{userId}/permissions`
```json
{
  "modules": {
    "centers": "view_only",
    "doctors": "view_and_edit",
    "demos": "view_and_edit",
    "visits": "view_only",
    "sales": "view_only",
    "funnel": "view_and_edit",
    "trips": "view_and_edit",
    "tasks": "view_and_edit",
    "conferences": "view_only"
  },
  "can_mark_installments_paid": true
}
```

### Frontend Action Items
1. **Team Page Permissions UI:**
   - Add a **"Permissions"** button/tab on each engineer row/drawer (and optional permissions section in Add/Edit Engineer modal).
   - Render a clean 9-row module matrix (`Centers`, `Doctors`, `Demos`, `Visits`, `Sales`, `Sales Funnel`, `Transportation / Trips`, `Weekly Plan Tasks`, `Conferences & Events`) with a segmented toggle: **`View Only`** (`view_only`) vs **`View & Edit`** (`view_and_edit`).
   - Render a dedicated switch at the bottom/top under Financial Permissions: **"Allow marking installments & recording payments as paid"** (`can_mark_installments_paid`: boolean).
2. **Respecting `view_only` Across All Screens:**
   - Check `currentUser.permissions.modules[moduleKey] === 'view_and_edit'` (and record-level `item.can.update`) before showing:
     - Primary `+ Add / Record / Create` CTA buttons on list headers.
     - `Edit` buttons in drawers/tables.
     - Nested mutation buttons (e.g., adding/removing Center staff/products/competitors, completing/cancelling Weekly Plan tasks, moving Funnel stages, or adding Funnel notes).
   - If a module is `view_only`, render the screen in clean read-only mode (tables, filters, search, and detail drawers remain accessible).

---

## 3. Sales Page — Fix "Mark Installment as Paid" & Permission Restriction

### Root Cause & Backend Solution
Previously, clicking **"Mark paid"** on an individual installment row had no dedicated single-installment endpoint (only generic `POST /sales/{sale}/payments` which required manual amount entry + an `Idempotency-Key` header and allocated strictly FIFO). Additionally, payment collection was open to all engineers.

We added:
1. **New 1-Click Endpoint:** `POST /api/v1/sales/{saleId}/installments/{installmentId}/mark-paid`
   - Automatically calculates the exact remaining `outstanding_amount` of that specific installment, creates the `Payment` + `PaymentAllocation` atomically, marks the installment `paid`, recalculates `paid_total`, `balance`, `overdue_amount`, `next_due_date`, and `sale.status`, and syncs any linked Funnel Opportunity's `payment_status`.
   - Has a built-in server-side deterministic idempotency fallback if `Idempotency-Key` header is omitted (sending `Idempotency-Key: <uuid>` is still supported and recommended).
   - Optional JSON body:
     ```json
     {
       "channel": "bank_transfer",
       "paid_at": "2026-12-08",
       "notes": "Optional collection reference"
     }
     ```
     *(If `channel` or `paid_at` are omitted, the backend defaults to the sale's payment channel and current timestamp).*
2. **Strict Authorization (`markPaid` Policy):**
   - Both `POST /api/v1/sales/{sale}/installments/{installment}/mark-paid` and `POST /api/v1/sales/{sale}/payments` are **restricted to Admins + Engineers whose `permissions.can_mark_installments_paid === true`**.
   - Every `SaleResource` and `SaleScheduleResource` now returns `can.mark_paid: boolean`.
   - Every `InstallmentResource` now returns `can_mark_paid: boolean` (`true` only when the installment is not yet `paid` AND the logged-in user has permission).

### Frontend Action Items
1. **Wire the "Mark paid" Button:**
   - In the Installments Schedule modal/drawer, wire each row's **"Mark paid"** button to `POST /api/v1/sales/${saleId}/installments/${installment.id}/mark-paid`.
   - Update the local sale & schedule state straight from `response.data.sale` (which includes refreshed `installments` and `payments`, `paid_total`, `balance`, and `status`).
2. **Hide / Disable Collection Buttons for Unauthorized Engineers:**
   - Only render the **"Mark paid"** button on an installment row when `installment.can_mark_paid === true`.
   - Only render the **"Record payment"** button on the Sales page / drawer when `currentUser.permissions.can_mark_installments_paid === true` (or `sale.can.mark_paid === true`).

---

## 4. Map Input as Primary Location Lookup & Auto-Fill (Centers & Conferences)

### What Changed on the Backend
1. **Location Resolution Endpoint (`POST /api/v1/places/resolve`):**
   - Accepts **any** map input: a pasted Google Maps URL (`https://maps.google.com/...`, `https://www.google.com/maps/place/...`, `https://maps.app.goo.gl/...`), `"lat,lng"` coordinates, a `google_place_id`, or a search string:
     ```json
     { "input": "https://www.google.com/maps/place/Al+Watany+Eye+Hospital+Cairo/@30.087612,31.328245,17z" }
     ```
   - Returns normalized, pre-mapped fields for **both** Centers and Conferences:
     ```json
     {
       "data": {
         "google_place_id": "ChIJ...",
         "name": "Al Watany Eye Hospital",
         "venue": "Al Watany Eye Hospital",
         "address": "31 Gameat El-Dowal, Mohandessin, Giza",
         "phone": "+20 2 33482210",
         "lat": 30.087612,
         "lng": 31.328245,
         "map_url": "https://maps.google.com/...",
         "governorate_id": 2,
         "governorate_name": "Giza",
         "city": "Giza",
         "type": "private_hospital"
       }
     }
     ```
   - `GET /api/v1/places/search?q=` and `GET /api/v1/places/{placeId}` also return these same enriched fields (`venue`, `city`, `type`, `governorate_id`, `phone`, `address`, `lat`, `lng`, `map_url`).
2. **Unique Location Identity & Server-Side Auto-Fill Fallback:**
   - Both `centers` and `conferences` now enforce uniqueness on `google_place_id` AND normalized `map_url` (`map_url_hash`), preventing duplicate centers/venues for the same map location (`422` validation error on `google_place_id` or `map_url_hash`).
   - `conferences` now also stores and returns `google_place_id`, `lat`, and `lng`.
   - If a client submits `map_url` or `google_place_id` with blank `name`/`venue`/`governorate_id`/`city`, the backend automatically resolves and fills them before validation.

### Frontend Action Items
1. **Move Map Picker / Map Link Input to Position #1 (Top of Location Forms):**
   - **Add / Edit Center Form (Step 1):** Make **Location / Google Maps Picker (`map_url` + pin search modal)** the **first primary input at the top of the form**. When the user selects a pin/place or pastes a Google Maps URL (debounced call to `POST /api/v1/places/resolve` or `GET /api/v1/places/{placeId}`):
     - Auto-fill `name`, `type`, `governorate_id`, `phone`, `address`, `map_url`, `lat`, `lng`, and `google_place_id`.
   - **Add / Edit Conference Form (Location section / top):** Add the same **Google Maps Location Picker (`map_url` + pin button)** as the primary location field and auto-fill `venue` (from `data.venue` / `data.name`), `city` (from `data.city` / `data.governorate_name`), `address`, `contact` (if phone returned and empty), `map_url`, `lat`, `lng`, and `google_place_id`.
2. **Handle Duplicate Location Validation (`422`):**
   - Map backend validation errors on `map_url_hash` or `google_place_id` directly onto the Map Location input field (e.g., *"This location is already registered."*).

---

## 5. Automatic Calendar Display for Demos & Conferences/Events

### What Changed on the Backend
Weekly Plan private `tasks` stay clean and separate in the database (creating a Demo or Conference does **not** pollute the `tasks` table), while all calendar views now receive Demos and Conferences automatically:

1. **New Unified Calendar Endpoint (`GET /api/v1/calendar`):**
   - Query by week (`?week=2026-10-25`) OR arbitrary date range (`?from=2026-10-01&to=2026-10-31`), plus optional `engineer_id` or `scope=me|team`.
   - Returns:
     - `items`: Normalized per-day array ready to drop straight onto any calendar grid (`item_type: "task" | "demo" | "conference"`, `uid`, `source_id`, `date`, `start_time`, `end_time`, `all_day`, `title`, `subtitle`, `priority`, `status`, `engineer_id`, `engineer_name`, etc.). Multi-day demos and multi-day conferences are automatically expanded across each day in the requested window.
     - `tasks`, `demos`, `conferences`: Full resource arrays for opening detail drawers on click.
2. **Existing Endpoints Enriched Backward-Compatibly:**
   - `GET /api/v1/tasks?week=YYYY-MM-DD` (or `filter[from]` + `filter[to]`) now includes `calendar_demos` and `calendar_conferences` alongside `data` and `summary`.
   - `GET /api/v1/conferences/calendar?from=YYYY-MM-DD&to=YYYY-MM-DD` now also includes `demos` and per-day `demo_days`.

### Frontend Action Items
1. **Weekly Plan / Main Calendar Grid:**
   - Switch calendar fetching to `GET /api/v1/calendar?week=${weekStart}` (or render `calendar_demos` + `calendar_conferences` from `GET /api/v1/tasks?week=${weekStart}`).
   - Render `item_type === 'demo'` cards with a distinct Demo badge/accent and open the **Demo Details Drawer** when clicked.
   - Render `item_type === 'conference'` cards with the Event badge (`#0891B2`) and open the **Conference Details Drawer** when clicked.
   - Only show the task completion checkbox on `item_type === 'task'`.
2. **Cache / Query Invalidation (React Query / SWR):**
   - After `POST / PUT / DELETE` on `/api/v1/demos` or `/api/v1/conferences`, invalidate the `['calendar']`, `['tasks']`, and `['conferences', 'calendar']` query keys so newly created Demos and Events appear immediately on the calendar without a page reload.

---

## 6. Microphone / Voice Recording Buttons — Single-Language Fix Across All Forms

### Root Cause Found in Production Logs & DB
Inspecting `voice_transcriptions` rows in the database revealed why the **Doctor** record button produced clean single-language output while **Visits, Funnel Opportunities, and other forms** produced mixed bilingual/garbled output (e.g., Arabic mixed with English/Cyrillic/Latin words):
1. On forms other than Doctor, the frontend was **omitting the explicit `language` field** (or relying on `user.locale`, which defaulted to `"en"` even when the user spoke Arabic), AND browser `MediaRecorder` uploaded blobs typed as `video/webm` instead of `audio/webm`.
2. Non-Doctor forms sent non-canonical `context` names (such as `opportunities.interest_notes` or `tasks.title`), and the AI speech service returned mixed bilingual transcripts whenever `strict_language` / single-language prompt hints were not enforced.

### What Changed on the Backend
1. **MIME & Context Normalization:** `video/webm` is normalized to `audio/webm`, and all form context aliases (`opportunities.interest_notes`, `funnel.notes`, `tasks.notes`, `tasks.title`, `products.notes`, `sales.notes`, etc.) are mapped to canonical `<module>.<field>` targets. `Sale` (`sales.notes`) is now also registered in `VoiceTranscriptionLinker`.
2. **Smart Language Resolution:** `POST /api/v1/voice/transcriptions` normalizes locale tags (`ar-EG` → `ar`, `en-US` → `en`) and falls back to `Accept-Language` header before `user.locale`.
3. **Strict Single-Language AI Request + Sanitizer:** Outbound AI requests now send `language` (`ar` or `en`), `strict_language=true`, `task=transcribe`, and a strict single-language medical domain prompt, AND both sync responses and async webhook callbacks pass through `VoiceTranscriptionLinker::sanitizeSingleLanguageTranscript()` to strip mixed-script hallucinations.

### Frontend Action Items (Reusable `<VoiceMicButton />` Component)
Ensure **every** form's microphone button uses the exact same shared hook/component as the Doctor form with these rules:
1. **Always Send Explicit `language` (`"ar"` or `"en"`):**
   - Pass `formData.append('language', activeRecordingLang)` (`'ar'` or `'en'`, matching the user's selected mic language toggle or current UI locale — never omit it on Visits, Demos, Centers, Tasks, Trips, Sales, Conferences, or Funnel modals).
2. **Use Audio-Only `MediaRecorder` Constraints:**
   ```ts
   const stream = await navigator.mediaDevices.getUserMedia({
     audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }
   });
   const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
     ? 'audio/webm;codecs=opus'
     : 'audio/mp4';
   const recorder = new MediaRecorder(stream, { mimeType });
   ```
   *(Never request `video: true`, so the blob is pure `audio/webm` or `audio/mp4`).*
3. **Use Canonical `context` Values Per Form Field:**
   | Form / Modal | Field | `context` to send | `voice_transcription_field` on form save |
   |---|---|---|---|
   | Doctor | Notes | `doctors.notes` | `notes` |
   | Center | Notes / Requirements | `centers.notes` / `centers.requirements` | `notes` / `requirements` |
   | Visit | Findings & Notes | `visits.notes` | `notes` |
   | Demo | Notes / Outcome | `demos.notes` / `demos.outcome` | `notes` / `outcome` |
   | Task (Weekly Plan) | Note / Completion Notes | `tasks.note` / `tasks.completion_notes` | `note` / `completion_notes` |
   | Trip (Transport) | Notes | `trips.notes` | `notes` |
   | Sale | Notes | `sales.notes` | `notes` |
   | Conference | Notes / Description / Internal | `conferences.notes` / `conferences.description` / `conferences.internal_notes` | `notes` / `description` / `internal_notes` |
   | Funnel Opportunity | Notes / Requirements | `opportunities.notes` / `opportunities.requirements` | `notes` / `requirements` |
   | Funnel Add Note | Note Body | `opportunity_events.body` | `body` |
   | Product (Admin) | Description | `products.description` | `description` |
   | Team User (Admin) | Notes | `users.notes` | `notes` |
4. **Prevent Duplicate Text Appending:**
   - When polling `GET /api/v1/voice/transcriptions/{ulid}` completes before form submission, insert `data.transcript` into the textarea and pass `voice_transcription_id: ulid` + `voice_transcription_field` when submitting the form (the backend deduplicates automatically if the transcript text is already in the field).
