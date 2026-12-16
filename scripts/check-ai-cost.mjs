import assert from 'node:assert/strict'
import { costMicroUsd } from '../supabase/functions/_shared/ai-config.ts'

assert.equal(costMicroUsd('haiku', 1000, 0), 100)
assert.equal(costMicroUsd('haiku', 0, 1000), 500)
assert.equal(costMicroUsd('haiku', 5, 1), 1)
assert.equal(costMicroUsd('haiku', 6, 1), 2)
assert.equal(costMicroUsd('sonnet', 1000, 1000), 12000)
console.log('AI pricing and integer ledger rounding passed')
