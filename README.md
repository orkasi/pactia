# Pactia

Usage rights and renewals for UGC creators. Keep each brand deal's terms in one place,
get them signed, see if the brand still shows the video, and send a renewal link
before the licence ends.

Live at https://pactia.jelibonsoft.com, self-hosted on my own server with Dokploy.

Next.js 16, TypeScript, SQLite and Stripe in test mode.

    npm install
    npm run dev
    npm run smoke

More end-to-end checks: test:payments, test:login, test:webhooks.
Run locally without Stripe keys or mail settings, it uses a test checkout and prints emails to the terminal. The live site sends real emails.
