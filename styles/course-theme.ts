

export const STATUS_COLORS = {
  COMPLETED: {
    border: "var(--status-completed-border, #16a34a)",
    background: "var(--status-completed-bg, #dcfce7)",
    text: "#166534",
    icon: "#16a34a",
  },
  IN_PROGRESS: {
    border: "var(--status-in-progress-border, #2563eb)",
    background: "var(--status-in-progress-bg, #dbeafe)",
    text: "#1e40af",
    icon: "#2563eb",
  },
  FAILED: {
    border: "var(--status-failed-border, #dc2626)",
    background: "var(--status-failed-bg, #fee2e2)",
    text: "#991b1b",
    icon: "#dc2626",
  },
  PLANNED: {
    border: "var(--status-planned-border, #ca8a04)",
    background: "var(--status-planned-bg, #fef9c3)",
    text: "#854d0e",
    icon: "#ca8a04",
  },
  EXEMPTED: {
    border: "var(--status-exempted-border, #eab308)",
    background: "var(--status-exempted-bg, #fef9c3)",
    text: "#854d0e",
    icon: "#ca8a04",
  },
  DEFAULT: {
    border: "var(--status-default-border, #6b7280)",
    background: "var(--status-default-bg, #f3f4f6)",
    text: "#1f2937",
    icon: "#4b5563",
  },
};

export const COURSE_BOX_DIMENSIONS = {
  MIN_WIDTH: 140,
  HEIGHT: 50,
  MARGIN: 20,
  SPACING_Y: 60,
  WIDTH_FACTOR: 0.8,
  GHOST_OPACITY: 0.8,
};

export const PHASE_DIMENSIONS = {
  MIN_WIDTH: 200,
  PADDING: 30,
  BOXES_PER_COLUMN: 7,
  TOTAL_SEMESTERS: 12,
};

export const TIMETABLE_CONFIG = {
  DAYS: ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"],
  TIME_SLOTS: [
    { id: "07:30", label: "07:30" },
    { id: "08:20", label: "08:20" },
    { id: "09:10", label: "09:10" },
    { id: "10:10", label: "10:10" },
    { id: "11:00", label: "11:00" },
    { id: "13:30", label: "13:30" },
    { id: "14:20", label: "14:20" },
    { id: "15:10", label: "15:10" },
    { id: "16:20", label: "16:20" },
    { id: "17:10", label: "17:10" },
    { id: "18:30", label: "18:30" },
    { id: "19:20", label: "19:20" },
    { id: "20:20", label: "20:20" },
    { id: "21:10", label: "21:10" },
  ],
  DAYS_MAP: {
    Segunda: 0,
    Terça: 1,
    Quarta: 2,
    Quinta: 3,
    Sexta: 4,
    Sábado: 5,
  },
};

export const STATUS_CLASSES = {
  COMPLETED: "course-completed",
  IN_PROGRESS: "course-in-progress",
  FAILED: "course-failed",
  PLANNED: "course-planned",
  EXEMPTED: "course-exempted",
  DEFAULT: "course-default",
  EMPTY: "course-empty",
  EMPTY_ALT: "course-empty-alt",
};

export const TIMETABLE_COLOR_CLASSES = [
  "timetable-blue",
  "timetable-purple",
  "timetable-green",
  "timetable-yellow",
  "timetable-orange",
  "timetable-teal",
  "timetable-indigo",
  "timetable-pink",
  "timetable-sky",
  "timetable-lime",
] as const;

export const CSS_CLASSES = {
  COURSE_BOX: "course-box",
  COURSE_ID: "course-id",
  COURSE_NAME: "course-name",
  COURSE_SELECTED: "course-selected",
  TIMETABLE_CELL: "timetable-cell",
  TIMETABLE_COURSE: "timetable-course",
  DRAGGABLE: "draggable",

  GHOST_BOX: "ghost-box",
  GHOST_BOX_DRAG_OVER: "drag-over",
  GHOST_BOX_DROP_SUCCESS: "drop-success",
  PHASE_DIVIDER: "phase-divider",

  TIMETABLE_HEADER: "timetable-header",
  TIMETABLE_TIME_CELL: "timetable-time-cell",
  TIMETABLE_CONTAINER: "timetable-container",
  TIMETABLE_TABLE: "timetable-table",

  STATS_CONTAINER: "stats-container",
  STATS_HEADER: "stats-header",
  STATS_SECTION: "stats-section",
  STATS_GRID: "stats-grid",
  STATS_CARD: "stats-card",
  STATS_SEARCH: "stats-search",
  STATS_SEARCH_ICON: "stats-search-icon",
  STATS_COURSE_CARD: "stats-course-card",
  STATS_SUMMARY_CARD: "stats-summary-card",
  STATS_PROFESSOR_CARD: "stats-professor-card",
  STATS_PROFESSOR_ACTIVE: "stats-professor-active",
  STATS_ENROLLMENT_BAR: "stats-enrollment-bar",
  STATS_ENROLLMENT_PROGRESS: "stats-enrollment-progress",
};
