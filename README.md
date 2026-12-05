# Zapier Reference

A local-only workflow automation demo inspired by Zapier. Workflows, connector
definitions, and run records are stored in MongoDB; all connector behavior is
deterministic fixture simulation.

## Local setup

1. Copy `.env.example` to `.env.local`.
2. Install dependencies with `npm install`.
3. Load fixture data with `npm run seed`.
4. Start the app with `npm run dev` and open <http://127.0.0.1:4031>.

The app never calls third-party services and accepts no credentials, webhooks,
or arbitrary outbound URLs.
