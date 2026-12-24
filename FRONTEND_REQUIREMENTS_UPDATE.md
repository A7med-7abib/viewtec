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

## 2. Visits Page — **"Delivery"** Visit Type & **"None"** Device Option

### What Changed on the Backend
1. **`"delivery"` Visit Type:** Returned in `GET /api/v1/lookups` under `enums.visit_types` (`"Delivery"` / `"تسليم وتوريد"`).
2. **Device Can Be `"None"`:** `POST /api/v1/visits` and `PUT /api/v1/visits/{id}` accept `product_id: null` (as well as `""`, `"none"`, `0`) when no device is involved in the visit, and `VisitResource` returns `product_id: null`, `product: null`, and `device_label: "None"` (`"بدون جهاز"` in Arabic).

### Frontend Action Items
1. **Visit Type Selector & Filters:** Render all options dynamically from `lookups.enums.visit_types` (including `"delivery"`).
2. **Visit Device Dropdown:** Add a **`None`** option (`value=""` → sends `product_id: null`) at the top of the Device `<select>` in the Add/Edit Visit modal, and render `visit.device_label` (`"None"` / `"—"`) on Visit rows and detail drawers when `visit.product_id === null`.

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

## 7. Sales Page — Read-Only `Paid` / `Due` Schedule Badges, 1-Click "Mark as Paid", Automatic Click Timestamp, & Admin-Only "Paid In" Date

### Backend Contract
- **Non-Editable `Paid` / `Due` Status in Create / Update / Preview Sale (`installments` Prohibited):**
  - `POST /api/v1/sales`, `PUT /api/v1/sales/{saleId}`, `POST /api/v1/sales/preview`, and `POST /api/v1/opportunities/{id}/purchase` strictly **prohibit** `installments` in the request payload (`422`) and return `is_status_editable: false` on every installment row. Installment `Paid` / `Due` statuses **cannot** be toggled or edited inside the Create Sale or Update Sale form.
- **1-Click Endpoint:** `POST /api/v1/sales/{saleId}/installments/{installmentId}/mark-paid`
- Optional body: `{ "channel": "bank_transfer", "notes": "..." }`.
- **Automatic Click Timestamp (`paid_at` / `paid_in`):** The backend **automatically records the exact server timestamp when clicked** (`CarbonImmutable::now()`) into `installments.paid_at` — manual/client `paid_at` input is ignored on `mark-paid`. Once `paid`, an installment is permanently locked and cannot be reverted to `Due`.
- **Admin-Only `"Paid in"` Date Visibility:**
  - Every user can still see the scheduled `due_date` (`YYYY-MM-DD`) on installments.
  - **`paid_at` (ISO-8601) and `paid_in` (`YYYY-MM-DD`) on `InstallmentResource` are returned ONLY when `user.role === "admin"`** (both fields return `null` for non-admin engineers!).
- Restricted to Admins and Engineers with `permissions.can_mark_installments_paid === true` (`installment.can_mark_paid: boolean`, `sale.can.mark_paid: boolean`).

### Frontend Action Items
1. **Make `✓ Paid` and `Due` Strictly Non-Editable Badges in Create / Update Sale (`4 Payment schedule`):**
   - Inside the **Create Sale / Update Sale modal (`4 Payment schedule` section)**, change the `✓ Paid` and `Due` pills from clickable `<button>` toggles to **read-only, non-clickable `<span>` status badges** (remove `onClick` toggling completely, and remove per-row editable channel dropdowns inside the schedule preview if they were mutating local paid state). Do **not** send `installments` in `POST /api/v1/sales` or `PUT /api/v1/sales/${saleId}`.
2. **1-Click "Mark as Paid" Only in Sale View / Schedule Drawer (One-Way & Locked Once Paid):**
   - In the **Sale Details / Installments Schedule drawer** (after a sale is created), render `✓ Paid` as a static read-only badge (`disabled` / non-clickable), and only render the **"Mark as Paid"** button on unpaid installments when `installment.can_mark_paid === true`, wired to `POST /api/v1/sales/${saleId}/installments/${installment.id}/mark-paid`.
3. **Admin-Only `"Paid in"` Column / Badge:** In the Payment Plan / Installments Schedule table, show the **`Paid in`** date (`installment.paid_in` / formatted `installment.paid_at`) **only for Admin users** (`currentUser.role === 'admin'`). Non-admin users must only see the installment status (`Paid` / `Pending` / `Overdue`), amount, and scheduled `due_date`.
4. Only render **"Record payment"** when `sale.can.mark_paid === true`.

---

## 8. Map Button & Location Auto-Fill — Fill ONLY `(Name, Address, Governorate)` + Required Unique `map_url` on Centers

### What Changed on the Backend
1. **Map Search & Resolve Always Enabled (`features.places === true`):**
   - `GET /api/v1/places/search?q=...`, `GET /api/v1/places/{placeId}`, and `POST /api/v1/places/resolve` now work out-of-the-box even when `GOOGLE_PLACES_KEY` is not set (automatically falling back to OpenStreetMap Nominatim Egypt search & reverse-geocoding, and expanding multi-hop `maps.app.goo.gl` short links).
2. **Strict 3-Field Auto-Fill (`name`, `address`, `governorate_id` ONLY):**
   - Places endpoints and server-side fallback now return **ONLY** `{ google_place_id, name, venue, address, lat, lng, map_url, governorate_id, governorate_name, city }`.
   - **`type` and `phone` are NEVER auto-filled** — the user fills `type` and all remaining fields manually.
3. **`map_url` Required & Unique on Centers (Shared Allowed on Conferences):**
   - On **Centers** (`POST / PUT /api/v1/centers`): `map_url` is now **required** (`required`, `url`) and **strictly unique** across all centers (`422` validation error returned directly on `errors.map_url`: *"This map location link is already registered to another center."*).
   - On **Conferences**: `map_url` remains optional and **non-unique** so multiple conferences over the year can share the same hotel/convention hall.

### Frontend Action Items
1. **Enable the Map Picker Button & Link Input:** Ensure the Map Search / Pin Picker button is enabled (`lookups.features.places` is now `true`). When the user searches/picks a location or pastes a Google Maps URL (calling `POST /api/v1/places/resolve` or `GET /api/v1/places/search?q=`):
   - On **Center Form**: auto-fill **ONLY `name`, `address`, and `governorate_id`** (plus `map_url`, `lat`, `lng`, `google_place_id`). Leave `type`, `requirements`, `notes`, `staff`, etc. untouched for the user to fill!
   - On **Conference Form**: auto-fill **ONLY `venue`, `address`, and `city`** (plus `map_url`, `lat`, `lng`, `google_place_id`).
2. **Mark `Map Link (map_url)` as Required (`*`) on Add/Edit Center:** Validate that `map_url` is present before submitting Center Step 1, and display backend `422` `errors.map_url` inline under the Map Link field.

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

## 11. Conferences & Events Daily Plan — Multiple Doctors, Doctor Phone Number, & Interested Checkbox

### What Changed on the Backend
In **Add / Edit Conference** (`POST /api/v1/conferences` and `PUT /api/v1/conferences/{id}`), each doctor row inside `days[].doctors[]` now supports:
- `doctor_id` (existing CRM doctor) OR `doctor_name` (typed custom doctor name)
- **`doctor_phone`** (`string | null`, max 50 — if a CRM `doctor_id` is selected and `doctor_phone` is left blank, the backend automatically populates it from `doctors.phone`; if typed, saves the typed number)
- **`is_interested`** (`boolean`, default `false` — Interested vs. Not Interested checkbox)

