# Linux troubleshooting: library lending service

This exercise diagnoses a library lending HTTP service that cannot bind its
port. The service supports book availability and holds; the simulated
successful response includes both. Overdue reminder delivery is outside this
port-binding exercise.

## Assumptions

- The service listens on TCP port `3000`, and only one instance should own it.
- The service is managed by systemd or a container runtime; use the manager
  that actually owns the process.
- The test log is `/tmp/library-service.log`. A deployed service may instead
  log to journald or a protected application log directory.

The checks were run inside a disposable Alpine Linux container using Docker
Desktop because this machine has no usable WSL user distribution. They did not
inspect or stop host processes.

## Five Linux commands used

These are the five diagnostic commands run inside the container:

```sh
ps -ef
df -h /
netstat -lntp
stat -c '%A %a %U:%G %n' /tmp/library-service.log
tail -n 10 /tmp/library-service.log
```

`ps` identifies the process, `df` rules out a full filesystem, `netstat`
shows listening TCP sockets and their owning processes, `stat` checks log
ownership and mode, and `tail` shows recent startup messages. On systems with
iproute2, `ss -ltnp` is the modern alternative to `netstat -lntp`.

## Port-conflict diagnosis and recovery

The simulated lending service was already listening on `3000`. Starting a
second listener returned `EADDRINUSE` and exit code `1`. The port listing
identified the owner (PID `1` in the test container), and the process and log
checks confirmed it was the duplicate service, rather than a disk or
permissions problem.

Do not kill a PID based only on the port number. Confirm its command and
owner, then stop or replace it through its actual manager. For example, on a
systemd host, inspect with `ps -p "$PID" -o pid,user,args` (after setting
`PID` to the confirmed process ID) and restart the confirmed stale unit with
`sudo systemctl restart library-lending.service`.
For a containerized service, stop/recreate the specific duplicate container.
Then verify that only the intended process listens on `3000`, inspect its
startup log, and request its health or availability endpoint. The test
container was replaced with the intended service; it returned HTTP 200 with
`availability` and `holds` fields on the same port.

## Failure case

If a stale or duplicate service still owns port `3000`, the new lending
service cannot bind and reports `EADDRINUSE`. Restarting repeatedly without
identifying the socket owner will not free the port. If no process owns the
port, check the service's configured address/port and its permissions to
access the log; do not assume every startup error is a port conflict.

## Verification

The commands, observed port-conflict error, and successful HTTP check are
recorded in [`evidence/verification.txt`](evidence/verification.txt).
