import { describe, expect, test } from 'vitest'

import { hasLogValue, namedValuesText } from '../../../../../src/common/helpers/logging/named-values-text.js'

describe('#hasLogValue', () => {
  test.each([[null], [undefined], [''], [[]]])(
    'Should say %o has no value to log',
    (value) => {
      expect(hasLogValue(value)).toBe(false)
    }
  )

  test.each([[0], [false], ['text'], [['item']], [{}]])(
    'Should say %o has a value to log',
    (value) => {
      expect(hasLogValue(value)).toBe(true)
    }
  )
})

describe('#namedValuesText', () => {
  test('Should write each value as <name> <value>, in order', () => {
    expect(namedValuesText({ clientId: 'client-1', datasetCount: 2 })).toBe(
      'clientId client-1, datasetCount 2'
    )
  })

  test('Should join a list with commas and write an object as JSON', () => {
    expect(
      namedValuesText({
        clientIds: ['client-1', 'client-2'],
        file: { clientId: 'client-1', filename: 'people.json' }
      })
    ).toBe(
      'clientIds client-1,client-2, file {"clientId":"client-1","filename":"people.json"}'
    )
  })

  test('Should write a list of objects as each item JSON, joined with commas', () => {
    expect(
      namedValuesText({
        files: [{ filename: 'a.json' }, { filename: 'b.json' }]
      })
    ).toBe('files {"filename":"a.json"},{"filename":"b.json"}')
  })

  test('Should leave out a value that is null, missing, empty text or an empty list', () => {
    expect(
      namedValuesText({
        clientId: null,
        filename: {}.filename,
        key: '',
        clientIds: [],
        datasetCount: 3
      })
    ).toBe('datasetCount 3')
  })

  test('Should keep a value of 0 or false', () => {
    expect(namedValuesText({ datasetCount: 0, valid: false })).toBe(
      'datasetCount 0, valid false'
    )
  })

  test('Should write nothing when no value is named', () => {
    expect(namedValuesText({ clientId: null })).toBeUndefined()
    expect(namedValuesText()).toBeUndefined()
  })
})
