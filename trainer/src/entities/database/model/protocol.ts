import type {Answer} from '../../../shared/sql'
import type {Signature} from './sqlHelp'

export type Request = {sql: string; sandbox: boolean}
export type Ready = {pid?: number; version: string; locale: string; signatures: Signature[]}
export type WorkerMessage = {ready: Ready} | {fatal: string} | {answer: Answer; transaction?: 'I'|'T'|'E'}
