# Daily Water

The app stores one water total per local calendar date in PostgreSQL.

## Setup

1. Start PostgreSQL and create a local `.env` file using `.env.example` as a template. Set `PGUSER` and `PGPASSWORD` to a PostgreSQL account that can create databases. Do not share or commit `.env`.
2. Run `npm install`.
3. Run `npm run db:setup` to create the `water_tracker` database and its table. If the database already exists, setup leaves its data in place.
4. Run `npm start` and open http://127.0.0.1:4173.

The server binds to localhost and is intended for a single user on a trusted computer. All browsers using the same database share its totals. Today's previously saved browser total is imported only if PostgreSQL has no entry for today; existing database totals are never overwritten by the import.

If PostgreSQL is unavailable, the app displays an error and lets you retry. Set `PORT` to use a different local server port.

The appearance follows your device's light or dark preference until you use the Dark mode button. Your choice is saved in this browser.
