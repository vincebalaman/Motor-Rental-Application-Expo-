import './register-booking-imports.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { recordPracticeReceipt, listPracticeReceipts, practiceAmount } from '../src/services/practice-in-person.ts';
const { createDemoPaymentService } = await import('../src/services/demo-payments.ts');
const booking={id:'booking',client_id:'client',status:'approved',total_centavos:10000,pickup_date:'2099-01-01'};
const admin={id:'admin',role:'admin'};
const payment={id:'DEMO-IP-request',method:'cash',amount:4000,reference:' R-001 '};
function fixture(){const map=new Map();const storage={getItem:async key=>map.get(key)??null,setItem:async(key,value)=>{map.set(key,value);},removeItem:async key=>{map.delete(key);}};return{map,storage};}
test('in-person receipt retains amount, method, reference and admin without changing booking state',async()=>{
 const {storage}=fixture();const row=await recordPracticeReceipt(storage,booking,admin,payment,async()=>0);
 assert.equal(row.demo,true);assert.equal(row.amount,4000);assert.equal(row.reference,'R-001');assert.equal(row.recordedBy,'admin');assert.equal(booking.status,'approved');
 assert.equal((await listPracticeReceipts(storage,booking)).length,1);
 assert.equal((await listPracticeReceipts(storage,{...booking,id:'other'})).length,0);
});
test('amount parser preserves centavos and rejects malformed/nonpositive values',()=>{
 assert.equal(practiceAmount('1500.50'),150050);assert.equal(practiceAmount(' 0.01 '),1);
 for(const value of ['0','-1','1.001','NaN','1e3','1,500',''])assert.throws(()=>practiceAmount(value));
});
test('client actions, closed bookings, overpayment and invalid references cannot record receipts',async()=>{
 const {storage}=fixture();
 await assert.rejects(recordPracticeReceipt(storage,booking,{id:'client',role:'client'},payment,async()=>0));
 for(const status of ['pending','cancelled','rejected','no_show'])await assert.rejects(recordPracticeReceipt(storage,{...booking,status},admin,payment,async()=>0));
 await assert.rejects(recordPracticeReceipt(storage,booking,admin,{...payment,amount:10001},async()=>0));
 await assert.rejects(recordPracticeReceipt(storage,booking,admin,{...payment,reference:'bad\nreference'},async()=>0));
 assert.deepEqual(await listPracticeReceipts(storage,booking),[]);
});
test('same confirmation is idempotent and cannot be reused with a different amount',async()=>{
 const {storage}=fixture();const first=await recordPracticeReceipt(storage,booking,admin,payment,async()=>0);
 const second=await recordPracticeReceipt(storage,booking,admin,payment,async()=>0);assert.deepEqual(first,second);
 await assert.rejects(recordPracticeReceipt(storage,booking,admin,{...payment,amount:5000},async()=>0));
 assert.equal((await listPracticeReceipts(storage,booking)).length,1);
});
test('simultaneous partial confirmations cannot exceed the remaining balance',async()=>{
 const {storage}=fixture();const results=await Promise.allSettled([
  recordPracticeReceipt(storage,booking,admin,{...payment,id:'DEMO-IP-a',amount:6000},async()=>0),
  recordPracticeReceipt(storage,booking,admin,{...payment,id:'DEMO-IP-b',amount:6000},async()=>0),
 ]);
 assert.equal(results.filter(row=>row.status==='fulfilled').length,1);assert.equal((await listPracticeReceipts(storage,booking))[0].amount,6000);
});
test('online mock and in-person receipts cannot collect the same base twice; finalized late charges remain recordable',async()=>{
 const {storage}=fixture();const online=createDemoPaymentService(storage);
 await online.simulate(booking,'gcash','success');
 const paid=async()=>{const row=await online.load(booking);return row?.outcome==='success'?row.amount:0;};
 await assert.rejects(recordPracticeReceipt(storage,booking,admin,payment,paid));
 await recordPracticeReceipt(storage,{...booking,status:'completed',final_total_centavos:12000},admin,{...payment,amount:2000},paid);
 const other=fixture();await recordPracticeReceipt(other.storage,booking,admin,payment,async()=>0);
 await assert.rejects(createDemoPaymentService(other.storage).simulate(booking,'maya','success'),/in-person payment/);
});