#### Accepted Request Payload (`days[]`)
```json
{
  "days": [
    {
      "day_date": "2026-12-12",
      "doctors": [
        {
          "doctor_id": 1,
          "doctor_phone": "+20 101 448 9021",
          "is_interested": true
        },
        {
          "doctor_name": "Dr. Guest Speaker",
          "doctor_phone": "+20 109 888 7766",
          "is_interested": false
        }
      ],
      "notes": "Sessions, demos or follow-ups planned for this day..."
    }
  ]
}
```

#### Returned Day Payload (`ConferenceResource`, `GET /api/v1/conferences/calendar`, & `GET /api/v1/calendar`)
```json
{
  "id": 12,
  "day_date": "2026-12-12",
  "doctor_id": 1,
  "doctor_name": "Dr. Amira Shawky, Dr. Guest Speaker",
  "doctor_phone": "+20 101 448 9021",
  "is_interested": true,
  "doctor_ids": [1],
  "doctor_names": ["Dr. Amira Shawky", "Dr. Guest Speaker"],
  "doctors": [
    {
      "id": 101,
      "seq": 1,
      "doctor_id": 1,
      "doctor_name": "Dr. Amira Shawky",
      "doctor_phone": "+20 101 448 9021",
      "is_interested": true,
      "notes": null
    },
    {
      "id": 102,
      "seq": 2,
      "doctor_id": null,
      "doctor_name": "Dr. Guest Speaker",
      "doctor_phone": "+20 109 888 7766",
      "is_interested": false,
      "notes": null
    }
  ],
  "notes": "Sessions, demos or follow-ups planned for this day..."
}
```

### Frontend Action Items
1. **Add / Edit Conference Modal (`DAILY PLAN` Day Cards):**
   - For each doctor row under a Day card (with **`+ Add another doctor`** to add more rows), render 3 inputs side-by-side:
     1. **Doctor Name** (`Select or type doctor name` — when an existing CRM doctor is picked, auto-populate the row's **Doctor Phone** input with that doctor's `phone` so the user sees it immediately and can edit if needed).
     2. **Doctor Number / Phone** (`doctor_phone`, text/tel input).
     3. **Interested Checkbox** (`is_interested`: boolean checkbox labeled **"Interested"**; unchecked = Not Interested).
2. **Conference Detail Drawer:** Render each day's `doctors[]` showing `doctor_name`, `doctor_phone`, and an **Interested** / **Not Interested** badge (`doc.is_interested`).

---

## 12. Centers & Center Staff Updates + Fix "Record Demo" in Center View Details

### What Changed on the Backend
1. **Removed Center Main `phone` Field:** Dropped `centers.phone` completely (`CenterResource` no longer has `phone`; staff member phones remain in `center.staff[].phone`).
2. **Removed Staff `department` Field:** Dropped `center_staff.department` and removed `lookups.enums.center_staff_departments`.
3. **Updated Staff `position` Options (`lookups.enums.center_staff_positions`):**
   - **Removed:** `doctor`, `surgeon`, `nursing_assistant`.
   - **Added:** `owner` (`"Owner"` / `"مالك"`) and `sharer` (`"Sharer"` / `"شريك / مساهم"`).
4. **Editable Staff List Directly on Center (`PUT /api/v1/centers/{centerId}/staff`):**
   - In addition to individual `POST /api/v1/centers/{centerId}/staff`, `PUT /api/v1/centers/{centerId}/staff/{staffId}`, and `DELETE /api/v1/centers/{centerId}/staff/{staffId}`, users with `center.can.edit_staff === true` can now bulk-save edits to the entire staff list directly from the Center Details Drawer via:
     ```http
     PUT /api/v1/centers/{centerId}/staff
     ```
     ```json
     {
       "staff": [
         { "id": 5, "name": "Dr. Mahmoud", "phone_cc": "+20", "phone": "1001112233", "position": "owner", "email": null },
         { "name": "Mr. Karim", "phone_cc": "+20", "phone": "1004445566", "position": "sharer" }
       ]
     }
     ```
5. **Fixed "Record Demo" From Center Details (`POST /api/v1/centers/{centerId}/demos`):**
   - Added `POST /api/v1/centers/{centerId}/demos` (automatically binds `center_id` to `{centerId}`), `center.can.record_demo: boolean` on `CenterResource`, and `busy_demo_product_ids: number[]` on `GET /api/v1/centers/{centerId}/summary`.

### Frontend Action Items
1. **Add / Edit Center Form & Center Details Drawer:**
   - Remove the main **Center Phone** input from Step 1 and remove Center main phone from Center cards/drawers.
   - Remove the **Department** select from Center Staff rows (Step 2 & Staff drawer) and populate **Position** strictly from `lookups.enums.center_staff_positions` (which now includes `Owner` and `Sharer` and excludes `Doctor`, `Surgeon`, `Nursing Assistant`).
2. **Inline Staff List Editing in Center View Details Drawer:**
   - When `center.can.edit_staff === true`, show **`+ Add Staff`**, **`Edit`**, and **`Delete`** controls inside the **"Staff & team members"** section of the Center View Details drawer (calling `POST / PUT / DELETE /api/v1/centers/${center.id}/staff...` or bulk `PUT /api/v1/centers/${center.id}/staff`).
3. **Fix `"Record demo"` Button in Center View Details Drawer:**
   - Instead of merely navigating to `/demos` and closing the drawer, clicking **"Record demo"** in the Center View Details drawer (shown when `center.can.record_demo === true`) must **open the Record Demo modal directly with `center_id` pre-selected to `center.id`** (submitting to `POST /api/v1/centers/${center.id}/demos` or `POST /api/v1/demos`).

---

## 13. Scheduled Demo Product Lock (Superseded by Section 16 Below)

> [!IMPORTANT]
> **Superseded by Section 16:** Products with active demos must **NOT** be disabled in the Product `<select>`. Instead, see **Section 16** below for sequential demo scheduling (`start_date >= next_available_demo_date`), system-controlled `scheduled` / `postponed` assignment, required `end_date`, and automatic `end_date = today` on `completed` / `cancelled`.

---

## 14. Doctors Page — Optional Visiting Days & Unique Phone Number

### What Changed on the Backend
1. **Visiting Days No Longer Required:** `workplaces.*.days` on `POST /api/v1/doctors` and `PUT /api/v1/doctors/{id}` is now **optional (`nullable`)**. Omitting `days` or sending `days: []` saves `days_bitmask: 0` (`day_codes: []`).
2. **Unique Doctor Phone Number:** `doctors.phone` is normalized (e.g. `0100 555 6677`, `+20 100 555 6677`, and `+20-100-555-6677` all normalize to `+201005556677`) and enforced as **strictly unique** across all doctors (`422` validation error returned directly on `errors.phone`: *"This phone number is already registered to another doctor."*).

### Frontend Action Items
1. **Add / Edit Doctor Modal:** Remove the required `*` validation on **Visiting Days** when linking a workplace center — allow saving a doctor workplace with 0 selected days, and render `"No specific days"` / `"—"` when `workplace.day_codes.length === 0`.
2. **Doctor Phone Validation:** Surface backend `422` `errors.phone` inline beneath the Doctor Phone input whenever a duplicate phone number is entered.

---

