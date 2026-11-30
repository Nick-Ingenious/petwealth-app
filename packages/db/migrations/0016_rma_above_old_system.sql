-- RMA numbers are "PWR" + the shipment number, and FedEx Returns holds every
-- RMA on the account, including the old system's. The old system is still
-- live and numbers its RMAs the same way from its own counter (around 109,400
-- in Nov 2026), so ours started colliding. Jump well clear of it: new
-- mailers get PWR1000000 and up. Never moves the counter backwards.
SELECT setval(
  pg_get_serial_sequence('shipments', 'number'),
  GREATEST(1000000, (SELECT COALESCE(MAX("number"), 0) + 1 FROM "shipments")),
  false
);
