const {createHmac, timingSafeEqual} = require('node:crypto');

const schools = {
  'byuwrapped.builtbyaether.com': ['byu-football', 'BYU_CREDENTIAL'],
  'usuwrapped.builtbyaether.com': ['utah-state', 'USU_CREDENTIAL'],
  'suu.builtbyaether.com': ['suu', 'SUU_CREDENTIAL'],
};
const age = 604800;
const windowSeconds = 300;
const sign = (secret, value) => createHmac('sha256', secret).update(value).digest('hex');
const reply = (statusCode, cookies) => ({
  statusCode, ...(cookies ? {cookies} : {}),
  headers: {'cache-control':'no-store', 'content-type':'application/json',
    ...(statusCode === 429 ? {'retry-after':String(windowSeconds)} : {})},
  body: JSON.stringify({ok: statusCode === 200}),
});

function unlock({credentials, takeAttempt, now = Date.now}) {
  return async event => {
    const ctx = event.requestContext;
    const host = ctx?.domainName;
    if (ctx?.http?.method !== 'POST') return reply(405);
    const school = Object.hasOwn(schools, host) && schools[host];
    if (!school || event.headers?.origin !== 'https://' + host || !ctx.http.sourceIp) return reply(403);
    const code = event.headers['x-demo-code'];
    if (!/^\d{4}$/.test(code)) return reply(401);
    const [audience, key] = school;
    const credential = /^([a-f0-9]{64}):([a-f0-9]{64})$/.exec(credentials[key]);
    if (!credential) return reply(503);
    const seconds = Math.floor(now() / 1000);
    try {
      if (!await takeAttempt(ctx.http.sourceIp, Math.floor(seconds / windowSeconds))) return reply(429);
    } catch {
      return reply(503);
    }
    const [, secret, expected] = credential;
    if (!timingSafeEqual(Buffer.from(sign(secret, 'code:' + code), 'hex'), Buffer.from(expected, 'hex'))) return reply(401);
    const expires = seconds + age;
    const session = expires + '.' + sign(secret, 'session:' + audience + ':' + expires);
    return reply(200, ['__Host-wrapped-demo=' + session + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + age]);
  };
}

function counters(db, table, Transaction) {
  return async (ip, interval) => {
    const expires = String((interval + 2) * windowSeconds);
    const update = (key, limit) => ({Update:{
      TableName: table, Key: {key: {S: interval + ':' + key}},
      UpdateExpression: 'SET expires = :expires ADD attempts :one',
      ConditionExpression: 'attribute_not_exists(attempts) OR attempts < :limit',
      ExpressionAttributeValues: {':expires':{N:expires}, ':one':{N:'1'}, ':limit':{N:String(limit)}},
    }});
    try {
      await db.send(new Transaction({TransactItems:[update('global', 45), update('ip:' + ip, 10)]}));
      return true;
    } catch (error) {
      if (error.name === 'TransactionCanceledException' &&
          error.CancellationReasons?.some(item => item.Code === 'ConditionalCheckFailed')) return false;
      throw error;
    }
  };
}

exports.unlock = unlock;
exports.counters = counters;
if (process.env.ATTEMPT_TABLE) {
  const {DynamoDBClient, TransactWriteItemsCommand} = require('@aws-sdk/client-dynamodb');
  exports.handler = unlock({
    credentials:process.env,
    takeAttempt:counters(new DynamoDBClient(), process.env.ATTEMPT_TABLE, TransactWriteItemsCommand),
  });
}