## 15. Backend Exports Across All Pages (Immediate Ready Response & Proxy-Safe Signed Blob Downloads)

### What Changed on the Backend
1. **Immediate `200 OK` Export Generation Without Waiting for a Queue Worker:**
   - Whenever `QUEUE_CONNECTION` is not `redis` (e.g., local/staging `database` or `sync` without Horizon running), every export endpoint now executes `BuildExport` inline and returns **`200 OK`** immediately with `data.status = "completed"`, `data.download_url`, and `data.download_path` (instead of hanging in `202` `status = "pending"`).
   - When Redis Horizon (`QUEUE_CONNECTION=redis`) is active in production, endpoints return `202 Accepted` (`status = "pending"`) for `GET /api/v1/exports/{id}` polling — and `GET /api/v1/exports/{id}` also self-heals any stuck `pending` export inline if no worker picked it up yet.
2. **Proxy / Ngrok / Localhost Safe Relative Signed URLs (`signed:relative`):**
   - Switched `/api/v1/exports/{export}/download` (and `/api/v1/products/{product}/image`) to relative HMAC signature verification (`signed:relative`) and added **`data.download_path`** (e.g. `"/api/v1/exports/42/download?expires=...&signature=..."`) alongside `data.download_url`.
   - Downloads no longer fail with `403 Invalid signature` when `APP_URL` is an ngrok tunnel while the frontend calls `localhost:8000` / `127.0.0.1:8000` (or behind HTTPS-to-HTTP reverse proxies).
3. **CORS `Content-Disposition` Header Exposed:**
   - Added `Content-Disposition` to `exposed_headers` in `config/cors.php` so `apiClient.get(..., { responseType: "blob" })` can read server-supplied filenames (`viewtec-{type}-{id}.xlsx` / `.pdf`).
4. **Full Suite of 10 Backend Export Endpoints:**
   - `GET /api/v1/doctors/export?format=xlsx` (`doctors`)
   - `GET /api/v1/centers/export?format=xlsx` (`centers`)
   - `GET /api/v1/trips/export?format=xlsx|pdf&month=YYYY-MM&engineer_id={id}` (`transport`, private to logged-in engineer unless Admin)
   - `GET /api/v1/sales/export?format=xlsx&month=YYYY-MM&engineer_id={id}` (`sales`)
   - `GET /api/v1/demos/export?format=xlsx&month=YYYY-MM` (`demos`)
   - `GET /api/v1/visits/export?format=xlsx&month=YYYY-MM&engineer_id={id}` (`visits`, private to logged-in engineer unless Admin)
   - `GET /api/v1/conferences/export?format=xlsx` (`conferences`)
   - `GET /api/v1/opportunities/export?format=xlsx` (`opportunities` / Sales Funnel)
   - `GET /api/v1/admin/users/export?format=xlsx` (`team`, Admin only)
   - `GET /api/v1/admin/dashboard/export?range=this_month|last_month|quarter|ytd&format=xlsx` (`admin_overview`, Admin only)

### Frontend Action Items
1. **Prefer `data.download_path` in `useAsyncExport.ts`:**
   - When `data.status === "completed"`, pass `data.download_path ?? data.download_url` to `apiClient.get(path, { responseType: "blob" })` so the download always routes through `apiClient`'s configured `baseURL` and credentials regardless of `APP_URL`.
2. **Wire Backend Export Endpoints on Remaining Pages:**
   - Sales, Demos, Visits, Events/Conferences, Sales Funnel, and Admin Dashboard can now all call their native backend `.xlsx` endpoints above (keeping client CSV fallback only as an offline safety net).

---

## 16. Sequential Product Demo Scheduling, System-Only `Scheduled` / `Postponed` Status, and Auto `End Date` on Close

### What Changed on the Backend
1. **Sequential Queuing on the Same Product (`Scheduled` → `Postponed` → `Postponed`):**
   - Users **can** schedule the same product even while it already has an active (`scheduled` or `postponed`) demo, **provided** the new demo's `start_date` is **on or after (`>=`)** the `end_date` of the latest active (`scheduled` or `postponed`) demo for that product.
   - When no active demo exists for the product, the backend automatically sets `status = "scheduled"`.
   - When an active (`scheduled` or `postponed`) demo already exists for the product and `start_date >= latest_end_date`, the backend automatically sets **`status = "postponed"`** (both on `POST /api/v1/demos`, `POST /api/v1/centers/{center}/demos`, and Sales Funnel `POST /api/v1/opportunities/{opportunity}/demo`).
   - If `start_date < latest_end_date`, the backend rejects with `422` on `errors.start_date` (*"This product already has an active demo ending on YYYY-MM-DD. Choose a start date on or after YYYY-MM-DD."*).
   - Existing `postponed` demos remain `postponed` (they do **not** auto-promote when an earlier demo finishes), and any subsequent demo added while a `postponed` demo is active must likewise have `start_date >= that postponed demo's end_date` and is assigned `status = "postponed"`.
2. **User Cannot Select `Postponed` (`Scheduled` vs `Postponed` Is System-Only):**
   - Submitting `status: "postponed"` on any create or update demo endpoint returns `422` on `errors.status`.
   - `GET /api/v1/lookups` now exposes `enums.demo_user_statuses` containing **only** `[{"value": "completed", "label": "Completed"}, {"value": "cancelled", "label": "Cancelled"}]` (while `enums.demo_statuses` retains all 4 statuses for table filter tabs and status badges).
   - `DemoResource` exposes `is_status_system_managed: boolean` and `allowed_user_statuses: ["completed", "cancelled"]`.
3. **Required `End Date` on Active Demos:**
   - `end_date` (`>= start_date`) is required in the Record Demo / Schedule Demo UI (if omitted by an API caller, the backend defaults `end_date = start_date`).
4. **Automatic `End Date = Today` When Status Changes to `Completed` or `Cancelled`:**
   - Whenever a user changes a demo's status to **`completed`** or **`cancelled`** (via `PUT /api/v1/demos/{id}` or Sales Funnel `POST /api/v1/opportunities/{id}/demo-outcome`), the backend automatically sets **`end_date` to the current server date (`YYYY-MM-DD`)**, even if that date is earlier than the originally planned `start_date` or `end_date`.
5. **Per-Product Availability Metadata Exposed:**
   - `GET /api/v1/lookups` → each item in `products[]` now includes:
     ```json
     {
       "has_active_demo": true,
       "active_demo_status": "scheduled",
       "next_available_demo_date": "2026-12-20"
     }
     ```
   - `GET /api/v1/lookups`, `GET /api/v1/demos`, and `GET /api/v1/centers/{id}/summary` also include `active_demo_products` keyed by `product_id` (`{ product_id, active_status, latest_end_date, next_available_start_date, active_demos_count }`).

### Frontend Action Items
1. **Do NOT Disable Active Products in Record Demo / Funnel Schedule Demo Modals:**
   - Re-enable all products in the Product `<select>`.
   - Make **End date `*`** required (`required`, `min={startDate}`) in both **Record Demo** and **Sales Funnel → Schedule Demo**.
   - When the selected product has `has_active_demo === true` (`next_available_demo_date !== null`):
     - Set `min={product.next_available_demo_date}` on **Start date** (auto-bumping `start_date` / `end_date` if currently earlier) and show a helper note: *"Active demo ends on {next_available_demo_date}. Scheduling on or after this date will automatically be set to Postponed."*
     - Surface backend `422` `errors.start_date` and `errors.end_date` inline under their respective date inputs.
