# Field Service Dispatch

A dispatch dashboard built with React, TypeScript, ASP.NET Core, EF Core, and PostgreSQL. Dispatchers can create service jobs, book technicians, and track when work starts and finishes.

PostgreSQL enforces the overlap rule. If two jobs compete for the same technician and time slot, one request succeeds and the other receives `409 Conflict`. Different technicians can work during the same time slot.

## Demo

https://github.com/user-attachments/assets/3ff0b684-8279-46ef-9349-cbb7ae69039d

See how the app blocks a double booking, lets the dispatcher assign another technician, and records when work starts and finishes.

## Run locally

You’ll need the .NET 10 SDK, Docker, and Node.js. The repository pins the Node version in `.nvmrc`. Run the commands below from the repository root.

### 1. Start PostgreSQL

Choose a local database password and keep it for future runs. The prompt hides what you type.

```bash
read -rsp 'Dispatch database password: ' POSTGRES_PASSWORD
printf '\n'
export POSTGRES_PASSWORD

sudo --preserve-env=POSTGRES_PASSWORD docker run -d \
  --name field-service-dispatch-db \
  -e POSTGRES_DB=field_service_dispatch \
  -e POSTGRES_USER=dispatch_app \
  -e POSTGRES_PASSWORD \
  -p 127.0.0.1:5435:5432 \
  -v field-service-dispatch-data:/var/lib/postgresql/data \
  postgres:17
```

On subsequent runs, start the existing container with `sudo docker start field-service-dispatch-db` and enter the password you originally chose using the same hidden prompt.

### 2. Apply migrations and start the API

In the same terminal, run:

```bash
dispatch_connection_password=${POSTGRES_PASSWORD//\"/\"\"}
export ConnectionStrings__DispatchDb="Host=127.0.0.1;Port=5435;Database=field_service_dispatch;Username=dispatch_app;Password=\"$dispatch_connection_password\""
unset POSTGRES_PASSWORD dispatch_connection_password

dotnet tool restore &&
dotnet ef database update --project backend &&
dotnet run --project backend --no-launch-profile -- --urls http://127.0.0.1:5055
```

Keep this terminal open. The migrations create the schema and add two sample jobs and two technicians.

### 3. Start the frontend

In a second terminal, from the repository root:

```bash
source "${NVM_DIR:-$HOME/.nvm}/nvm.sh"
nvm install
nvm use --delete-prefix
cd frontend
npm ci
npm run dev
```

Open [the dispatch dashboard](http://127.0.0.1:5174/).

## Try the double-booking demo

1. Choose two unscheduled jobs. Book the first with **Avery Brooks** for an unused one-hour slot. Enter the times in UTC.
2. Try booking the second job with **Avery Brooks** for the same slot. The dashboard shows a conflict.
3. Change the technician to **Morgan Lee** and submit again. The booking succeeds.
4. Click **Start job**, then **Complete job**. The dashboard shows the actual start and finish times alongside the original booking.

## Continuous integration

GitHub Actions builds the .NET API, applies EF Core migrations to a fresh PostgreSQL 17 database, and runs the API smoke test. The test covers sequential and parallel booking conflicts, job status transitions, and timestamp persistence. A separate job lints and builds the React frontend.
