import {registerHooks} from 'node:module'

// Resolve the same local TypeScript modules Vite uses in the browser.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(context.parentURL?.includes('/shared/steps/') && specifier.startsWith('./') &&
      !specifier.endsWith('.ts') ? specifier + '.ts' : specifier, context)
  },
})
export const {analyzeSQL, explainSQL, planTrace, decodeTrace} = await import('../src/shared/steps/index.ts')
hooks.deregister()
