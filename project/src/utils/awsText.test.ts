import { apiMessage, describeSync, optimizerNote, parseRegions, usdPrecise } from './awsText';
import { describeAudit } from './auditText';

describe('parseRegions', () => {
  it('splits on commas and spaces, lower-cases and drops repeats', () => {
    expect(parseRegions('US-East-1, eu-west-1  us-east-1')).toEqual({ regions: ['us-east-1', 'eu-west-1'] });
  });
  it('wants between one and five', () => {
    expect(parseRegions('').error).toMatch(/at least one/i);
    expect(parseRegions('us-east-1 us-east-2 us-west-1 us-west-2 eu-west-1 eu-west-2').error).toMatch(/at most 5/i);
  });
  it('names a value that is not a region', () => {
    expect(parseRegions('us-east-1, nowhere').error).toBe('"nowhere" is not an AWS region name such as us-east-1.');
    expect(parseRegions('us-east-1;rm').error).toMatch(/not an AWS region/);
  });
  it('accepts the longer names AWS uses', () => {
    expect(parseRegions('ap-southeast-1 us-gov-west-1').regions).toEqual(['ap-southeast-1', 'us-gov-west-1']);
  });
});

describe('apiMessage', () => {
  const err = (status: number, detail: unknown, headers: Record<string, string> = {}) => ({ response: { status, data: { detail }, headers } });
  it('uses the server text where it is a sentence', () => {
    expect(apiMessage(err(502, 'AWS refused EC2 access. Check the role\'s policy.'), 'x')).toBe('AWS refused EC2 access. Check the role\'s policy.');
  });
  it('uses the first message of a validation error', () => {
    expect(apiMessage(err(422, [{ msg: 'Value error, Enter an IAM role ARN such as arn:aws:iam::123456789012:role/Name' }]), 'x'))
      .toBe('Enter an IAM role ARN such as arn:aws:iam::123456789012:role/Name');
  });
  it('says when to retry a rate limit that has no useful text', () => {
    expect(apiMessage(err(429, 'Cost data was refreshed recently. Cost Explorer bills per request, so try again later.', { 'retry-after': '7200' }), 'x'))
      .toBe('Cost data was refreshed recently. Cost Explorer bills per request, so try again later. Try again in about 2 hours.');
  });
  it('explains a 403 as a permission issue', () => {
    expect(apiMessage(err(403, 'Forbidden'), 'x')).toMatch(/not allowed/i);
  });
  it('falls back when there is nothing to say', () => {
    expect(apiMessage(new Error('boom'), 'Could not save.')).toBe('Could not save.');
    expect(apiMessage(undefined, 'Could not save.')).toBe('Could not save.');
  });
});

describe('describeSync', () => {
  const s = { counts: { ec2_instance: 3, ebs_volume: 1, rds_instance: 0 }, added: 2, updated: 1, removed: 1 };
  it('counts what was found and what changed, with the right plurals', () => {
    expect(describeSync(s)).toBe('3 instances, 1 volume, 0 databases found. 2 added, 1 updated, 1 removed.');
  });
});

describe('optimizerNote', () => {
  it('is empty when everything worked or nothing is known', () => {
    expect(optimizerNote(undefined)).toBeNull();
    expect(optimizerNote({ status: 'ok', message: null, regions: {}, recommendations: 3 })).toBeNull();
  });
  it('passes on the server message otherwise', () => {
    expect(optimizerNote({ status: 'not_enabled', message: 'Compute Optimizer is not turned on.', regions: {}, recommendations: 0 })).toBe('Compute Optimizer is not turned on.');
  });
});

describe('usdPrecise', () => {
  it('shows cents for a currency and falls back to the code for an unknown one', () => {
    expect(usdPrecise(1234.5, 'USD')).toBe('$1,234.50');
    expect(usdPrecise(5, 'EUR')).toBe('€5.00');
    expect(usdPrecise(5, 'not a code')).toBe('5.00 not a code');
  });
});

describe('describeAudit for AWS', () => {
  const ev = (action: string, target: string | null = null, detail: Record<string, unknown> | null = null) => ({ id: 1, at: '2026-12-24T10:00:00', actor_id: null, actor_email: null, action, target, detail, address: null });
  it('words the AWS actions', () => {
    expect(describeAudit(ev('aws.connect', '123456789012'))).toBe('Saved the AWS role for account 123456789012');
    expect(describeAudit(ev('aws.connect'))).toBe('Created the AWS connection');
    expect(describeAudit(ev('aws.test', '123456789012', { ok: true }))).toBe('Tested the AWS connection: connected (account 123456789012)');
    expect(describeAudit(ev('aws.test', '123456789012', { ok: false }))).toBe('Tested the AWS connection: failed (account 123456789012)');
    expect(describeAudit(ev('aws.disconnect'))).toBe('Removed the AWS connection');
    expect(describeAudit(ev('aws.costs_refresh', '123456789012', { total: 1234.5, currency: 'USD' }))).toBe('Refreshed AWS costs: $1,234.50 over 30 days');
  });
  it('says whether an AWS sync was scheduled and what it changed', () => {
    const d = { regions: ['us-east-1'], added: 2, updated: 1, removed: 0, scheduled: true };
    expect(describeAudit(ev('aws.sync', '123456789012', d))).toBe('Scheduled AWS sync of us-east-1: 2 added, 1 updated, 0 removed');
    expect(describeAudit(ev('aws.sync', '123456789012', { ...d, scheduled: false, regions: ['us-east-1', 'eu-west-1'] }))).toBe('Synced AWS us-east-1, eu-west-1: 2 added, 1 updated, 0 removed');
  });
});
