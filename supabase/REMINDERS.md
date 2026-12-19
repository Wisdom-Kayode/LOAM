# Post reminders

The browser stores schedules in the account workspace. New schedules carry two absolute instants calculated in the scheduling device’s local zone. A missing time means 09:00. A day means the preceding calendar day. Existing date-only records use the subscribing device’s zone. Legacy standalone reminders still have a single due alert.

## Activation

1. Confirm the project URL in the cron migration and the HTTPS contact in post-reminders/index.ts. Apply both reminder migrations in order. The second migration creates the random scheduler credential in Supabase Vault.
2. Deploy post-reminders with the supplied config. The handler verifies either a user JWT or a private scheduler header. Run a pg_net POST to the function with ?probe=1 and the same Vault header as the cron job. This initializes the VAPID pair in Vault and checks payload generation without notifying a device.
3. Set VITE_WEB_PUSH_PUBLIC_KEY in Vercel production to the publicKey field only from the loam_vapid_pair Vault entry. Never copy the private key or scheduler credential into a client environment.
4. Build and deploy the PWA over HTTPS. Close older LOAM windows and reopen to pick up the new worker. On iOS 16.4 or later, open the Home Screen installation. Sign in, tap the bell and enable notifications on each device. A scheduled post also offers this setup. Titles can be visible on the lock screen.
5. With an isolated account, schedule one post for three minutes from now and another for tomorrow at that same local time. Wait for sync and close the app. Confirm both alerts and tap to open Calendar. Repeat after rescheduling, posting and deleting. Check cron.job_run_details and function response status if a delivery fails. Do not log device keys or endpoints.

The queue checks every minute and sends only when jobs are due. It leases up to 40 jobs per invocation, retries failed requests up to five times within 30 minutes, and removes expired subscriptions on HTTP 404 or 410. Accepted by push service does not prove the device displayed it. A lost acknowledgement can cause a retry. A stable notification tag limits duplicate displays. An offline scheduling change only reaches the queue after sync.

To pause dispatch without removing user data, disable the loam-post-reminders cron job. Keep the VAPID key pair stable across releases.

## Isolated tests

Run npm install --prefix output/reminder-tools --ignore-scripts @electric-sql/pglite@0.3.16 web-push@3.6.7, then run node tests/reminder-queue.mjs and node tests/reminder-delivery.mjs with Node 24. The queue test uses an in-memory Postgres instance. The delivery test uses Web Push request generation and simulated HTTP, notification and window APIs. Neither test sends messages to real phones.
