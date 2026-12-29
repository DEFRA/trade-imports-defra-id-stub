import { afterEach, beforeEach, expect, vi } from 'vitest'

import { createLogger } from '../../src/common/helpers/logging/logger.js'
import { logDestination } from '../../src/common/helpers/logging/logger-options.js'

/**
 * Records, for each test in the calling block, every line the service's logger
 * writes at `level` and above, parsed, in the order written.
 *
 * @param {object} [options]
 * @param {string} [options.level] - the lowest level recorded
 * @returns {object[]} the lines, emptied before each test
 */
export const recordLogLines = ({ level = 'info' } = {}) => {
  const logger = createLogger()
  const lines = []
  let levelBefore

  beforeEach(() => {
    lines.length = 0
    levelBefore = logger.level
    logger.level = level
    vi.spyOn(logDestination, 'write').mockImplementation((text) => {
      lines.push(JSON.parse(text))
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    logger.level = levelBefore
  })

  return lines
}

/** A logged line at `level` with `message`, carrying at least `fields`. */
export const loggedLine = ({ level, message, fields = {} }) =>
  expect.objectContaining({ 'log.level': level, message, ...fields })
