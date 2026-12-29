import { S3Client, ListObjectsV2Command, GetObjectCommand, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3'
import { config } from '../config/config.js'
import { createLogger } from '../common/helpers/logging/logger.js'
import { proxyAgents } from '../common/helpers/proxy/setup-proxy.js'
import { schema } from './schema.js'

const { s3Bucket } = config.get('aws')
const logger = createLogger()

const tenantFields = (values) => ({
  tenant: {
    message: Object.entries(values)
      .map(([name, value]) => `${name} ${value}`)
      .join(', ')
  }
})

let s3Client

function getClient () {
  if (s3Client === undefined) {
    const { s3Enabled, region, endpoint, accessKeyId, secretAccessKey } = config.get('aws')
    const requestHandler = proxyAgents()
    s3Client = s3Enabled
      ? new S3Client({
        region,
        ...(requestHandler && { requestHandler }),
        ...(endpoint && {
          endpoint,
          forcePathStyle: true,
          credentials: { accessKeyId, secretAccessKey }
        })
      })
      : null
  }
  return s3Client
}

async function listObjects ({ prefix, delimiter = '/' } = {}) {
  const command = new ListObjectsV2Command({
    Bucket: s3Bucket,
    ...(prefix && { Prefix: prefix }),
    Delimiter: delimiter
  })
  return getClient().send(command)
}

function filterAndSortJsonFiles (contents = []) {
  return contents
    .filter(obj => obj.Key?.endsWith('.json'))
    .sort((a, b) => new Date(b.LastModified) - new Date(a.LastModified))
}

async function fetchJsonObject (key) {
  const getCommand = new GetObjectCommand({ Bucket: s3Bucket, Key: key })
  const getResponse = await getClient().send(getCommand)
  const dataString = await getResponse.Body.transformToString()
  return JSON.parse(dataString)
}

function validatePeopleData (raw, clientId) {
  const { error } = schema.validate(raw, { abortEarly: false })

  if (error) {
    logger.error({ err: error, ...tenantFields({ clientId }) }, 'Invalid S3 data file')
    return null
  }

  return raw.people
}

function formatTimestamp (date) {
  return new Date(date).toISOString().slice(0, 16).replace('T', ' ')
}

export async function getLatestS3Data (clientId) {
  if (!getClient()) {
    return null
  }

  try {
    const listResponse = await listObjects({ prefix: `${clientId}/` })
    if (!listResponse.Contents || listResponse.Contents.length === 0) {
      logger.info(tenantFields({ clientId }), 'No JSON files found in S3 bucket for client')
      return null
    }

    const jsonFiles = filterAndSortJsonFiles(listResponse.Contents)

    if (jsonFiles.length === 0) {
      logger.info(tenantFields({ clientId }), 'No JSON files found in S3 bucket for client')
      return null
    }

    const mostRecentFile = jsonFiles[0]
    logger.info(tenantFields({ clientId, key: mostRecentFile.Key }), 'Loading most recent S3 data file')
    const raw = await fetchJsonObject(mostRecentFile.Key)
    const people = validatePeopleData(raw, clientId)

    if (!people) {
      return null
    }

    logger.info(tenantFields({ clientId }), 'Loaded and validated S3 data')
    return people
  } catch (error) {
    logger.error({ err: error, ...tenantFields({ clientId }) }, 'Error loading S3 data')
    return null
  }
}

export async function getS3Datasets () {
  if (!getClient()) {
    return []
  }

  try {
    const listResponse = await listObjects()
    const prefixes = listResponse.CommonPrefixes || []

    if (prefixes.length === 0) {
      logger.info('No client folders found in S3 bucket')
      return []
    }

    const datasets = []
    for (const prefixObj of prefixes) {
      const clientId = prefixObj.Prefix.replace(/\/$/, '')
      const clientObjects = await listObjects({ prefix: `${clientId}/` })
      const jsonFiles = filterAndSortJsonFiles(clientObjects.Contents || [])
      if (jsonFiles.length > 0) {
        const mostRecentFile = jsonFiles[0]

        const validation = await validateDatasetFile(mostRecentFile.Key)

        datasets.push({
          clientId,
          filename: mostRecentFile.Key.split('/').pop(),
          lastModified: formatTimestamp(mostRecentFile.LastModified),
          ...validation
        })
      }
    }
    logger.info(tenantFields({ datasetCount: datasets.length }), 'Found datasets in S3')
    return datasets
  } catch (error) {
    logger.error({ err: error }, 'Error listing S3 datasets')
    return []
  }
}

export async function downloadS3File (clientId, filename) {
  if (!getClient()) {
    return null
  }

  try {
    const key = `${clientId}/${filename}`
    const getCommand = new GetObjectCommand({ Bucket: s3Bucket, Key: key })
    const getResponse = await getClient().send(getCommand)
    return getResponse.Body.transformToString()
  } catch (error) {
    logger.error({ err: error, ...tenantFields({ clientId, filename }) }, 'Error downloading S3 file')
    return null
  }
}

async function validateDatasetFile (key) {
  try {
    const raw = await fetchJsonObject(key)
    const { error } = schema.validate(raw, { abortEarly: false })

    if (error) {
      return {
        valid: false,
        errorMessage: error.message
      }
    }

    return { valid: true }
  } catch (error) {
    return {
      valid: false,
      errorMessage: `Failed to parse JSON: ${error.message}`
    }
  }
}

export async function uploadS3File (clientId, filename, content) {
  if (!getClient()) {
    throw new Error('S3 client not initialized')
  }

  try {
    const key = `${clientId}/${filename}`
    const putCommand = new PutObjectCommand({
      Bucket: s3Bucket,
      Key: key,
      Body: content,
      ContentType: 'application/json'
    })
    await getClient().send(putCommand)
    logger.info(tenantFields({ clientId, filename }), 'Uploaded S3 file')
    return { success: true, key }
  } catch (error) {
    logger.error({ err: error, ...tenantFields({ clientId, filename }) }, 'Error uploading S3 file')
    throw error
  }
}

export async function deleteS3File (clientId, filename) {
  if (!getClient()) {
    throw new Error('S3 client not initialized')
  }

  try {
    const key = `${clientId}/${filename}`
    const deleteCommand = new DeleteObjectCommand({
      Bucket: s3Bucket,
      Key: key
    })
    await getClient().send(deleteCommand)
    logger.info(tenantFields({ clientId, filename }), 'Deleted S3 file')
    return { success: true }
  } catch (error) {
    logger.error({ err: error, ...tenantFields({ clientId, filename }) }, 'Error deleting S3 file')
    throw error
  }
}
