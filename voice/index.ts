export * from './types.js'
export { VoiceLayer } from './voice-layer.js'
export { VoiceNavRouter, findBestEntityMatch } from './voice-router.js'
export { classifyLocally, findBestRouteMatch, findBestActionMatch, stringSimilarity } from './intent-classifier.js'
export { buildVoiceFeedbackDisplay, buildActionResultDisplay } from './voice-feedback.js'
export { createListResolver } from './list-resolver.js'
export { extractActionParams } from './action-params.js'

/** Convenience: type-checks the route array and returns it as-is. */
export function defineVoiceRoutes(routes: import('./types.js').VoiceRoute[]): import('./types.js').VoiceRoute[] {
  return routes
}

/** Convenience: type-checks the action array and returns it as-is. */
export function defineVoiceActions(actions: import('./types.js').VoiceAction[]): import('./types.js').VoiceAction[] {
  return actions
}
