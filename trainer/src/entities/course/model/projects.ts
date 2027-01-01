export type ProjectMetric = {
  id: string
  title: string
  method: string
  control: string
  error: string
  sample: {input: string; expected: string; incorrect: string}
}

export type ProjectStage = {
  id: string
  title: string
  task: string
  check: string
  skills: string[]
  materials: string[]
  exercises: string[]
  labs: string[]
}

export type Project = {
  id: string
  title: string
  brief: string
  data: string
  deliverable: string
  environment: 'local'|'postgres'|'sessions'
  waiting_graph: boolean
  stages: ProjectStage[]
  metrics: ProjectMetric[]
  mistake: string
  defense: string[]
}
