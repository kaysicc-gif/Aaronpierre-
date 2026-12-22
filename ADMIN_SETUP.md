# Administrator setup

The first administrator is no longer claimable by an arbitrary signed-in visitor.
Before first setup, configure `ADMIN_BOOTSTRAP_SECRET` as a server-only environment
variable on the hosting platform. Generate a random secret with at least 24
characters; do not put it in the browser bundle, source code, or repository.

1. Sign in with the account that should own the administrator desk.
2. Open `/admin` and enter the server setup key plus a separate passphrase of at
   least 12 characters.
3. The setup key is one-time: after the first owner is created, it cannot create
   another owner. Remove or rotate the environment variable after setup.
4. Future access requires the same signed-in account and the administrator
   passphrase. The step-up session expires after two hours.

If the database already contains an administrator, do not attempt bootstrap.
Use the existing administrator account or an authorized database-level recovery
procedure. Never share the setup key or passphrase with members.
