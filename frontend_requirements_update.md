# Frontend Team Requirements & API Integration Update

> [!IMPORTANT]
> All backend endpoints below are live under `/api/v1` and covered by automated tests + Scramble OpenAPI docs (`/docs/api`). Follow every section below in Next.js so navigation guards, forms, Sales Funnel state transitions, product cards, permissions, calendar, sales installments, and microphone voice inputs stay 100% synchronized with the backend.

---

## 1. Hide **Dashboard**, **Team**, & **Products** Pages for Non-Admin Users

### What Changed on the Backend
- `GET /api/v1/dashboard`, all `/api/v1/products*`, and all `/api/v1/admin/*` (including `/api/v1/admin/dashboard*` and `/api/v1/admin/users*`) are strictly restricted to `role === "admin"` (`403 Forbidden` for `engineer`).
- **Product Dropdowns & Funnel Catalog:** Engineers still receive active products (`id`, `name`, `brand`, `sku`, `catalog_price`, `specializations`) inside `GET /api/v1/lookups` (`lookups.products`) AND receive full Sales Funnel product cards + counters via `GET /api/v1/funnel/products`.
- `GET /api/v1/auth/me` (and `POST /api/v1/auth/login`) returns explicit `navigation` flags on the user resource:

```json
{
  "data": {
    "id": 2,
    "role": "engineer",
    "navigation": {
      "show_dashboard_page": false,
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
1. **Sidebar / Navigation Menu:** Hide **Dashboard**, **Team**, and **Products** for any non-admin user (`!user.navigation.show_dashboard_page`, `!user.navigation.show_team_page`, `!user.navigation.show_products_page`).
2. **Default Post-Login Route & Middleware Guard:**
   - When an **Admin** logs in, route to `/dashboard`.
   - When an **Engineer** logs in (or visits `/`, `/dashboard`, `/team`, or `/products`), redirect them to their primary operational page (e.g. `/funnel` or `/tasks` or `/visits`) — **never** call `GET /api/v1/dashboard` or `GET /api/v1/products` for an engineer session.
3. **Product Selects in Forms:** Populate product `<select>` dropdowns in Sales, Demos, Visits, Centers, and Funnel modals from `GET /api/v1/lookups` (`lookups.products`).

---

## 2. Visits Page — New **"Delivery"** Visit Type

### What Changed on the Backend
- Added `delivery` to `VisitType`:
  - **Value:** `"delivery"`
  - **English Label:** `"Delivery"`
  - **Arabic Label:** `"تسليم وتوريد"`
- Automatically returned inside `GET /api/v1/lookups` under `enums.visit_types` and accepted by `POST /api/v1/visits`, `PUT /api/v1/visits/{id}`, and `GET /api/v1/visits?filter[type]=delivery`.

### Frontend Action Items
1. **Visit Form & Filter Bar:** Ensure the Visit Type `<select>` / pill selector and the Visits list filter chips render `"delivery"` (`Delivery` / `تسليم وتوريد`) from `lookups.enums.visit_types` (do not rely on a hardcoded 4-item array).
2. **Badge Styling:** Add a distinct badge color/icon mapping for `visit.type === 'delivery'` on Visit rows and detail drawers.

---

## 3. Assigned Engineer Auto-Set From Logged-In Account Across All Forms

### What Changed on the Backend
Across **all creation endpoints**, `engineer_id` is now automatically set on the server from the authenticated session (`$request->user()->id`) for **all roles (Engineers and Admins)**, and any client-sent `engineer_id` field is ignored on create and locked to the existing owner on edit:
- `POST /api/v1/demos`
- `POST /api/v1/visits`
- `POST /api/v1/trips`
- `POST /api/v1/tasks`
- `POST /api/v1/sales`
- `POST /api/v1/opportunities` (and `POST /api/v1/opportunities/{id}/demo`, `POST /api/v1/opportunities/{id}/purchase`)

*(Exceptions left intentionally unchanged: Admin's explicit opportunity handover endpoint `POST /api/v1/opportunities/{id}/assign`, and Conferences' multi-attendee `participant_ids` list).*

### Frontend Action Items
1. **Remove `Assigned Engineer` `<select>` Dropdowns From Creation/Edit Modals:**
   - Across **Demos**, **Visits**, **Transportation / Trips**, **Weekly Plan Tasks**, **Sales**, and **Sales Funnel** creation/edit forms, replace the `engineer_id` `<select>` dropdown with a **read-only display chip/field** showing the logged-in account (`currentUser.name`, or `record.engineer.name` when editing an existing record), or omit the input field completely.
   - Keep the **Engineer Filter** dropdowns on list/table headers so users can still filter shared lists by engineer.

---

## 4. Products Simplification — Remove `status`, `in stock`, and `installed`

### What Changed on the Backend
- Removed `status`, `units_in_stock`, and `installed_count` from the `products` schema, `ProductResource`, `SaveProductRequest`, `GET /api/v1/lookups` (`lookups.products` and removed `lookups.enums.product_statuses`), and `GET /api/v1/funnel/products`.

### Frontend Action Items
1. **Admin Add / Edit Product Modal:** Remove the **Status** (`Available / Demo Unit / Archived`) select and **Units in Stock** numeric input, and remove `?filter[status]=...` from the Admin Products filter bar.
2. **Product Cards & Detail Drawers (Admin Products Page + Sales Funnel Products Tab):**
   - Remove the status badge (`Available` / `Demo Unit`), the `X in stock` chip, and the `Y installed` chip from all product cards and product detail modals.
   - Keep `name`, `brand`, `sku`, `serial_number`, `catalog_price`, `specializations`, `specs`, `description`, and `image_url`.

---

## 5. Sales Funnel Updates (Products Counter Fix, Initial Price, Stage Options, & State Updater Name)

### 5.1 Fix Products Tab Counter Stuck at `0` (`GET /api/v1/funnel/products`)
- **Why it was `0`:** `/api/v1/products` is admin-only, and `/api/v1/opportunities` is paginated per stage tab, so client-side counting over partial pages left product badges at `0`.
- **New Endpoint:** `GET /api/v1/funnel/products` (accessible to **both Engineers and Admins**; supports optional `?specialization_id=`, `?engineer_id=`, `?search=`).
- Each product item returns exact server-aggregated counts in a single query:
  ```json
  {
    "id": 1,
    "name": "NovaVision OCT-V8",
    "brand": "NovaVision",
    "sku": "VT-OCT-V8",
    "catalog_price": "1200000.00",
    "specializations": [{ "id": 1, "name_en": "Retina", "name_ar": "شبكية" }],
    "interest_count": 2,
    "demo_count": 1,
    "intent_count": 1,
    "open_count": 4,
    "lost_count": 1,
    "purchased_count": 2,
    "total_opportunities_count": 7,
    "counts": {
      "interest": 2,
      "demo": 1,
      "intent": 1,
      "open": 4,
      "lost": 1,
      "purchased": 2,
      "total": 7
    },
    "last_stage_changed_by": { "id": 3, "name": "Ahmed Mahmoud" }
  }
  ```
- **Frontend Action:** Fetch the Sales Funnel **Products** tab from `GET /api/v1/funnel/products` and render the badges below each product directly from `product.interest_count`, `product.lost_count`, and `product.purchased_count` (plus `demo_count` / `intent_count` if displayed). Also invalidate `['funnel', 'products']` whenever an opportunity is created or changes stage.

### 5.2 Require `initial_price` When Moving a Lead to `Interest`
- **Backend Rule:** `POST /api/v1/opportunities` now **requires** `initial_price` (`required`, `numeric`, `min:0`, `decimal:0,2`).
- The backend saves `initial_price` and automatically pre-fills `agreed_price` with `initial_price` (unless a separate `agreed_price` is sent), carrying it seamlessly into quotations and `POST /api/v1/opportunities/{id}/purchase`.
- **Frontend Action:** In the **"Move Lead to Interest" / "+ New Interest"** modal, add a required **Initial Price (EGP)** input (`initial_price`). Pre-fill it with the selected product's `catalog_price` when the engineer chooses a product so they can confirm or adjust the initial quoted price before submitting. Display `opportunity.initial_price` on Opportunity cards and detail drawers.

### 5.3 Updated "Change State" Button Options in `Interest` and `Demo`
- **`Interest` Stage (`stage === "interest"`):**
  - Change State options must be strictly: **`Demo` (`"demo"`), `Intent` (`"intent"`), `Fail` (`"fail"`)**.
  - `opportunity.allowed_transitions` now returns `["demo", "intent", "lost"]`.
- **`Demo` Stage (`stage === "demo"`):**
  - Change State options must be strictly: **`Interest` (`"interest"`), `Intent` (`"intent"`), `Fail` (`"fail"`)**.
  - `opportunity.allowed_transitions` now returns `["interest", "intent", "lost"]`.
- **Submitting `Fail` From the Change State Modal:**
  - When the user picks **`Fail`** (`"fail"` or `"lost"`), display the `lost_reason` dropdown (from `lookups.enums.lost_reasons`) + optional `lost_notes` / `lost_date`.
  - You can submit either to `POST /api/v1/opportunities/{id}/stage` with `{ "to_stage": "fail", "lost_reason": "...", "lost_notes": "..." }` OR to `POST /api/v1/opportunities/{id}/lost` — both are supported identically.

### 5.4 Display the Engineer Name Who Updated Every State Across All Sales Funnel Subpages
- **Backend Payload Additions:**
  - Every `OpportunityResource` (`Interest`, `Demo`, `Intent`, `Purchase`, `Fails` subpages & Lead History drawer) now includes:
    - `stage_changed_by`: `int | null`
    - `stage_changed_by_name`: `string | null` (e.g. `"Ahmed Mahmoud"`)
    - `stage_changed_by_user`: `{ "id": 3, "name": "Ahmed Mahmoud" } | null`
    - `stage_changed_at`: ISO-8601 timestamp
    - `updated_by_name` & `updated_by_user`: `{ "id": 3, "name": "Ahmed Mahmoud" } | null`
  - Every `Leads` item (`GET /api/v1/funnel/leads`) includes `last_stage_changed_by: { id, name } | null` and `last_updated_by: { id, name } | null`.
  - Every `Products` item (`GET /api/v1/funnel/products`) includes `last_stage_changed_by: { id, name } | null`.
  - Every timeline event (`events[]` on Opportunity detail & `timeline[]` on `GET /api/v1/funnel/leads/{type}/{id}/history`) includes `user: { id, name }`, `from_stage`, `to_stage`, and `created_at`.
- **Frontend Action:** On **every subpage** of Sales Funnel (`Leads`, `Products`, `Interest`, `Demo`, `Intent`, `Purchase`, `Fails`), display the engineer who performed the latest state update (e.g., *"State updated by **Ahmed Mahmoud** · 10m ago"* using `stage_changed_by_name` / `last_stage_changed_by.name`), and show `event.user.name` next to every state transition in the opportunity/lead timeline drawer.

---

## 6. Team Page — Full Engineer Permissions Control Panel (View Only vs. View & Edit + Mark Paid)

### Backend Contract
- **Endpoint:** `PUT /api/v1/admin/users/{userId}/permissions`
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
1. Render the 9-module segmented toggle (`view_only` vs `view_and_edit`) + `can_mark_installments_paid` switch on the Admin Team permissions panel.
2. Hide create/edit/mutation CTAs across any module where `currentUser.permissions.modules[moduleKey] === 'view_only'` (or `record.can.update === false`).

---

## 7. Sales Page — 1-Click "Mark Installment as Paid" & Permission Guard

### Backend Contract
- **Endpoint:** `POST /api/v1/sales/{saleId}/installments/{installmentId}/mark-paid`
- Optional body: `{ "channel": "bank_transfer", "paid_at": "2026-12-09", "notes": "..." }`.
- Restricted to Admins and Engineers with `permissions.can_mark_installments_paid === true`.
- Each `InstallmentResource` returns `can_mark_paid: boolean`; each `SaleResource` returns `can.mark_paid: boolean`.

### Frontend Action Items
1. Wire each installment row's **"Mark paid"** button to `POST /api/v1/sales/${saleId}/installments/${installment.id}/mark-paid` and refresh the drawer from `response.data.sale`.
2. Only render **"Mark paid"** when `installment.can_mark_paid === true`, and only render **"Record payment"** when `sale.can.mark_paid === true`.

---

## 8. Map Input as Primary Location Lookup & Auto-Fill (Centers & Conferences)

### Backend Contract
- `POST /api/v1/places/resolve` with `{ "input": "<Google Maps URL | lat,lng | placeId | query>" }` returns `{ google_place_id, name, venue, address, phone, lat, lng, map_url, governorate_id, governorate_name, city, type }`.
- `centers` and `conferences` enforce uniqueness on `google_place_id` and normalized `map_url` (`map_url_hash`).

### Frontend Action Items
1. Place the **Google Maps Location Picker / Link Input** first at the top of **Center** and **Conference** forms and auto-fill the remaining fields from `POST /api/v1/places/resolve`.
2. Surface `422` errors on `map_url_hash` or `google_place_id` directly on the Map input field.

---

## 9. Automatic Calendar Display for Demos & Conferences/Events

### Backend Contract
- `GET /api/v1/calendar?week=YYYY-MM-DD` (or `?from=YYYY-MM-DD&to=YYYY-MM-DD`) returns unified `items` (`item_type: "task" | "demo" | "conference"`), `tasks`, `demos`, and `conferences`.
- `GET /api/v1/tasks?week=YYYY-MM-DD` also includes `calendar_demos` and `calendar_conferences`.

### Frontend Action Items
1. Render `task`, `demo`, and `conference` items together on the calendar grid and invalidate `['calendar']` and `['tasks']` whenever a Demo or Conference is created, updated, or deleted.

---

## 10. Microphone / Voice Recording Buttons — Single-Language Rules Across All Forms

### Frontend Action Items (`<VoiceMicButton />`)
1. Always append explicit `language` (`"ar"` or `"en"`) to `POST /api/v1/voice/transcriptions` on **every** form (matching the Doctor form).
2. Request audio-only `getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })` with `audio/webm;codecs=opus` or `audio/mp4` (never `video/webm`).
3. Pass canonical `<module>.<field>` `context` values (`doctors.notes`, `centers.notes`, `visits.notes`, `demos.notes`, `tasks.note`, `trips.notes`, `sales.notes`, `conferences.notes`, `opportunities.notes`, `opportunity_events.body`, `products.description`, `users.notes`) and send `voice_transcription_id` + `voice_transcription_field` when saving the form.

---

## 11. Conferences & Events Daily Plan — Multiple Doctors Per Day (`+ Add another doctor`)

### What Changed on the Backend
In **Add / Edit Conference** (`POST /api/v1/conferences` and `PUT /api/v1/conferences/{id}`), each day inside `days[]` now supports **multiple doctors** (both existing CRM doctors via `doctor_id` AND typed custom doctor names via `doctor_name`, plus optional per-doctor `notes` alongside day-level `notes`):

#### Accepted Request Payload (`days[]`)
```json
{
  "days": [
    {
      "day_date": "2026-12-09",
      "doctors": [
        { "doctor_id": 1 },
        { "doctor_id": 4 },
        { "doctor_name": "Dr. Guest Speaker" }
      ],
      "notes": "Sessions, demos or follow-ups planned for this day..."
    }
  ]
}
```
*(For convenience, `days[].doctor_ids: [1, 4]`, `days[].doctor_names: ["..."]`, and legacy single `days[].doctor_id` are all accepted and normalized into `conference_day_doctors` in display order).*

#### Returned Day Payload (`ConferenceResource`, `GET /api/v1/conferences/calendar`, & `GET /api/v1/calendar`)
```json
{
  "id": 12,
  "day_date": "2026-12-09",
  "doctor_id": 1,
  "doctor_name": "Dr. Yasser Abdel Ghani, Dr. Amira Shawky, Dr. Guest Speaker",
  "doctor_ids": [1, 4],
  "doctor_names": [
    "Dr. Yasser Abdel Ghani",
    "Dr. Amira Shawky",
    "Dr. Guest Speaker"
  ],
  "doctors": [
    { "id": 101, "seq": 1, "doctor_id": 1, "doctor_name": "Dr. Yasser Abdel Ghani", "notes": null },
    { "id": 102, "seq": 2, "doctor_id": 4, "doctor_name": "Dr. Amira Shawky", "notes": null },
    { "id": 103, "seq": 3, "doctor_id": null, "doctor_name": "Dr. Guest Speaker", "notes": null }
  ],
  "notes": "Sessions, demos or follow-ups planned for this day..."
}
```

### Frontend Action Items
1. **Add / Edit Conference Modal (`DAILY PLAN` Day Cards):**
   - Under **Doctor name** on each `DAY N` card, render a repeatable list of doctor combobox inputs (`Select or type doctor name`) initialized with 1 row (or pre-filled from `day.doctors` when editing).
   - Add a **`+ Add another doctor`** button directly below the Doctor name input(s) to append another doctor input row to that day, and show a remove (`×`) button beside additional doctor rows when a day has 2+ rows.
   - On submit, map each day's filled doctor rows into `days[i].doctors`: send `{ doctor_id: selectedDoctor.id }` when chosen from the CRM dropdown, or `{ doctor_name: typedText.trim() }` when typed as free text.
2. **Conference Detail Drawer & Calendar Cards:**
   - Render `day.doctor_names` (or `day.doctors`) as clean doctor chips/badges on each day in the Conference detail drawer (and `day_doctor_names` / `day_doctor_name` on calendar day tooltips).
