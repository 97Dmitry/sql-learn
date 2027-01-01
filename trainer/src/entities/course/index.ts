import {requiredContext} from '../../shared/react'
import {Course} from './model/catalog'

export const [CourseProvider, useCourse] = requiredContext<Course>('Course')
export {Course, clean, taskText, type Skill, type Bundle, type Exercise, type Lesson, type Practice} from './model/catalog'
export {firstTask, material, reference, withPersonal, type LessonRequest, type Unit} from './model/personal'
export {inputs, type TrialPlan, type TrialPart, type TrialInput} from './model/trials'
export {compareObservation} from './model/observation'
export {checkTrial, discrepancy, fingerprint} from './model/offline'
export {example, warmupCheck} from './model/warmup'
export type {Project, ProjectStage, ProjectMetric} from './model/projects'
