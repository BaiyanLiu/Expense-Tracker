# Running Expense Tracker in Docker

The app runs as a single container. Your data is kept in the `expenses` volume, so it survives restarts, rebuilds and `docker compose down`.

## One-time setup

1. Install Docker Desktop for Windows and start it.
2. Stop the app if it's running from IntelliJ (both use port 8080).

## Start it

From the project folder (IntelliJ's Terminal tab works):

```
docker compose up -d --build
```

The app is at http://localhost:8080. The first build takes a few minutes; later builds are faster.

In IntelliJ you can also open `docker-compose.yml` and click the green run arrow next to `services:`; the container then shows up in the Services tool window, with logs.

Without Compose, the same thing is:

```
docker build -t expensetracker .
docker run -d --name expensetracker -p 8080:8080 -v expenses:/data --restart unless-stopped expensetracker
```

## Everyday commands

| What | Command |
| --- | --- |
| Rebuild after code changes | `docker compose up -d --build` |
| See app logs | `docker compose logs -f app` |
| Stop (data kept) | `docker compose down` |
| Back up your data | `docker compose stop` then `docker compose cp app:/data/expensetracker.mv.db backup.mv.db` then `docker compose start` |

**Don't** run `docker compose down -v`: `-v` deletes the `expenses` volume, which is your data.

## Export the image

To move the app to another machine without building it there, save the image to a single file:

```
docker build -t expensetracker .
docker image save expensetracker -o expensetracker.tar
```

The `docker build` step matters: Compose names its image `expense-tracker-app`, so `expensetracker` only exists after a plain `docker build -t expensetracker .`.

Copy `expensetracker.tar` to the other machine, then load and start it there:

```
docker image load -i expensetracker.tar
docker run -d --name expensetracker -p 8080:8080 -v expenses:/data --restart unless-stopped expensetracker
```

The `.tar` holds only the app, not your data. To bring your expenses along, copy a backup (see the table above) into the new `expenses` volume.

## Before exposing it beyond your PC

The app has no login. That's fine on localhost, but put it behind authentication before opening port 8080 to a network.
