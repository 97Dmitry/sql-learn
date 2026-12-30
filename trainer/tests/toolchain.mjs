import assert from 'node:assert/strict'
import {createRequire} from 'node:module'

const require = createRequire(import.meta.url)
const {devDependencies, overrides} = require('../package.json')
const {dependencies} = require('vite-plus/package.json')

// A clean install may still deduplicate packages when an override is missing.
assert.equal(devDependencies.vite, dependencies.vite, 'Match the vite alias to Vite+ core')
assert.equal(overrides?.vite, '$vite', 'Use the project vite alias throughout the dependency tree')
assert.equal(overrides?.vitest, dependencies.vitest, 'Match the vitest override to Vite+')

const vite = require('vite/package.json')
assert.equal(`npm:${vite.name}@${vite.version}`, dependencies.vite, 'Unexpected installed Vite core')
assert.equal(require('vitest/package.json').version, dependencies.vitest, 'Unexpected installed Vitest version')
