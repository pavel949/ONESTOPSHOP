import {test} from 'node:test'
import assert from 'node:assert/strict'
import {homesForSale} from '../src/domain/saleStock'
import {purchaseState} from '../src/domain/leadDesk'
import {saleCountExact} from '../src/domain/residenceOffers'
import type {PhysicalUnit, PropertyComplex} from '../src/types'

const layout = (unitId: string, availableCount: number, extra = {}) => ({unitId, name: unitId, bedrooms: 1, areaSqm: 40, salePrice: 100000, availableCount, ...extra})
const home = (id: string, status = 'available', extra = {}) => ({id, propertyId: 'p', unitCode: id, bedrooms: 1, areaSqm: 40, status, offers: [{mode: 'sale', kind: 'new', price: 100000}], ...extra}) as unknown as PhysicalUnit
const project = (...unitSummaries: object[]) => ({id: 'p', dealModes: ['buy_new', 'buy_resale'], unitSummaries}) as unknown as PropertyComplex

test('a home listed in the register is not counted again as part of its layout', () => {
  const p = project(layout('t1', 12), layout('t2', 4, {bedrooms: 2, areaSqm: 70}))
  assert.equal(homesForSale(p).total, 16, 'without a register the typed numbers stand')
  const {total, byLayout} = homesForSale(p, [home('A1', 'available', {typeId: 't1'}), home('A2', 'available', {typeId: 't1'}), home('A3', 'sold', {typeId: 't1'})])
  assert.deepEqual([total, byLayout.get('t1'), byLayout.get('t2')], [6, 2, 4])
})

test('a register row without a layout joins the only one that fits, a different home adds to the total', () => {
  const p = project(layout('t1', 12))
  assert.equal(homesForSale(p, [home('A1')]).total, 1)
  assert.equal(homesForSale(p, [home('B1', 'available', {areaSqm: 95, bedrooms: 3})]).total, 13)
  assert.equal(homesForSale(p, [home('other', 'available', {propertyId: 'q'})]).total, 12)
})

test('the last home sold leaves nothing for sale, and a rented layout is not for sale', () => {
  assert.equal(homesForSale(project(layout('t1', 5)), [home('A1', 'sold', {typeId: 't1'})]).total, 0)
  assert.equal(homesForSale(project(layout('t1', 5, {salePrice: 0}))).total, 0)
  // The studio keeps one register row for a resale layout: it is the layout itself.
  assert.equal(homesForSale(project(layout('t1', 1)), [home('t1_unit', 'available', {typeId: 't1'})]).total, 1)
  assert.equal(homesForSale(project(layout('t1', 1)), [home('t1_unit', 'sold', {typeId: 't1'})]).total, 0)
})

test('a catalogue card prints a number only when it is certain', () => {
  assert.equal(saleCountExact(project(layout('t1', 1))), true)
  assert.equal(saleCountExact(project(layout('t1', 12))), false)
  assert.equal(saleCountExact(undefined), true)
})

test('the deal decides whether a request to buy still waits for an answer', () => {
  const at = (status: string, stage?: string) => purchaseState({status}, stage ? {stage} : undefined)
  assert.deepEqual([at('new'), at('new', 'inquiry'), at('in_review', 'inquiry')], ['open', 'open', 'taken'])
  assert.deepEqual([at('new', 'viewing'), at('new', 'reserved'), at('reserved')], ['answered', 'answered', 'answered'])
  assert.deepEqual([at('new', 'lost'), at('closed', 'inquiry'), purchaseState()], ['closed', 'closed', 'closed'])
})