2. **Remove `Postponed` (and Manual `Scheduled`/`Postponed` Switching) From Demo Forms:**
   - **Create Demo Modal:** Hide the **Status** `<select>` (or display a read-only pill showing `"Scheduled"` / `"Postponed"` based on whether the chosen product has `has_active_demo`), and omit `status` from the `POST` payload so the backend assigns `scheduled` or `postponed` automatically.
   - **Edit Demo Modal:** Never show `"Postponed"` as a selectable option. Show the current status (`demo.status_label`) as the default `"Keep current ({demo.status_label})"` option (which omits `status` in the `PUT` payload so `scheduled` / `postponed` stays untouched) alongside `"Completed"` and `"Cancelled"` (from `lookups.enums.demo_user_statuses`).
   - When the user selects `"Completed"` or `"Cancelled"` in Edit Demo, disable/hide the **End date** input and display *"End date will automatically be set to today"* — then invalidate `['demos']`, `['lookups']`, and `['calendar']` on save.

---

## 17. Team Region Dropdown Fix & Calendar Task Visibility (Admin Sees All vs. Engineer Sees Only Own)

### What Changed on the Backend
1. **Regions Always Seeded & Localized (`GET /api/v1/lookups` & `GET /api/v1/admin/users`):**
   - Seeded all 6 operational regions via migration (`2026_12_13_000002_seed_default_regions`) with automatic self-healing + ETag cache busting on `GET /api/v1/lookups` and `GET /api/v1/admin/users` (`response.regions`).
   - Each region object now includes `{ id, name, name_en, name_ar }` (and `UserResource` includes `region_id`, `region_name`, and `region: { id, name, name_en, name_ar }`).
   - `POST /api/v1/admin/users` and `PUT /api/v1/admin/users/{id}` accept `region_id` (or `region` as an ID or name alias), accept `status` (`"active"` / `"disabled"`), and default `role` to `"engineer"` when omitted.
2. **Calendar Page Task Visibility (`GET /api/v1/calendar` & `GET /api/v1/tasks`):**
   - **Admin (`role === "admin"`):** Sees **all tasks across all engineers** (`scope: "all"`, `can_view_all_tasks: true`), with optional filtering by a specific field engineer (`?engineer_id={id}` / `?filter[engineer_id]={id}`). Accidental self-filtering by the Admin's own `user.id` is automatically ignored so Admin always sees all team tasks by default.
   - **Engineer (`role === "engineer"`):** Strictly sees **only their own tasks** (`engineer_id === currentUser.id`, `scope: "own"`, `can_view_all_tasks: false`), ignoring any `scope=team` or `engineer_id` query parameters.

### Frontend Action Items
1. **Team Page (`Add / Edit Engineer` Modal):**
   - Populate the **Region** `<select>` from `lookups.regions` (or `usersResponse.regions`), rendering `region.name ?? region.name_en` with `value={String(region.id)}` and submitting `region_id: regionId ? Number(regionId) : null`.
2. **Calendar Page (`/calendar`):**
   - **For Admin (`currentUser.role === "admin"`):** Do **not** filter tasks client-side by `task.engineer_id === currentUser.id` and do **not** pass `engineer_id: currentUser.id` on initial fetch. Render all engineers' tasks on the calendar grid (showing `task.engineer?.name` / `item.engineer_name` on each task card), and optionally show an `"All Engineers"` filter `<select>` for Admin only.
   - **For Engineer (`currentUser.role === "engineer"`):** Hide any `"Whole Team"` / `"All Engineers"` task toggle on the Calendar page — Engineers only view and manage their own tasks.

---

## 18. Admin Sidebar Tab Removal, Sales Funnel Product Lost Reasons Card, & Team Profile Weekly Plan Retrieval

### What Changed on the Backend
1. **Admin Sidebar Visibility Flags (`GET /api/v1/auth/me` → `data.navigation`):**
   - `UserResource` now returns explicit sidebar visibility booleans for **Calendar**, **Visits**, and **Transportation**:
     - For **Admin (`role === "admin"`)**:
       - `show_calendar_page: false`
       - `show_visits_page: false`
       - `show_transportation_page: false`
     - For **Engineer (`role === "engineer"`)**:
       - `show_calendar_page: true`
       - `show_visits_page: true`
       - `show_transportation_page: true`
   - *(Backend endpoints for `/api/v1/admin/users/{id}/profile`, `/api/v1/visits`, `/api/v1/trips`, `/api/v1/tasks` remain accessible for Admin so Admin can still inspect them inside **Team → View Profile** and **Admin Dashboard**.)*
2. **Sales Funnel Products Subpage — Lost Reasons & Author Card (`GET /api/v1/funnel/products` & `GET /api/v1/funnel/products/{product}/lost`):**
   - Each product card returned by `GET /api/v1/funnel/products` now includes **`lost_reasons[]`** (also queryable directly via `GET /api/v1/funnel/products/{productId}/lost`).
   - Every item in `lost_reasons[]` contains:
     ```json
     {
       "opportunity_id": 12,
       "code": "OPP-0012",
       "lead_type": "center",
       "lead_id": 4,
       "lead_name": "Dar El Oyoun",
       "lost_reason": "budget_not_available",
       "lost_reason_label": "Budget Not Available",
       "lost_notes": "Hospital capex deferred to Q2.",
       "lost_date": "2026-12-10",
       "written_by": { "id": 3, "name": "Ahmed Mahmoud" },
       "written_by_name": "Ahmed Mahmoud",
       "written_at": "2026-12-10T14:20:00+02:00"
     }
     ```
3. **Team → View Profile → Weekly Plan API Retrieval (`GET /api/v1/admin/users/{userId}/profile`):**
   - `GET /api/v1/admin/users/{userId}/profile` now accepts `?week=YYYY-MM-DD`, `?filter[week]=YYYY-MM-DD`, `?from=YYYY-MM-DD&to=YYYY-MM-DD`, and `?month=YYYY-MM`.
   - Returns **`weekly_plan`** (`{ week_start, week_end, summary, tasks, demos, conferences }`) alongside `tasks`, `demos`, `visits`, `trips`, `stats`, and `period_stats` — defaulting `weekly_plan` to the current Sun–Sat week when `week` is omitted, and dynamically updating when navigating Previous / Next Week.

### Frontend Action Items
1. **Hide Calendar, Visits, & Transportation From Admin Sidebar:**
   - Guard the **Calendar**, **Visits**, and **Transportation** sidebar items with `user.navigation.show_calendar_page`, `user.navigation.show_visits_page`, and `user.navigation.show_transportation_page` (or `user.role !== "admin"`), matching how Dashboard / Team / Products are hidden for Engineers.
2. **Sales Funnel → Products Tab → Clickable `Lost` Counter Card:**
   - Make the **Lost** counter badge on each Product card clickable (`lost_count > 0` or always clickable).
   - Clicking **Lost** opens a modal/card displaying `product.lost_reasons` (or fetching `GET /api/v1/funnel/products/${product.id}/lost`), rendering for each entry: `lost_reason_label`, `lost_notes`, `lead_name`, `lost_date`, and **`written_by_name`** (e.g. *"Written by Ahmed Mahmoud"*).
3. **Team → View Profile → Weekly Plan Tab:**
   - Fetch live data from `GET /api/v1/admin/users/${userId}/profile?week=${weekStart}` (and pass `week` on Previous/Next Week navigation rather than rendering static/placeholder data).
   - Render `profile.weekly_plan.tasks` (plus `weekly_plan.demos` and `weekly_plan.conferences` and `weekly_plan.summary` completion stats) instead of hardcoded cards.

