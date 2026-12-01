export interface Engineer {
  id: string;
  name: string;
  initials: string;
  avatarBg: string;
  region: string;
  email: string;
  phone: string;
  jobTitle: string;
  status: "Active" | "Inactive" | "Pending";
  performance: "Top performance" | "Average" | "Under review";
  notes?: string;
  password?: string;
  registeredDate?: string;
  lastActive?: string;
}

export interface ScheduleTask {
  id: string;
  engineerId: string;
  dayIndex: number; // 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
  dateStr: string; // e.g. "2026-10-27"
  startTime: string; // "09:00"
  endTime: string; // "12:00"
  startHour: number; // 9
  startMinute: number; // 0
  endHour: number; // 12
  endMinute: number; // 0
  title: string;
  subtitle: string;
  type: "visit" | "event" | "maintenance" | "demo";
  badgeText?: string;
  badgeType?: "blue" | "green" | "amber" | "rose";
  theme: "cyan" | "amber" | "rose" | "teal";
  completed?: boolean;
}

export interface EngineerVisit {
  id: string;
  engineerId: string;
  date: string;
  center: string;
  location: string;
  doctor: string;
  device: string;
  visitType: "First Time" | "Check Device" | "Collection" | "Presentation Demo" | "Follow-up";
  status: "Completed" | "Scheduled" | "In Progress" | "Cancelled";
  notes: string;
}

export interface EngineerTrip {
  id: string;
  engineerId: string;
  date: string;
  stops: { location: string; costFromPrev: number }[];
  otherExpenses: number;
  totalCost: number;
  notes: string;
  status: "Reimbursed" | "Pending Approval";
}

export const INITIAL_ENGINEERS: Engineer[] = [
  {
    id: "eng-1",
    name: "Ahmed Mahmoud",
    initials: "AM",
    avatarBg: "#059669",
    region: "Cairo West",
    email: "ahmed.mahmoud@viewtec.com.eg",
    phone: "+20 100 245 8871",
    jobTitle: "Senior Field Engineer",
    status: "Active",
    performance: "Top performance",
    notes: "Lead engineer for Cairo West & Giza clinics.",
    registeredDate: "Mar 15, 2024",
    lastActive: "Oct 27",
  },
  {
    id: "eng-2",
    name: "Mostafa Elsayed",
    initials: "ME",
    avatarBg: "#475569",
    region: "Delta Region",
    email: "mostafa.elsayed@viewtec.com.eg",
    phone: "+20 106 384 5512",
    jobTitle: "Field Engineer",
    status: "Active",
    performance: "Top performance",
    notes: "Covers Mansoura, Tanta, and Gharbia.",
    registeredDate: "Jun 10, 2024",
    lastActive: "Oct 26",
  },
  {
    id: "eng-3",
    name: "Sara Adel",
    initials: "SA",
    avatarBg: "#be123c",
    region: "Cairo East & New Cairo",
    email: "sara.adel@viewtec.com.eg",
    phone: "+20 101 663 2094",
    jobTitle: "Clinical Specialist",
    status: "Active",
    performance: "Top performance",
    notes: "Specialized in OCT and diagnostics training.",
    registeredDate: "Jan 18, 2024",
    lastActive: "Oct 27",
  },
  {
    id: "eng-4",
    name: "Mohamed Fathy",
    initials: "MF",
    avatarBg: "#7c3aed",
    region: "Giza & Upper Egypt",
    email: "mohamed.fathy@viewtec.com.eg",
    phone: "+20 102 517 4408",
    jobTitle: "Field Engineer",
    status: "Active",
    performance: "Average",
    notes: "Covers Fayoum, Beni Suef, and Giza South.",
    registeredDate: "Aug 02, 2024",
    lastActive: "Oct 25",
  },
  {
    id: "eng-5",
    name: "Karim Nabil",
    initials: "KN",
    avatarBg: "#d97706",
    region: "Alexandria",
    email: "karim.nabil@viewtec.com.eg",
    phone: "+20 111 902 3376",
    jobTitle: "Field Engineer",
    status: "Active",
    performance: "Top performance",
    notes: "Covers Alexandria, Smouha, and North Coast.",
    registeredDate: "Feb 14, 2024",
    lastActive: "Oct 27",
  },
];

