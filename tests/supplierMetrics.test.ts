import test from 'node:test';
import assert from 'node:assert/strict';
import { supplierMetrics, type SupplierData } from '../src/domain/supplierMetrics';

const base = { ownerId: 'owner', destinationId: 'phuket', approvalStatus: 'approved' as const, title: 'Listing' };
const order = { userId: 'buyer', destinationId: 'phuket', status: 'completed' as const };
const invoice = { ...order, id: 'invoice', payeeId: 'owner', clientName: 'Test', dateCreated: '', dueDate: '',
  billingType: 'service' as const, referenceId: 'ticket', amount: 10, platformCommission: 1.1, providerPayout: 8.9, status: 'paid' as const };
const data: SupplierData = {
  uid: 'owner', destinationId: 'phuket', propertyComplexes: [{ ...base, id: 'house' }],
  providers: [{ ...base, id: 'other', name: 'Other', ownerId: 'foreign' }],
  catalogOfferings: [{ ...base, id: 'tour' }], charters: [{ ...base, id: 'car', category: 'car', approvalStatus: 'pending' }],
  tickets: [{ ...order, id: 'ticket', providerId: 'tour', price: 10, providerOwnerId: 'owner' }],
  bookings: ['house', 'car'].map(stayId => ({ ...order, id: stayId, stayId, stayOwnerId: 'owner', totalAmount: 10 })),
  invoices: [invoice, { ...invoice, id: 'rent', referenceId: 'house', billingType: 'rental', status: 'escrow' },
    { ...invoice, id: 'fleet', referenceId: 'car', billingType: 'rental', status: 'unpaid' }],
};
test('inventory, marketplace orders and earnings scoped by user, destination and listing', () => {
  const m = supplierMetrics(data);
  assert.deepEqual([m.approved,m.pending,m.completed,m.unreconciled,m.paid,m.commission,m.payable,m.unpaid,m.escrow], [2,1,3,0,10,1.1,8.9,10,10]);
  assert.equal(supplierMetrics(data,'property:house').paid, 0);
  assert.equal(supplierMetrics(data,'car:car').unpaid, 10);
  assert.equal(supplierMetrics(data,'catalog:tour').completed, 1);
  assert.equal(supplierMetrics({...data,uid:null}).listings.length, 0);
  assert.equal(supplierMetrics({...data,destinationId:'elsewhere'}).paid, 0);
  assert.equal(supplierMetrics({...data,bookings:data.bookings.map(b=>({...b,directOrderId:'d'}))}).completed, 1);
});
test('duplicate, inconsistent and foreign invoices are not revenue', () => {
  for (const invoices of [[invoice,invoice],[{...invoice,payeeId:'other'}],[{...invoice,reviewRequired:true}],[{...invoice,amount:20}],[{...invoice,userId:'other'}]]) {
    const m = supplierMetrics({...data,invoices},'catalog:tour');
    assert.equal(m.unreconciled,1);
    assert.equal(m.payable,0);
  }
  const refund = supplierMetrics({...data,tickets:[{...data.tickets[0],status:'cancelled'}],invoices:[{...invoice,status:'refunded'}]});
  assert.deepEqual([refund.refunded,refund.cancelled,refund.paid],[10,1,0]);
});