---

## 19. Conferences & Events — Admin-Only Event Deletion

### What Changed on the Backend
- `ConferencePolicy::delete()` restricts event soft-deletion (`DELETE /api/v1/conferences/{conference}`) **strictly to Admin (`role === "admin"`)**.
- `ConferenceResource` returns `can.delete: true` **only for Admins** and `can.delete: false` for Engineers.

### Frontend Action Items
1. **Conferences & Events Cards / Detail Drawer (`/events`):**
   - Render a **Delete** button on every Event card and inside the Event Detail Drawer **only when `conference.can.delete === true` (Admin only)**, wired to `DELETE /api/v1/conferences/${conference.id}` with confirmation and query invalidation (`['conferences']`, `['calendar']`, `['tasks']`).

---

## 20. Visits Page — Remove `"Presentation"` Visit Type

### What Changed on the Backend
- Removed `VisitType::Presentation` (`"presentation"`) from `App\Enums\VisitType`, `lang/*/enums.php`, and `GET /api/v1/lookups` (`enums.visit_types`).
- Migrated any historical `"presentation"` visit rows to `"demo"` and bumped `lookups:version` so `enums.visit_types` now contains strictly:
  `first_time`, `follow_up`, `check_device`, `collection`, `demo`, `delivery`.

### Frontend Action Items
1. **Visits Filter & Add/Edit Visit Modal:** Ensure visit type options are rendered dynamically from `lookups.enums.visit_types` and remove any hardcoded `"Presentation"` option from filters, modals, or badge maps.

---

## 21. Team vs. Admin Panel Split (No Duplication) & Compact Center–Governorate Select Labels

### What Changed on the Backend
1. **Admin Panel vs. Team Page (`UserResource.navigation.show_admin_panel`):**
   - `GET /api/v1/auth/me` exposes `navigation.show_admin_panel` (`true` for Admin, `false` for Engineer).
   - All user account management endpoints (`POST /api/v1/admin/users`, `PUT /api/v1/admin/users/{id}`, `PUT /api/v1/admin/users/{id}/permissions`, `POST /api/v1/admin/users/{id}/deactivate`, `POST /api/v1/admin/users/{id}/activate`, `DELETE /api/v1/admin/users/{id}`) remain cleanly under `/api/v1/admin/users*` with zero duplication.
2. **Compact `"Center Name — Governorate"` Labels Across All Center Selects (`GET /api/v1/lookups` & `CenterResource`):**
   - `GET /api/v1/lookups` now includes **`centers[]`** (automatically cache-busted whenever any Center is created, updated, deleted, or restored), where each item has:
     ```json
     {
       "id": 12,
       "name": "Dar El Oyoun",
       "display_name": "Dar El Oyoun — Cairo",
       "label": "Dar El Oyoun — Cairo",
       "type": "private_eye_center",
       "governorate_id": 1,
       "governorate_name": "Cairo"
     }
     ```
   - `CenterResource` (`GET /api/v1/centers`), `FunnelController` (`GET /api/v1/funnel/leads`), and nested `center` objects on `DemoResource`, `VisitResource`, `SaleResource`, `TaskResource`, and `DoctorResource` (`workplaces[].center_display_name`) also expose `display_name` (`"Name — Governorate"`, localized to `name_en` or `name_ar` via `Accept-Language`).

### Frontend Action Items
1. **Move Account Administration Out of `/team` Into `/admin` (No Duplication):**
   - **Team Page (`/team`):** Keep **only** the team roster view, search/region/status filters, **View Profile**, and **Export Report**. **Remove** the Permissions button/modal, Disable/Activate toggle, Edit Account button/modal, and Remove Account button from `/team`.
   - **Admin Panel Page (`/admin`):** Render **Permissions**, **Disable/Activate**, **Edit Account**, and **Remove Account** (plus **+ Add Engineer** and **Trash/Restore**) strictly inside `/admin` so there is no duplication between `/team` and `/admin`.
2. **Compact Center + Governorate in Every Center `<select>`:**
   - In every Center dropdown across the app (Add/Edit Doctor workplaces, Record Demo, Log Visit, Add/Edit Task, Create/Edit Sale, Funnel Schedule Demo, and list filters), render `center.display_name` (`"Dar El Oyoun — Cairo"`) instead of bare `center.name` so centers sharing the same name in different governorates are always distinguishable.

---

## 22. Sign-In Page — Email & Password Only (No Role Selection)

### What Changed on the Backend
- `POST /api/v1/auth/login` no longer requires `role` and no longer enforces `role_mismatch`.
- Authentication is based strictly on `email` and `password` (returning `data.role`, `data.navigation`, and `data.permissions` so the frontend routes the user to `/dashboard` for `admin` or `/funnel` / `/calendar` for `engineer`).

### Frontend Action Items
1. **Login Form (`/login`):**
   - Remove the Role selector cards (**Engineer** vs **Admin**) from the Sign In page and send only `{ email, password }` to `POST /api/v1/auth/login`.
   - Route after login using the returned `data.role` / `data.navigation.show_dashboard_page`.

---

## 23. Email Verification Cycle (Login Gate, Status Badge, & Admin Resend)

### What Changed / Live Backend Contract
1. **Unverified Users Blocked at Login (`403 email_not_verified`):**
   - `POST /api/v1/auth/login` checks `$user->hasVerifiedEmail()`. If unverified, it returns **`403 Forbidden`** with:
     ```json
     {
       "message": "Your email address is not verified.",
       "code": "email_not_verified"
     }
     ```
2. **Automatic Email Dispatch & Reset:**
   - Creating a user (`POST /api/v1/admin/users`) automatically sends a 48-hour temporary signed verification link (`GET /api/v1/auth/email/verify/{id}/{hash}?expires=...&signature=...`).
   - Updating a user's `email` (`PUT /api/v1/admin/users/{id}`) resets `email_verified_at` to `null`, revokes their active sessions/tokens, and sends a fresh verification email.
3. **Admin Resend Endpoint (`POST /api/v1/admin/users/{userId}/resend-verification`):**
   - Admin-only endpoint (rate-limited to 3 requests/hour per target user) that resends the verification email, or returns `422` if the user is already verified.
4. **Verification Status on `UserResource`:**
   - Every user object (`GET /api/v1/admin/users`, `GET /api/v1/auth/me`) includes `email_verified: boolean` and `email_verified_at: string | null`.

### Frontend Action Items
1. **Login Page (`/login`):**
   - When `POST /api/v1/auth/login` returns `403` with `code === "email_not_verified"`, display a clear alert instructing the user to verify their email via the link in their inbox (or contact an Admin to resend it).
2. **Admin Panel (`/admin`):**
   - Display a **`Verified` / `Unverified`** badge on each user row using `user.email_verified`.
   - For unverified users (`!user.email_verified`), show a **"Resend Verification"** action button calling `POST /api/v1/admin/users/${user.id}/resend-verification` with toast feedback.

---

## 24. Forgot Password & Reset Password Cycle

### Live Backend Contract
1. **Request Reset Link (`POST /api/v1/auth/forgot-password`):**
   - Body: `{ "email": "user@viewtec.com.eg" }` (rate-limited by `throttle:login` — 5/min).
   - Always returns `200 OK` (`{ "message": "..." }`) without revealing whether the email exists.
   - Sends a reset email linking directly to the frontend route:
     `${FRONTEND_URL}/reset-password?token={token}&email={encodedEmail}` (valid for 60 minutes).
