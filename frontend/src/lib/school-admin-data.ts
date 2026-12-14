export type SchoolClass = {
  id: string;
  name: string;
  section: string;
  subjects: string[];
};

export type SchoolTeacher = {
  id: string;
  accountId?: string;
  name: string;
  email: string;
  classId: string;
  subjects: string[];
  isClassTeacher?: boolean;
  classAssignments?: Array<{
    classId: string;
    subjects: string[];
    isClassTeacher: boolean;
  }>;
  portalPassword?: string;
};

export type SchoolStudent = {
  id: string;
  name: string;
  email: string;
  rollNumber: string;
  classId: string;
  subjects: string[];
  portalPassword?: string;
  profileImageUrl?: string | null;
};

export type DatesheetEntry = {
  id: string;
  termId: string;
  classId: string;
  date: string;
  subject: string;
  startTime: string;
  endTime: string;
};

export type SchoolTerm = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  active: boolean;
};

export function generateStudentPassword() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const values = crypto.getRandomValues(new Uint32Array(10));
  return Array.from(values, (value) => alphabet[value % alphabet.length]).join("");
}

export const classesStorageKey = "quizora-school-classes";
export const teachersStorageKey = "quizora-school-teachers";
export const studentsStorageKey = "quizora-school-students";
export const datesheetsStorageKey = "quizora-school-datesheets";
export const termsStorageKey = "quizora-school-terms";

export const defaultClasses: SchoolClass[] = [
  {
    id: "class-9-a",
    name: "Class 9",
    section: "A",
    subjects: ["Mathematics", "Science", "English"],
  },
  {
    id: "class-10-a",
    name: "Class 10",
    section: "A",
    subjects: ["Mathematics", "Physics", "English"],
  },
];

export const defaultTeachers: SchoolTeacher[] = [
  {
    id: "teacher-1",
    name: "Ayesha Khan",
    email: "ayesha.khan@example.com",
    classId: "class-9-a",
    subjects: ["Mathematics"],
  },
  {
    id: "teacher-2",
    name: "Rohan Mehta",
    email: "rohan.mehta@example.com",
    classId: "class-10-a",
    subjects: ["Physics"],
  },
];

export function readStoredData<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") {
    return fallback;
  }

  const storedValue = window.localStorage.getItem(key);
  if (!storedValue) {
    return fallback;
  }

  try {
    return JSON.parse(storedValue) as T;
  } catch {
    window.localStorage.removeItem(key);
    return fallback;
  }
}

export function normalizeTeachers(
  teachers: Array<
    SchoolTeacher | (Omit<SchoolTeacher, "subjects"> & { subject: string })
  >,
): SchoolTeacher[] {
  return teachers.map((teacher) => {
    const legacyTeacher = teacher as Omit<SchoolTeacher, "subjects"> & {
      subject?: string;
    };
    return {
      ...teacher,
      subjects:
        "subjects" in teacher && Array.isArray(teacher.subjects)
          ? teacher.subjects
          : legacyTeacher.subject
            ? [legacyTeacher.subject]
            : [],
    };
  });
}
