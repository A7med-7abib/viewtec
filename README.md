# ViewTec — Medical Technology Management & Field Operations CRM

A modern Next.js management platform designed for ophthalmic medical device distribution, field engineering, clinical demonstrations, and hospital client relationships.

---

## 🌟 Key Features

### 1. Executive Analytics Dashboard (`/`)
- **Live Interactive Charts**:
  - **Revenue & Cash Collections Trend**: Dual-series area chart tracking contracted revenue vs. collected cash (July–November).
  - **Category Breakdown**: Interactive Donut chart displaying Device Sales, Maintenance, and Consumables.
  - **Center Activity Comparison**: Grouped bar chart comparing installed devices, logged field visits, and linked doctors across major accounts.
  - **Visits by Type & Engineer Load**: Visual distribution of field service visits and individual engineer contributions.
  - **Sales Funnel Pipeline**: Step-down conversion stages from raw leads to won deals.
  - **Payment Method Distribution**: Installment schedules, full cash payments, and trade-in tracking with status indicators.
- **KPI Cards with Sparklines**: High-level metrics for revenue, collections, visits, and account coverage.

### 2. Team Overview & Field Engineer Controls (`/team`)
- **Administrator Management**: Admin workspace view to manage engineer profiles, account permissions, and field assignments.
- **Add & Edit Engineer**: Complete onboarding modal supporting full name, email, phone, job title, territory/region, account status, temporary password configuration, and notes.
- **Account Actions**: View full profile, edit details, activate/deactivate accounts, and delete records.
- **Reporting**: Instant CSV report export of all field staff.

### 3. Client & Center Management (`/centers`)
- **Center Profiles**: Manage eye hospitals, university centers, and private clinics.
- **Account Analytics**: Track installed ViewTec devices, competitor devices, visiting doctors, and hospital staff.
- **Side Drawer**: Detailed slide-out drawer displaying equipment lists and contact staff.

### 4. Doctors Database (`/doctors`)
- Directory of ophthalmic surgeons and key opinion leaders.
- Practice schedules across multiple hospitals/clinics by visiting days.
- Specializations: Cataract, Refractive, Retina, Glaucoma, Cornea, Pediatric Ophthalmology.

### 5. Sales & Payment Plans (`/sales`)
- Complete deal tracking: Device sales, consumables, and annual PM contracts.
- Support for multiple payment methods: Cash, Installments, Trade-in, Bank Transfer, InstaPay, Vodafone Cash.
- Structured installment schedules with due dates, amounts, and payment status tracking.

### 6. Field Visits & Service Calls (`/visits`)
- Logging first-time installations, device checks, collections, presentation demos, and maintenance visits.
- Findings and error code logging with microphone voice input.

### 7. Sales Funnel (`/funnel`)
- Lead progression: *Leads → Interest → Consideration (Demo) → Intent (Negotiation) → Purchase (Won) / Lost*.
- Demo scheduling and quotation management.

### 8. Products, Demos, Calendar & Logistics
- **Products Catalog** (`/products`): Diagnostic and surgical ophthalmic equipment with stock levels and install counts.
- **Demo Management** (`/demo`): Live surgery and clinic equipment demo scheduling.
- **Weekly Schedule** (`/calendar`): Interactive timetable and task planner for field engineers.
- **Transportation & Expenses** (`/transportation`): Route stops and field travel expense recording.
- **Conferences & Events** (`/events`): Scientific conferences, exhibition planning, and daily staff assignments.

---

## 🛠️ Tech Stack

- **Framework**: [Next.js](https://nextjs.org/) (App Router)
- **Language**: [TypeScript](https://www.typescriptlang.org/)
- **UI & Styling**: CSS Modules, responsive flexbox & CSS grids, custom SVG charts
- **Icons**: [FontAwesome](https://fontawesome.com/) (`@fortawesome/react-fontawesome`)
- **CSS Library**: Bootstrap 5 utilities

---

## 🚀 Getting Started

### Prerequisites

Ensure you have [Node.js](https://nodejs.org/) (v18 or newer) installed.

### Installation

1. Clone the repository:
   ```bash
   git clone <your-github-repo-url>
   cd viewtec
   ```

2. Install dependencies:
   ```bash
   npm install
   # or
   pnpm install
   ```

3. Run the development server:
   ```bash
   npm run dev
   # or
   pnpm dev
   ```

4. Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 📱 Responsiveness

Every screen has been optimized with custom media queries for:
- **Desktop** ($\ge 1200\text{px}$): Full dashboard with multi-column charts and sidebar.
- **Tablet** ($768\text{px} - 1199\text{px}$): 2-column card layouts, wrapped filter bars, collapsible tables.
- **Mobile** ($< 768\text{px}$): Slide-in sidebar drawer with topbar toggle, touch-scrolling tables, and full-width forms.

---

## 📄 License

Proprietary © ViewTec Medical Technology. All rights reserved.

