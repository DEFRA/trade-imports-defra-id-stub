import { hasLogValue, namedValuesText } from './named-values-text.js'

const fieldsWithLogValues = (fields) =>
  Object.fromEntries(
    Object.entries(fields).filter(([, value]) => hasLogValue(value))
  )

const nestedUnlessEmpty = (key, fields) => {
  const withValues = fieldsWithLogValues(fields)
  return Object.keys(withValues).length === 0 ? {} : { [key]: withValues }
}

export const tenantFields = ({ organisationId, ...values } = {}) =>
  nestedUnlessEmpty('tenant', {
    id: organisationId,
    message: namedValuesText(values)
  })