export const INITIAL_TASKS: ScheduleTask[] = [
  // Monday 26 (Ahmed Mahmoud)
  {
    id: "task-1",
    engineerId: "eng-1",
    dayIndex: 1, // MON
    dateStr: "2026-10-26",
    startTime: "11:00",
    endTime: "12:30",
    startHour: 11,
    startMinute: 0,
    endHour: 12,
    endMinute: 30,
    title: "RetinaCam Duo — post-installation check",
    subtitle: "Dar El Oyoun · Ahmed",
    type: "visit",
    theme: "cyan",
    completed: true,
  },
  // Tuesday 27 (Ahmed Mahmoud) - Task 1: 09:00 - 12:00
  {
    id: "task-2",
    engineerId: "eng-1",
    dayIndex: 2, // TUE
    dateStr: "2026-10-27",
    startTime: "09:00",
    endTime: "12:00",
    startHour: 9,
    startMinute: 0,
    endHour: 12,
    endMinute: 0,
    title: "OCT Training — Day 2 attendance",
    subtitle: "Dar El Oyoun · Ahmed",
    type: "event",
    badgeText: "Event",
    badgeType: "blue",
    theme: "amber",
    completed: false,
  },
  // Tuesday 27 (Ahmed Mahmoud) - Task 2: 13:00 - 14:00
  {
    id: "task-3",
    engineerId: "eng-1",
    dayIndex: 2, // TUE
    dateStr: "2026-10-27",
    startTime: "13:00",
    endTime: "14:00",
    startHour: 13,
    startMinute: 0,
    endHour: 14,
    endMinute: 0,
    title: "UltraScan — inspection & calibration",
    subtitle: "Nour El Horreya Eye Hospital",
    type: "maintenance",
    theme: "rose",
    completed: false,
  },
  // Tuesday 27 (Ahmed Mahmoud) - Task 3: 16:00 - 17:00
  {
    id: "task-4",
    engineerId: "eng-1",
    dayIndex: 2, // TUE
    dateStr: "2026-10-27",
    startTime: "16:00",
    endTime: "17:00",
    startHour: 16,
    startMinute: 0,
    endHour: 17,
    endMinute: 0,
    title: "Magrabi demo presentation",
    subtitle: "ViewTec HQ — Heliopolis",
    type: "demo",
    theme: "teal",
    completed: false,
  },
  // Wednesday 28 (Ahmed Mahmoud)
  {
    id: "task-5",
    engineerId: "eng-1",
    dayIndex: 3, // WED
    dateStr: "2026-10-28",
    startTime: "10:00",
    endTime: "12:00",
    startHour: 10,
    startMinute: 0,
    endHour: 12,
    endMinute: 0,
    title: "PhacoFlex Maintenance & Preventive Check",
    subtitle: "Al Watany Eye Hospital",
    type: "maintenance",
    theme: "cyan",
    completed: false,
  },
  // Thursday 29 (Ahmed Mahmoud)
  {
    id: "task-6",
    engineerId: "eng-1",
    dayIndex: 4, // THU
    dateStr: "2026-10-29",
    startTime: "13:30",
    endTime: "15:30",
    startHour: 13,
    startMinute: 30,
    endHour: 15,
    endMinute: 30,
    title: "Clinical Follow-up & System Audit",
    subtitle: "Cleopatra Hospital · Mohandessin",
    type: "visit",
    theme: "amber",
    completed: false,
  },
];

export const INITIAL_VISITS: EngineerVisit[] = [
  {
    id: "vis-1",
    engineerId: "eng-1",
    date: "Oct 27, 2026",
    center: "Dar El Oyoun Hospital",
    location: "Dokki, Giza",
    doctor: "Dr. Hazem Taha",
    device: "OCT Spectralis View 4K",
    visitType: "Check Device",
    status: "Completed",
    notes: "Quarterly inspection and software calibration finished successfully.",
  },
  {
    id: "vis-2",
    engineerId: "eng-1",
    date: "Oct 27, 2026",
    center: "Nour El Horreya Eye Center",
    location: "Mohandessin, Giza",
    doctor: "Dr. Sherif Zaki",
    device: "UltraScan Pro B-Scan",
    visitType: "Check Device",
    status: "Completed",
    notes: "Probe cable inspected and power module tested under full load.",
  },
  {
    id: "vis-3",
    engineerId: "eng-1",
    date: "Oct 26, 2026",
    center: "Dar El Oyoun Hospital",
    location: "Dokki, Giza",
    doctor: "Dr. Ahmed El-Sayed",
    device: "RetinaCam Duo Fundus Camera",
    visitType: "First Time",
    status: "Completed",
    notes: "Initial hand-over and training completed for 3 operating technicians.",
  },
  {
    id: "vis-4",
    engineerId: "eng-1",
    date: "Oct 24, 2026",
    center: "Al Rowad Eye Center",
    location: "Haram, Giza",
    doctor: "Dr. Khaled Fawzy",
    device: "AutoRefractor ViewSmart",
    visitType: "Presentation Demo",
    status: "Completed",
    notes: "Demo delivered to department head; requested quotation for 2 units.",
  },
  {
    id: "vis-5",
    engineerId: "eng-1",
    date: "Oct 21, 2026",
    center: "Cleopatra Specialized Clinic",
    location: "Zamalek, Cairo",
    doctor: "Dr. Nader Soliman",
    device: "Slit Lamp Horizon LED",
    visitType: "Follow-up",
    status: "Completed",
    notes: "Replaced halogen bulb adapter with LED retrofit kit.",
  },
];

export const INITIAL_TRIPS: EngineerTrip[] = [
  {
    id: "trip-1",
    engineerId: "eng-1",
    date: "Oct 27, 2026",
    stops: [
      { location: "Zayed Center", costFromPrev: 0 },
      { location: "Dar El Oyoun (Dokki)", costFromPrev: 140 },
      { location: "Nour El Horreya (Mohandessin)", costFromPrev: 65 },
      { location: "ViewTec HQ (Heliopolis)", costFromPrev: 180 },
    ],
    otherExpenses: 35,
    totalCost: 420,
    notes: "High traffic on 6th October Bridge; fuel & toll fees covered.",
    status: "Pending Approval",
  },
  {
    id: "trip-2",
    engineerId: "eng-1",
    date: "Oct 26, 2026",
    stops: [
      { location: "Home (6th October)", costFromPrev: 0 },
      { location: "Dar El Oyoun (Dokki)", costFromPrev: 130 },
      { location: "Home (6th October)", costFromPrev: 135 },
    ],
    otherExpenses: 0,
    totalCost: 265,
    notes: "Round trip client visit for new device delivery.",
    status: "Reimbursed",
  },
  {
    id: "trip-3",
    engineerId: "eng-1",
    date: "Oct 24, 2026",
    stops: [
      { location: "6th October", costFromPrev: 0 },
      { location: "Al Rowad Eye Center (Haram)", costFromPrev: 110 },
      { location: "Giza Square", costFromPrev: 45 },
    ],
    otherExpenses: 20,
    totalCost: 175,
    notes: "Demo equipment transportation in engineer vehicle.",
    status: "Reimbursed",
  },
];
