import assert from 'node:assert/strict';
import test from 'node:test';
import { assessCatalogueDraft, planCatalogueDraft } from './catalogue-intake.mjs';
const fixture={
  "id": "TEST-S01",
  "supplierId": "TEST",
  "version": 1,
  "digest": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
  "category": "test",
  "title": {
    "en": "Example",
    "ru": "Пример"
  },
  "description": {
    "en": "Example service",
    "ru": "Пример услуги"
  },
  "supplierContact": "test@example.invalid",
  "evidence": [
    {
      "field": "title",
      "sourceId": "synthetic",
      "verifiedAt": "2026-01-01"
    }
  ],
  "location": {
    "mode": "fixed",
    "address": "Example address",
    "mapsUrl": "https://maps.google.com/?q=1,2",
    "lat": 1,
    "lng": 2,
    "status": "verified"
  },
  "tariffs": [
    {
      "id": "TEST-T01",
      "amount": 100,
      "currency": "THB",
      "unit": "hour",
      "status": "confirmed",
      "taxes": "included",
      "validity": "2027-01-01"
    }
  ],
  "commercial": {
    "model": "commission",
    "status": "confirmed",
    "percent": 10,
    "base": "paid bookings",
    "settlement": "monthly",
    "paymentRecipient": "supplier",
    "paymentMethods": [
      "cash"
    ],
    "deposit": "none",
    "paymentTiming": "on completion",
    "cancellation": "free before 24h",
    "refund": "supplier",
    "validity": "2027-01-01"
  },
  "safety": {
    "status": "verified"
  },
  "fulfilment": "request",
  "attributes": {
    "duration": "60 minutes"
  },
  "rights": {
    "oss": {
      "status": "approved",
      "sourceId": "synthetic"
    },
    "myuno": {
      "status": "pending"
    }
  },
  "review": {
    "oss": {
      "status": "approved",
      "version": 1
    }
  }
};
const policy={"category":"test","requiredFields":["duration"]};
const clone=x=>JSON.parse(JSON.stringify(x)),assess=x=>assessCatalogueDraft(x,policy),plan=(d,c)=>planCatalogueDraft(d,c,policy);
test("channel rights isolated",()=>assert.equal((()=>assess(fixture).channels.oss.eligibleForSeparatePublicationReview&&!assess(fixture).channels.myuno.eligibleForSeparatePublicationReview)(),true));
test("draft never authorizes publication",()=>assert.equal((()=>plan(fixture,null).publicationAllowed===false)(),true));
test("missing address blocks",()=>assert.equal((()=>{const d=clone(fixture);d.location.address="Не подтверждено";return assess(d).missing.includes("location.address")})(),true));
test("spoof maps rejected",()=>assert.equal((()=>{const d=clone(fixture);d.location.mapsUrl="https://maps.google.com.evil.invalid/maps";return assess(d).missing.includes("location.mapsUrl")})(),true));
test("mobile zone accepted",()=>assert.equal((()=>{const d=clone(fixture);d.location={mode:"mobile",serviceArea:"Layan",status:"verified"};return !assess(d).missing.some(k=>k.startsWith("location"))})(),true));
test("currency and price fail closed",()=>assert.equal((()=>{const d=clone(fixture);d.tariffs[0].amount=0;d.tariffs[0].currency="baht";return assess(d).missing.includes("tariffs.0.amount")&&assess(d).missing.includes("tariffs.0.currency")})(),true));
test("zero commission explicit",()=>assert.equal((()=>{const d=clone(fixture);d.commercial.model="none";d.commercial.percent=0;return !assess(d).missing.includes("commercial.percent")})(),true));
test("missing payment method blocks",()=>assert.equal((()=>{const d=clone(fixture);d.commercial.paymentMethods=[];return assess(d).missing.includes("commercial.paymentMethods")})(),true));
test("identical version no-op",()=>assert.equal((()=>plan(fixture,fixture).action==="noop")(),true));
test("changed same version conflict",()=>assert.equal((()=>plan(fixture,{...fixture,digest:"b".repeat(64)}).action==="conflict")(),true));
test("older version stale",()=>assert.equal((()=>plan(fixture,{...fixture,version:2}).action==="stale")(),true));
test("published record preserved",()=>assert.equal((()=>plan({...fixture,version:2},{...fixture,published:true}).action==="stage_revision")(),true));
test("revision requires approval",()=>assert.equal((()=>!assess({...fixture,version:2}).channels.oss.eligibleForSeparatePublicationReview)(),true));
test("no evidence invalid",()=>assert.equal((()=>plan({...fixture,evidence:[]},null).action==="invalid")(),true));
test("category policy cannot be omitted",()=>assert.equal((()=>assessCatalogueDraft(fixture,undefined).missing.includes("category.schema"))(),true));