2. **Complete Password Reset (`POST /api/v1/auth/reset-password`):**
   - Body:
     ```json
     {
       "token": "...",
       "email": "user@viewtec.com.eg",
       "password": "NewStrongPassword!123",
       "password_confirmation": "NewStrongPassword!123"
     }
     ```
   - Updates the password, sets `must_change_password = false`, revokes all active sessions & Sanctum tokens, and returns `200 OK` (`422` on `errors.email` or `errors.password` if token is invalid/expired or password rules fail).

### Frontend Action Items
1. **Forgot Password Page / Modal (`/forgot-password`):**
   - Add a **"Forgot password?"** link on `/login` that submits `{ email }` to `POST /api/v1/auth/forgot-password` and displays a confirmation banner.
2. **Reset Password Page (`/reset-password`):**
   - Read `token` and `email` from the URL query string (`?token=...&email=...`), render `password` + `password_confirmation` inputs, submit to `POST /api/v1/auth/reset-password`, and redirect to `/login` on success.

---

## 25. System-Wide Unique Phone Numbers & Dashboard React Key Fix

### What Changed on the Backend
- Phone numbers are now normalized (`+2010...` / E.164 via `PhoneNormalizer`) and enforced as **strictly unique across the entire system** (`users`, `doctors`, and `center_staff`):
  - `POST / PUT /api/v1/admin/users` (`errors.phone`)
  - `POST / PUT /api/v1/doctors` (`errors.phone`)
  - `POST / PUT /api/v1/centers/{center}/staff` (`errors.phone`)
  - `POST / PUT /api/v1/centers` and `PUT /api/v1/centers/{center}/staff` (`errors["staff.{index}.phone"]`)
  - Rejects duplicates across formats (e.g. `01001112233`, `+20 100 111 2233`, and `1001112233` with `phone_cc: "+20"`).

### Frontend Action Items
1. **Inline Phone Validation Errors:**
   - Surface backend `422` `errors.phone` (and `errors["staff.{i}.phone"]`) inline on User, Doctor, and Center Staff forms.
2. **Fix React Duplicate Key Warning on `DashboardPage`:**
   - In `DashboardPage` (`visits_by_engineer.map(...)` and `transportation_expenses.by_engineer.map(...)`), use **`key={eng.engineer_id}`** instead of `key={eng.name}` so React never crashes if two users share the same display name.

---

## 26. Mandatory Existing-Center Workplaces on Doctors, `"Busy"` Demo Status Label, Forward "Record Demo" From Centers, Per-Doctor Conference Notes, & Sales Funnel Delete Button

### What Changed on the Backend
1. **Doctors — Mandatory Existing Center Workplaces (`SaveDoctorRequest`):**
   - `workplaces` is now **required (`required`, `array`, `min:1`)** on `POST /api/v1/doctors` and `PUT /api/v1/doctors/{id}`, and every `workplaces.*.center_id` must reference an active row in `centers`.
2. **Demos — Rename `"Postponed"` Label to `"Busy"`:**
   - `enums.demo_statuses` and `DemoResource.status_label` now return **`"Busy"`** (English) / **`"مشغول"`** (Arabic) for queued demos (`status: "postponed"`). Manual submission of `"postponed"` or `"busy"` is rejected (`422`).
3. **Conferences / Events — Per-Doctor `notes` Without General Day `notes` (`SaveConferenceRequest`):**
   - `days.*.notes` is optional (`nullable`), and every doctor row under `days[].doctors[]` accepts and returns its own **`notes`** field (`conference_day_doctors.notes`).
4. **Sales Funnel — Admin-Only Delete in Purchase & Fails (`OpportunityResource` & `DELETE /api/v1/opportunities/{id}`):**
   - `OpportunityResource` exposes `can.delete: true` **strictly for Admin (`role === "admin"`) in the `Purchase` (`stage === "purchased"`) and `Fails` (`stage === "lost"`) sections** (`false` for open stages and for non-admin Engineers), backed by `DELETE /api/v1/opportunities/{opportunity}`.

### Frontend Action Items
1. **Add / Edit Doctor Modal (`/doctors`):**
   - Replace the *"Select or type center name"* input under **WORKPLACES & VISITING DAYS** with a **required `<select>`** populated strictly from `lookups.centers` (using `center.display_name` = `"Name — Governorate"`), requiring at least 1 workplace before saving.
2. **Demos Page & Badges (`/demos`):**
   - Render **`"Busy"`** (`"مشغول"` in Arabic) instead of `"Postponed"` for `demo.status === "postponed"` (or use `demo.status_label` directly).
3. **Centers Page — Forward `"Record demo"` to `/demos` (`/centers` → `/demos`):**
   - Clicking **Record demo** inside a Center's View Details drawer on `/centers` must **navigate/forward to `/demos?action=create&center_id=${center.id}`** and automatically open the **Record Demo** modal on `/demos` pre-filled with that Center's `center_id` / data.
4. **Add / Edit Conference Modal (`/events`):**
   - **Remove** the general day-level `Notes *` textarea from each Day card (`DAY 1`, `DAY 2`, ...).
   - **Add** a **`Notes`** input/textarea inside **each doctor row** under `Doctors *` (`days[i].doctors[j].notes`), and display `doc.notes` in the Conference Detail Drawer.
5. **Sales Funnel Opportunity Cards (`/funnel` — Purchase & Fails Sections):**
   - Add a **Delete** button on Opportunity cards **in the `Purchase` and `Fails` tabs** (visible when `opportunity.can.delete === true`, i.e. Admin only), wired to `DELETE /api/v1/opportunities/${opportunity.id}` with confirmation and query invalidation (`['opportunities']`, `['funnel', 'products']`, `['funnel', 'leads']`).

---

## 27. Sales Custom "Mark as Paid" Amount (Auto-Split Next Installments), Admin-Managed Frequencies, & Disable Number Input Scroll

### What Changed on the Backend
1. **Custom Amount on "Mark as Paid" + Auto-Split to Next Installments (`POST /api/v1/sales/{sale}/installments/{installment}/mark-paid`):**
   - Now accepts optional **`amount`** (`numeric`, `gt:0`, `decimal:0,2`):
     - If omitted or equal to the installment's remaining amount (`amount === installment.remaining`), marks it `Paid` normally.
     - If **different** from the installment's remaining amount (underpaid or overpaid, up to `sale.balance`), the clicked installment is marked `Paid` at the entered `amount`, and the **remaining sale balance is automatically split equally across all subsequent unpaid installments** (with the final installment absorbing any rounding piastres).
     - On the final unpaid installment (when no next installments remain), entering less than its full remaining amount returns `422` on `errors.amount`.
2. **Admin-Managed Installment Frequencies (`/api/v1/admin/frequencies` & `GET /api/v1/lookups`):**
   - Added Admin Panel CRUD endpoints (Admin only):
     - `GET /api/v1/admin/frequencies`
     - `POST /api/v1/admin/frequencies` (`{ name_en, name_ar?, code?, months_interval, is_active? }`)
     - `PUT /api/v1/admin/frequencies/{frequency}`
     - `DELETE /api/v1/admin/frequencies/{frequency}`
   - `GET /api/v1/lookups` now returns active frequencies dynamically in `installment_frequencies` (and `enums.installment_frequencies`) with `{ id, value, label, name_en, name_ar, months_interval }`.
   - `POST /api/v1/sales/preview`, `POST /api/v1/sales`, `PUT /api/v1/sales/{id}`, and `POST /api/v1/opportunities/{id}/purchase` all validate `frequency` against active frequencies and compute due dates using each frequency's `months_interval`.

