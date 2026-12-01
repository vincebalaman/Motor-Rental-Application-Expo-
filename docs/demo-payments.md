# Educational online payment mockup

The app defaults to demo payment mode. No PayMongo account/API key, new SQL payment
migration or Edge Function deployment is required for this mockup. Existing shared
login and booking approval still use Supabase as before.

## Demonstration flow

1. Register/login as a client and request a future ride.
2. Approve that booking from an admin account.
3. As the client, open My Bookings → Booking details → Payment.
4. Tap **Pay online**, select GCash, Maya or Debit/credit card, then tap the amount
   button to simulate success. **Cancel checkout** records cancellation; expand
   **Presentation controls** to simulate a declined payment. No real phone
   number/card/PIN/OTP is collected. A brief no-real-money note remains visible.
5. Success displays a clearly labeled demo receipt, the simulated base amount and
   simulated balance. Failure/cancellation allow retry and do not cancel the booking.
6. Use **Reset practice checkout** to demonstrate the flow again.

Results are stored locally with AsyncStorage, scoped to the booking and client.
They remain after app reload on that device. Another phone does not receive the
mock receipt. An admin viewing the same booking on the same device can see the
saved educational result under booking reference & records. Demo actions never
modify booking status, real cash receipts, payment RPCs or the `payments` table.
No fake result is trusted as a real settlement. Booking approval and pickup-time
eligibility still apply, and real charges remain unchanged.

## Modes

Optional environment selection (restart Metro after changes):

```text
EXPO_PUBLIC_PAYMENT_MODE=demo
```

An unset mode also selects demo. To return to the separately implemented provider
integration, set `EXPO_PUBLIC_PAYMENT_MODE=provider` and follow `payments-setup.md`.
The provider's online button additionally requires
`EXPO_PUBLIC_ONLINE_PAYMENTS_ENABLED=true`. Neither flag authorizes a real payment;
server-side verification and credentials remain mandatory in provider mode.

An APK must be rebuilt to include this new code. Demo is the default for the next
build even when no payment-mode variable is supplied; the previously downloaded
APK will not acquire this mockup merely by restarting it. Before using the app for
real transactions, explicitly configure provider mode and complete its deployment,
merchant setup, refund policy and end-to-end acceptance tests.

## Admin in-person payments

Eligible admin booking cards (Approved, In use, Completed) now expose **Confirm
in-person payment** directly, independently of pickup/return. Choose Cash, GCash
paid directly or Maya paid directly; enter the received amount and an optional
reference; review and confirm. The modal shows the remaining balance and receipts.
Partial entries are allowed up to the balance. Finalized late charges are included
for completed rentals. The admin ID and device timestamp are retained on each
entry. Confirmation retries reuse the same request ID, and local writes serialize
per booking so simultaneous entries cannot exceed its balance.

These are **practice** entries in the current educational mode, stored locally
under the booking/client identity. They do not call PayMongo, write real cash
receipts to Supabase, or change a booking status. They are visible to a client/admin
viewing that booking on the same device, including after reload, but do not sync to
another phone. The payment view updates after a local receipt is saved. No new SQL
migration or dependency is needed. Existing online mock success counts toward the
practice balance; after a partial in-person entry, the remainder is settled at the
shop rather than opening another full-base mock checkout. Resetting the online
mock does not erase admin in-person receipts. For real cross-device receipt tracking,
implement a separately protected shared ledger; the provider-mode base-cash RPC
remains a distinct workflow.
