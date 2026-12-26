# PostgreSQL initialization

Use Docker Compose from the repository root. The official PostgreSQL image runs `db/init/*.sql` only when a fresh named volume is initialized.

```sh
docker compose up -d postgres
```

Do not delete the named volume to apply ordinary SQL changes. Apply changed SQL explicitly when the database already exists. Database reset is destructive and is not a normal restart operation.