### Frontend Action Items
1. **Sales Payment Plan — Prompt/Input for Paid Amount on "Mark as Paid" (`/sales`):**
   - When the user clicks **Mark as Paid** on an installment, open a small confirmation modal/inline input pre-filled with the installment's remaining amount (`installment.amount - installment.paid_amount`) so the user can either confirm the exact amount or enter a different amount.
   - Submit `{ amount, channel, notes }` to `POST /api/v1/sales/${saleId}/installments/${installment.id}/mark-paid`, and refresh the schedule/sale from the response (`data.sale.installments` already reflects the updated split amounts on all next installments).
2. **Admin Panel — Installment Frequencies Section (`/admin`):**
   - Add a **Frequencies** management section/tab in **Admin Panel** (`/admin`) allowing Admin to list, add (`name_en`, `name_ar`, `months_interval`), toggle active/inactive, and remove frequencies via `/api/v1/admin/frequencies`.
   - Populate the **Frequency** `<select>` on Create/Update Sale and Funnel Purchase modals dynamically from `lookups.installment_frequencies` (using `value` and `label`, and `months_interval` for any local preview hints).
3. **Disable Mouse-Wheel Scrolling on All `<input type="number">` Elements:**
   - Across the entire Next.js app, prevent mouse-wheel scrolling from changing numeric input values (e.g., attach `onWheel={(e) => e.currentTarget.blur()}` on all shared `<Input type="number" />` / numeric fields or register a global passive-safe `wheel` blur listener for `input[type="number"]`).

---

## 28. Sales Page — Free Numeric Input for `Number of installments` (1–60)

### Backend Compatibility (Already Ready)
- `POST /api/v1/sales/preview`, `POST /api/v1/sales`, `PUT /api/v1/sales/{id}`, and `POST /api/v1/opportunities/{id}/purchase` already accept any integer `installments_count` from **`1` to `60`** (`integer`, `min:1`, `max:60`).
- `GenerateInstallmentSchedule` uses exact `DECIMAL(14,2)` division (`floor(amount / n, 2)` + remainder on the final slice), so any arbitrary count (e.g. `5`, `7`, `10`, `18`, `24`) computes cleanly with zero rounding drift.

### Frontend Action Items
1. **Replace `<select>` With `<input type="number">` (`Create Sale`, `Edit Sale`, & `Funnel Purchase`):**
   - Change **Number of installments `*`** from the fixed `<select>` (`2, 3, 4, 6, 12`) to `<input type="number" min={1} max={60} step={1} />` (with `onWheel` disabled per Section 27).
   - Guard against empty/intermediate typing states before calling `POST /api/v1/sales/preview` or computing the local schedule preview (clamp/validate `1 <= count <= 60`, integer only).

---

## 29. System Roles Update, User Form Cleanup, Engineer Profile Calendar Sync & Page Visibility Permissions

### Backend Changes Implemented
1. **Updated System Roles (`App\Enums\Role` & `GET /api/v1/lookups`):**
   - Roles are now:
     - `sales_representative` — `Sales Representative` / `مندوب مبيعات`
     - `engineering` — `Engineering` / `هندسة`
     - `management` — `Management` / `الإدارة`
     - `admin` — `Admin` / `مدير النظام`
   - All three non-admin roles (`sales_representative`, `engineering`, `management`) inherit the exact same permissions, capabilities, and private ownership scoping (`visits`, `trips`, `tasks`) that `engineer` previously had.
   - Migration `2026_12_24_000001_update_roles_to_sales_engineering_management_admin.php` updates existing `role = 'engineer'` records to `'engineering'` and bumps the lookups cache. Legacy `'engineer'` inputs sent to `POST/PATCH /api/v1/admin/users` are automatically normalized to `'engineering'`.
2. **Removed `region` and `job_title` From User Insert / Update:**
   - `StoreUserRequest` and `UpdateUserRequest` no longer validate or persist `region_id`, `region`, or `job_title` (extra legacy fields are safely ignored).
   - Existing database columns remain nullable for backward compatibility with historical data and dashboard analytics.
