import {useSyncExternalStore} from 'react'
import {requiredContext} from '../../../shared/react'
import type {Reviews} from '../model/reviews'

export const [TutorProvider, useTutor] = requiredContext<Reviews>('Tutor')

export function useReviews() {
  const reviews = useTutor()
  return useSyncExternalStore(reviews.subscribe, reviews.state)
}
