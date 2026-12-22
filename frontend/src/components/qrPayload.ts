import type { Student } from '../api/studentAuth'

/** Interim handoff format; keep encoding separate from presentation. */
export function encodeStudentQr(student: Pick<Student, 'studentId' | 'name'>): string {
  return JSON.stringify({ studentId: student.studentId, name: student.name })
}
