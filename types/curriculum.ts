import { ComponentType } from 'react'

export interface Course {
  id: string
  name: string
  credits: number
  workload?: number
  description?: string
  prerequisites?: string[]
  equivalents?: string[]
  type?: "mandatory" | "optional"
  phase: number

  tracks?: Record<number, { type: "mandatory" | "optional"; phase: number }>

  enfase?: [number, number]
}

export interface Habilitacao {
  label: string
  name: string
}

export interface Enfase {
  label: string
  options: Habilitacao[]
}

export interface Phase {
  number: number
  name: string
  courses: Course[]
}

export interface Curriculum {
  id: string
  name: string
  department: string
  totalPhases: number
  courses: Course[]
  habilitacoes?: Habilitacao[]
  habilitacao?: number
  allCourses?: Course[]
  enfases?: Enfase[]
  enfaseChoice?: number[]
}
