import { describe, expect, test } from 'vitest'

import { tenantFields } from '../../../../../src/common/helpers/logging/log-fields.js'

describe('#tenantFields', () => {
  test('Should put the organisation id in tenant.id and the other values in tenant.message as name-value pairs', () => {
    expect(
      tenantFields({
        organisationId: 'org-1',
        clientId: 'client-1',
        filename: 'people.json'
      })
    ).toEqual({
      tenant: { id: 'org-1', message: 'clientId client-1, filename people.json' }
    })
  })

  test('Should write only tenant.id for an organisation with no other value', () => {
    expect(tenantFields({ organisationId: 'org-1' })).toStrictEqual({
      tenant: { id: 'org-1' }
    })
  })

  test('Should write only tenant.message for values with no organisation', () => {
    expect(tenantFields({ clientId: 'client-1' })).toStrictEqual({
      tenant: { message: 'clientId client-1' }
    })
  })

  test.each([
    [{}],
    [{ organisationId: null, clientId: null }],
    [{ organisationId: '', clientIds: [] }],
    [undefined]
  ])('Should write no tenant for %o', (values) => {
    expect(tenantFields(values)).toEqual({})
  })
})
