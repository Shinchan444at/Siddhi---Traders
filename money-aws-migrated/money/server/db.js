import { PutCommand, GetCommand, UpdateCommand, ScanCommand, QueryCommand, BatchWriteCommand } from '@aws-sdk/lib-dynamodb';
import { ddb } from './aws.js';
import { config } from './config.js';
import { randomUUID } from 'node:crypto';

const now = () => new Date().toISOString();
const key = id => ({ pk: String(id) });

export async function listCollection(collection, opts = {}) {
  const items = [];
  let ExclusiveStartKey;
  do {
    const out = await ddb.send(new ScanCommand({
      TableName: config.tableName,
      FilterExpression: '#c = :c',
      ExpressionAttributeNames: { '#c': 'collection' },
      ExpressionAttributeValues: { ':c': collection },
      ExclusiveStartKey
    }));
    items.push(...(out.Items || []));
    ExclusiveStartKey = out.LastEvaluatedKey;
  } while (ExclusiveStartKey);

  let result = items;
  if (opts.field && opts.value !== undefined) result = result.filter(x => String(x[opts.field]) === String(opts.value));
  if (opts.orderBy) result.sort((a,b) => String(a[opts.orderBy] ?? '').localeCompare(String(b[opts.orderBy] ?? '')));
  if (opts.direction === 'desc') result.reverse();
  if (opts.limit) result = result.slice(0, Number(opts.limit));
  return result.map(({ collection: _collection, ...item }) => item);
}

export async function getDocument(collection, id) {
  const out = await ddb.send(new GetCommand({ TableName: config.tableName, Key: key(`${collection}#${id}`) }));
  if (!out.Item) return null;
  const { collection: _collection, ...item } = out.Item;
  return item;
}

export async function putDocument(collection, id, data, merge = true) {
  const existing = merge ? await getDocument(collection, id) : null;
  const item = { ...(existing || {}), ...data, id: String(id), collection, updatedAt: now() };
  if (!item.createdAt) item.createdAt = now();
  await ddb.send(new PutCommand({ TableName: config.tableName, Item: { pk: `${collection}#${id}`, ...item } }));
  return item;
}

export async function addDocument(collection, data) {
  const id = data.id || randomUUID();
  return putDocument(collection, id, data, false);
}

export async function patchDocument(collection, id, data) {
  return putDocument(collection, id, data, true);
}

export async function batchPatch(collection, ids, data) {
  // Keep operations simple and reliable; DynamoDB BatchWrite does not support Update.
  return Promise.all(ids.map(id => patchDocument(collection, id, data)));
}
