import type { Card, Plan } from './model'
export type PersonalProvider = 'openai' | 'anthropic' | 'deepseek'
export type Personal = { id: PersonalProvider; key: string; model: string }
export type ChatInput = {
  prompt: string
  context: string
  history: { role: 'user' | 'assistant'; content: string }[]
}
type Reviewed = Pick<Card, 'id' | 'kind' | 'body' | 'title'>
type Wire = { headers: Record<string, string>; payload: Record<string, unknown> }
export const defaults: Readonly<Record<PersonalProvider, string>>
export const endpoints: Readonly<Record<PersonalProvider, string>>
export function validPersonal(id: unknown, value: unknown): boolean
export function wantsNotes(prompt: string): boolean
export function validateBrowserPlan(value: unknown, context: Reviewed[], allowDraft: boolean): Plan
export const canvasPrefix:string
export const deepSeekErrors:readonly string[]
export function chatRequest(config: Personal, input: ChatInput, browser?: boolean): Wire
export function readAnswer(id: string, data: unknown): string
export function planRequest(config: Personal, input: { prompt: string; context: Reviewed[] }): Wire

export function instructions(allowDraft: boolean): string
export type WebLink = {
  url: string
  title: string
  preview?: string
  credit?: string
  licence?: string
  licenceURL?: string
}
export type Research = { web: boolean; board: boolean; visuals: { label: string; data: string }[] }
export type ResearchInput = ChatInput & { research: Research }
export type ResearchAnswer = { answer: string; links: WebLink[] }
export const researchModels: Readonly<{'gpt-6.2-sol': string; 'gpt-6.3-astra': string}>
export type ResearchModel = keyof typeof researchModels
export const researchURL: string
export function validResearch(o: unknown): boolean
export const researchEndpoints: Readonly<Record<PersonalProvider, string>>
export function supportsVisuals(id: string, model: string): boolean
export function researchRequest(config: Personal, input: ResearchInput, browser?: boolean): Wire
export function researchAnswer(data: unknown, web: boolean, id?: PersonalProvider): ResearchAnswer
