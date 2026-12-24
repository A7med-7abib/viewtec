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
  theme: "cyan" | "amber" | "rose" | "teal" | "admin" | "engineer" | "demo" | "event";
  priority?: "Low" | "Normal" | "High" | "Urgent";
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