3. **Engineer Profile Calendar (`GET /api/v1/admin/users/{id}/profile`):**
   - `weekly_plan` now returns `from`, `to`, `scope: "own"`, and a unified sorted **`items`** array matching the exact schema of `GET /api/v1/calendar` (combining the target engineer's own `tasks`, `demos`, and active `conferences`), alongside the existing `summary`, `tasks`, `demos`, and `conferences` keys.
4. **Per-User Page Visibility Permissions (`permissions.pages` & `navigation`):**
   - Added `pages` boolean map inside `users.permissions`:
     `calendar`, `doctors`, `centers`, `demos`, `visits`, `sales`, `funnel`, `trips`, `conferences` (all default to `true` for existing/new non-admin users; Admin always has full access).
   - Updated `PUT` / `PATCH /api/v1/admin/users/{user}/permissions` (and embedded `permissions` in `POST/PATCH /api/v1/admin/users`) to accept `pages.<key>: boolean`.
   - `UserResource.navigation` now returns per-user visibility flags for every page:
     `show_dashboard_page`, `show_team_page`, `show_products_page`, `show_admin_dashboard`, `show_admin_panel`, `show_calendar_page`, `show_doctors_page`, `show_centers_page`, `show_demos_page`, `show_visits_page`, `show_sales_page`, `show_funnel_page`, `show_transportation_page`, `show_conferences_page`.
   - Enforced server-side in all 9 module policies (`CenterPolicy`, `DoctorPolicy`, `DemoPolicy`, `VisitPolicy`, `SalePolicy`, `OpportunityPolicy`, `TripPolicy`, `TaskPolicy`, `ConferencePolicy`) and `CalendarController::index()` — hidden pages return `403 Forbidden`.

### Frontend Action Items
1. **Role Dropdowns & Badges (`/admin`, `/team`):**
   - Populate role selectors from `lookups.enums.roles` (or use `sales_representative`, `engineering`, `management`, `admin`).
   - Display `user.role_label` returned by the API.
   - Treat any `role !== "admin"` as a non-admin workspace user (relying on `user.navigation.*` flags rather than hardcoding `role === "engineer"`).
2. **Remove `Region` & `Job Title` Inputs From User Create/Edit Modals (`/admin`):**
   - Remove the **Region** and **Job title** fields from the Add/Edit User forms (keep Name, Email, Phone, Role, Status, Notes, Temporary Password, and Permissions).
3. **Engineer Profile Calendar View (`/team` → View Profile):**
   - Render the **same calendar component** the engineer sees on `/calendar` using `profile.weekly_plan.items` (or `GET /api/v1/calendar?engineer_id=${userId}&from=...&to=...`), replacing the old Admin-only weekly task table/calendar layout.
4. **Admin Permissions Panel — Page Visibility Toggles (`/admin`):**
   - Add a **Visible Pages** section (toggle checkboxes for `Calendar`, `Doctors`, `Centers`, `Demos`, `Visits`, `Sales`, `Sales Funnel`, `Transportation`, `Conferences`) inside each user's Permissions modal in Admin Panel.
   - Submit changes via `PATCH /api/v1/admin/users/${user.id}/permissions` with `{ pages: { ... } }`.
5. **Sidebar & Route Guards:**
   - Gate sidebar links and page routes using `currentUser.navigation.show_*_page` (redirecting to the first visible page if a user manually navigates to a hidden route or receives `403`).

---

## 30. Hide Unauthorized Pages, Actions, Buttons & Calendar Items Automatically

### Backend Changes Implemented
1. **Calendar Feed Respects Hidden Pages (`GET /api/v1/calendar`):**
   - If a non-admin user has `pages.demos = false` or `pages.conferences = false`, the backend skips querying those tables and omits them from `items`, `demos`, and `conferences` (zero extra queries, zero data leakage).
2. **Hidden Pages Block All Actions (Not Just `GET`):**
   - All 9 module policies (`CenterPolicy`, `DoctorPolicy`, `DemoPolicy`, `VisitPolicy`, `SalePolicy`, `OpportunityPolicy`, `TripPolicy`, `TaskPolicy`, `ConferencePolicy`) now require `canViewPage(...)` on `create`, `update`, `delete` (non-admin), `complete`, `cancel`, and `markPaid`.
   - `CenterResource.can.record_demo` and all `ExportController` endpoints automatically respect hidden pages and return `false` / `403`.
3. **Explicit `actions` Capability Map on `UserResource` (`/auth/me`, `/login`, `/admin/users`):**
   - Every user response now includes a zero-query `actions` object:
     ```json
     {
       "centers":     { "view": true, "create": true, "update": true, "delete": false },
       "doctors":     { "view": true, "create": false, "update": false, "delete": false },
       "demos":       { "view": false, "create": false, "update": false, "delete": false },
       "visits":      { "view": true, "create": true, "update": true, "delete": true },
       "sales":       { "view": true, "create": true, "update": true, "delete": false, "mark_paid": false },
       "funnel":      { "view": true, "create": true, "update": true, "delete": false },
       "trips":       { "view": true, "create": true, "update": true, "delete": true },
       "tasks":       { "view": true, "create": true, "update": true, "delete": false },
       "conferences": { "view": true, "create": true, "update": true, "delete": false },
       "products":    { "view": false, "create": false, "update": false, "delete": false },
       "team":        { "view": false, "create": false, "update": false, "delete": false }
     }
     ```

### Frontend Action Items (Hide Everything Unauthorized — Never Show Disabled/Dead Buttons)
1. **Sidebar Links & Routes:**
   - Hide any sidebar link where `currentUser.navigation.show_*_page === false` (do not render grayed-out links).
   - If a user visits a hidden route directly, redirect them to their first visible page.
2. **Page Header Buttons (`+ Add`, `Export`, `Record Demo`):**
   - Hide `+ Add ...` buttons when `currentUser.actions.<module>.create === false`.
   - Hide `Export` buttons when `currentUser.actions.<module>.view === false`.
   - Hide `Record Demo` on Centers when `center.can.record_demo === false`.
3. **Row & Card Action Buttons (`Edit`, `Delete`, `Mark as Paid`, `Complete`/`Cancel`):**
   - Always conditionally render (hide, not just disable) buttons based on each record's `can.update`, `can.delete`, `can.mark_paid`, `can.complete`, `can.cancel`.
4. **Calendar Filter Chips / Legend:**
   - Hide the `Demos` / `Conferences` filter chips on `/calendar` when `currentUser.actions.demos.view === false` or `currentUser.actions.conferences.view === false`.

---

## 31. Real-Time Synchronization via Laravel Reverb + Laravel Echo + TanStack Query

### Backend Implementation Ready
1. **Laravel Reverb Installed & Configured (`laravel/reverb` v1.15):**
   - Private channel authentication endpoint: **`POST /api/v1/broadcasting/auth`** (authenticated via Sanctum cookies or Bearer token, already covered by CORS and `/api/v1/*` rewrites).
   - Local WebSocket server command: `php artisan reverb:start` (set `BROADCAST_CONNECTION=reverb` in `.env` when running Reverb locally; defaults to `log` so local dev never fails if Reverb is stopped).
2. **Private Channels (`routes/channels.php`):**
   - `App.Models.User.{id}` — authenticated active user's own channel (receives real-time Laravel notifications, `user.permissions.changed`, and private `visits`/`trips`/`tasks` invalidations).
   - `workspace.shared` — all authenticated active users (receives tiny `workspace.data.changed` invalidation signals for `centers`, `doctors`, `demos`, `sales`, `funnel`, `conferences`, `products`, `lookups`).
   - `workspace.admin` — active Admin users only (receives `users` and all private `visits`/`trips`/`tasks` invalidations).
3. **Broadcast Events (Zero Sensitive Data Over WebSockets):**
   - **`.workspace.data.changed`** payload:
     ```json
     { "entity": "sales", "action": "updated", "id": 42, "actor_id": 5, "occurred_at": "2026-12-24T17:15:00+00:00" }
     ```
   - **`.user.permissions.changed`** (on `App.Models.User.{id}`) payload:
     ```json
     { "user_id": 5, "reason": "permissions_updated", "occurred_at": "2026-12-24T17:15:00+00:00" }
     ```
     (`reason` values: `permissions_updated`, `account_updated`, `account_deactivated`, `account_activated`, `account_archived`.)
   - **In-App Notifications (`.notification(...)` on `App.Models.User.{id}`)**: `ExportReady`, `NewEngineerCreated`, `InstallmentOverdue`, and `ConferenceDigest` all broadcast live when the user has `in_app_alerts` enabled.

### Frontend Action Items (`laravel-echo` + `pusher-js` + TanStack Query)
1. **Install Packages:** `npm install laravel-echo pusher-js` (plus `@tanstack/react-query` if not already installed).
2. **Echo Client Setup (`src/lib/echo.ts`):**
   - Use `broadcaster: "reverb"`, `key: process.env.NEXT_PUBLIC_REVERB_APP_KEY`, `wsHost`, `wsPort`, `wssPort`, `forceTLS`, and `authEndpoint: "/api/v1/broadcasting/auth"` with `withCredentials: true` (and `X-XSRF-TOKEN` cookie or `Authorization: Bearer ...` header).
3. **Subscribe & Invalidate Queries (Do Not Manually Merge Payloads):**
   - On `Echo.private(\`App.Models.User.\${user.id}\`)`:
     - `.notification(() => queryClient.invalidateQueries({ queryKey: ["notifications"] }))`
     - `.listen(".user.permissions.changed", (e) => { ... })` → immediately refetch `/api/v1/auth/me` (and sign out if `reason === "account_deactivated"` or `"account_archived"`).
     - `.listen(".workspace.data.changed", ({ entity }) => invalidateEntity(entity))`
   - On `Echo.private("workspace.shared")`:
     - `.listen(".workspace.data.changed", ({ entity, actor_id }) => { if (actor_id !== user.id) invalidateEntity(entity); })`
   - If `user.role === "admin"`, also subscribe to `Echo.private("workspace.admin")` and invalidate `dashboard`, `team`, `users`, and `calendar` queries.
4. **Same-VPS Nginx Proxy Note (Deployment):**
   - Route `/app` and `/apps` to `http://127.0.0.1:8080` with `proxy_http_version 1.1`, `Upgrade $http_upgrade`, and `Connection "Upgrade"`, and run `php artisan reverb:start` under Supervisor.
