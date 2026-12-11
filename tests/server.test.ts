import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Request, Response } from 'express';
import { bankWireDetails, promptPayId, publicPaymentRails, thbPerUsd } from '../server/paymentConfig';
import { createRateLimiter } from '../server/security';

function withEnv<T>(vars: Record<string, string | undefined>, fn: () => T): T {
  const saved: Record<string, string | undefined> = {};
  for (const k of Object.keys(vars)) {
    saved[k] = process.env[k];
    if (vars[k] === undefined) delete process.env[k];
    else process.env[k] = vars[k];
  }
  try {
    return fn();
  } finally {
    for (const k of Object.keys(saved)) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
}

const BANK_ENV = {
  BANK_WIRE_BANK_NAME: undefined,
  BANK_WIRE_SWIFT: undefined,
  BANK_WIRE_ACCOUNT_NAME: undefined,
  BANK_WIRE_ACCOUNT_NUMBER: undefined,
};

test('payments: production without bank settings offers no bank transfer and no PromptPay', () => {
  withEnv({ ...BANK_ENV, NODE_ENV: 'production' }, () => {
    assert.equal(bankWireDetails(), null);
    assert.equal(promptPayId(), null);
    const rails = publicPaymentRails();
    assert.equal(rails.bankWire, null);
    assert.equal(rails.promptPay, false);
    assert.equal(rails.demo, false);
  });
});

test('payments: production uses the configured bank account, and only when all four fields are set', () => {
  withEnv(
    {
      NODE_ENV: 'production',
      BANK_WIRE_BANK_NAME: 'Test Bank',
      BANK_WIRE_SWIFT: 'TESTTHBK',
      BANK_WIRE_ACCOUNT_NAME: 'Test Co',
      BANK_WIRE_ACCOUNT_NUMBER: '123',
    },
    () => assert.equal(bankWireDetails()?.accountNumber, '123')
  );
  withEnv({ ...BANK_ENV, NODE_ENV: 'production', BANK_WIRE_BANK_NAME: 'Only a name' }, () =>
    assert.equal(bankWireDetails(), null)
  );
});

test('payments: development shows clearly labelled demo rails, never a real-looking account', () => {
  withEnv({ ...BANK_ENV, NODE_ENV: 'development' }, () => {
    const bank = bankWireDetails();
    assert.ok(bank && /DEMO/.test(bank.bankName) && /DEMO/.test(bank.accountName));
    assert.equal(publicPaymentRails().demo, true);
  });
});

test('payments: THB rate comes from the environment and ignores nonsense values', () => {
  withEnv({ THB_PER_USD: '36.2' }, () => assert.equal(thbPerUsd(), 36.2));
  withEnv({ THB_PER_USD: 'abc' }, () => assert.equal(thbPerUsd(), 34.5));
  withEnv({ THB_PER_USD: '0' }, () => assert.equal(thbPerUsd(), 34.5));
});

function fakeRes() {
  const headers: Record<string, string> = {};
  const res = {
    statusCode: 200,
    body: undefined as unknown,
    setHeader(k: string, v: string) {
      headers[k] = v;
      return res;
    },
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(b: unknown) {
      res.body = b;
      return res;
    },
    headers,
  };
  return res;
}

test('rate limiter: blocks after the limit, per key, and sets Retry-After', () => {
  const limiter = createRateLimiter({ windowMs: 60_000, max: () => 2, key: (r) => String((r as unknown as { k: string }).k) });
  const call = (k: string) => {
    const res = fakeRes();
    let passed = false;
    limiter({ k } as unknown as Request, res as unknown as Response, () => {
      passed = true;
    });
    return { passed, res };
  };
  assert.equal(call('a').passed, true);
  assert.equal(call('a').passed, true);
  const blocked = call('a');
  assert.equal(blocked.passed, false);
  assert.equal(blocked.res.statusCode, 429);
  assert.ok(Number(blocked.res.headers['Retry-After']) > 0);
  assert.equal(call('b').passed, true, 'another client is unaffected');
});
