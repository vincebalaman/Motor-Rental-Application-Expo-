export type PracticeMethod = 'cash' | 'gcash' | 'maya';
export type PracticeBooking = { id: string; client_id: string; status: string; total_centavos: number; final_total_centavos?: number };
export type PracticeReceipt = { demo: true; id: string; bookingId: string; clientId: string; method: PracticeMethod; amount: number; reference: string; recordedBy: string; recordedAt: string };
export type PracticeStorage = { getItem(key: string): Promise<string | null>; setItem(key: string, value: string): Promise<unknown> };
const queues = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
export function subscribePracticePayments(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function practicePaymentChanged() { listeners.forEach(listener => listener()); }
export function practiceKey(booking: PracticeBooking) { return `motorrent:demo-payment:v1:${booking.client_id}:${booking.id}`; }
export async function withPracticeLock<T>(booking: PracticeBooking, work: () => Promise<T>): Promise<T> {
  const key = practiceKey(booking);
  const result = (queues.get(key) ?? Promise.resolve()).then(work);
  const tail = result.then(() => {}, () => {});
  queues.set(key, tail);
  try { return await result; } finally { if (queues.get(key) === tail) queues.delete(key); }
}
export function practiceAmount(value: string): number {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value.trim())) throw new Error('Enter a positive amount with up to two decimal places.');
  const amount = Math.round(Number(value.trim()) * 100);
  if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error('Enter an amount greater than zero.');
  return amount;
}
export function practiceTotal(booking: PracticeBooking) { return booking.status === 'completed' ? booking.final_total_centavos ?? booking.total_centavos : booking.total_centavos; }
export async function listPracticeReceipts(storage: PracticeStorage, booking: PracticeBooking): Promise<PracticeReceipt[]> {
  const value = await storage.getItem(`${practiceKey(booking)}:in-person`);
  if (!value) return [];
  let data: unknown;
  try { data = JSON.parse(value); } catch { throw new Error('The saved practice receipts could not be read. Do not record another payment until this is resolved.'); }
  if (!Array.isArray(data) || !data.every((r: PracticeReceipt) => r && r.demo === true && r.bookingId === booking.id && r.clientId === booking.client_id && typeof r.id === 'string' && r.id.startsWith('DEMO-IP-') && ['cash','gcash','maya'].includes(r.method) && Number.isSafeInteger(r.amount) && r.amount > 0 && typeof r.reference === 'string' && r.reference.length <= 120 && typeof r.recordedBy === 'string' && !!r.recordedBy && typeof r.recordedAt === 'string' && Number.isFinite(Date.parse(r.recordedAt)))) throw new Error('The saved practice receipts are invalid. Check them before recording another payment.');
  return data;
}
export async function recordPracticeReceipt(storage: PracticeStorage, booking: PracticeBooking, actor: { id: string; role: string }, input: { id: string; method: PracticeMethod; amount: number; reference: string }, onlinePaid: () => Promise<number>): Promise<PracticeReceipt> {
  if (actor.role !== 'admin' || !actor.id) throw new Error('Only an administrator can record an in-person payment.');
  if (!['approved','in_use','completed'].includes(booking.status)) throw new Error('Only approved, in-use or completed bookings can receive a payment.');
  if (!input.id.startsWith('DEMO-IP-') || !['cash','gcash','maya'].includes(input.method) || !Number.isSafeInteger(input.amount) || input.amount <= 0 || input.reference.trim().length > 120 || /[\u0000-\u001f\u007f]/.test(input.reference)) throw new Error('Check the method, amount and reference before confirming.');
  return withPracticeLock(booking, async () => {
    const receipts = await listPracticeReceipts(storage, booking);
    const existing = receipts.find(row => row.id === input.id);
    if (existing) {
      if (existing.amount !== input.amount || existing.method !== input.method || existing.reference !== input.reference.trim() || existing.recordedBy !== actor.id) throw new Error('This confirmation was already used. Reopen the payment form.');
      return existing;
    }
    const total = practiceTotal(booking);
    const paid = receipts.reduce((sum,row) => sum + row.amount, 0) + await onlinePaid();
    if (!Number.isSafeInteger(total) || input.amount > total - paid) throw new Error('The amount exceeds the remaining balance. Refresh payment details and try again.');
    const receipt: PracticeReceipt = { demo: true, id: input.id, bookingId: booking.id, clientId: booking.client_id, method: input.method, amount: input.amount, reference: input.reference.trim(), recordedBy: actor.id, recordedAt: new Date().toISOString() };
    await storage.setItem(`${practiceKey(booking)}:in-person`, JSON.stringify([...receipts, receipt]));
    practicePaymentChanged();
    return receipt;
  });
}
