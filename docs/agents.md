# Host agents

The HomeLabUI agent is a small program on a host (a Proxmox node, a VM, an LXC container, a Raspberry Pi) that reports the host's state to HomeLabUI and runs the few actions the host allows. Services that have an API are read through their integrations. The agent covers the host itself:

- CPU, memory, disks, network and temperatures;
- failed systemd services;
- Docker containers, also on hosts without Portainer;
- waiting package updates and whether a reboot is needed.

## Using it

1. On the **Agents** page (System menu, administrators only), choose **Add agent**, give it a name and choose what HomeLabUI may do on the host.
2. Run the command shown there as root on the host. It downloads the agent, checks it, connects it to HomeLabUI with a one-time code and starts it as the systemd service `homelabui-agent`.
3. The page shows when the agent has connected. Each agent is an integration, so these work as they do for any integration:
   - its widgets (overview, disks, network, containers, services, updates, history) and its ready-made board;
   - its problems in the problem log;
   - its uptime;
   - access rights;
   - automations: restart a service or container when a problem appears.

**Install command** on the Agents page gives a new one-time code. Use it to reinstall a host or to move the agent to another one. The new installation replaces the old one, whose token stops working.

**Updating.** The backend image is built with the agent of the same commit (`AGENT_VERSION`, set by `deploy/install.sh` and the image workflow). When an agent reports another version, the Agents page shows **Update available** with a command. It runs the same install script with `--update`, which checks and replaces the program and keeps the token and the allowed actions.

Removing an agent deletes its integration, widgets and history. To remove it from the host as well, run the command under **Removing the agent from the host**, or `bash install.sh --uninstall`.

Requirements:

- Linux on amd64 or arm64;
- systemd;
- `curl` and `sha256sum` (present on Debian, Ubuntu, Proxmox VE and Raspberry Pi OS);
- optional: Docker, for containers; apt, for update counts.

## Proxmox VE nodes and storage

On a Proxmox VE node, or any host with ZFS or physical disks, the agent also reports storage and the node itself:

- **ZFS pools** (`zpool list` and `zpool status`): size, fill level, fragmentation and health. Also the read, write and checksum errors of the devices, data errors, and the last scrub or resilver.
- **Disk health** (`smartctl --json`, from smartmontools): whether the disk passes its own check, temperature and power-on time. For ATA disks it also reads reallocated, pending and uncorrectable sectors and the error log. For NVMe disks it reads wear, spare blocks, media errors and the critical warning. SMART is read every 30 minutes, so disks that sleep are not woken with every report.
- **Proxmox VE**: the version and running kernel, and the state of `pve-cluster`, `pvedaemon`, `pveproxy`, `pvestatd`, `pvescheduler`, `pve-firewall` and, in a cluster, `corosync`. Also the cluster's quorum and which nodes are online (from `/etc/pve/.members`).

Containers skip SMART and the Proxmox part: they see the host's disks but cannot read them.

The widgets **ZFS Pools**, **Disk Health** and **Proxmox VE** show this. The problem log gets:

- a pool that is not ONLINE, device errors and data errors;
- a pool 80% (warning) or 90% (error) full;
- a scrub older than 35 days;
- a disk that fails its SMART check or reports a critical warning;
- reallocated, pending or uncorrectable sectors, and NVMe media errors;
- 90% of a disk's rated life used;
- a Proxmox service that is not active, a cluster without quorum and an offline node.

A node needs no allowed actions for any of this; a read-only agent is enough.

## What the host allows

The agent always only reads. Anything more is listed in `/etc/homelabui-agent/agent.json` on the host:

```json
{
  "server": "https://192.168.1.178",
  "token": "…",
  "caFile": "/etc/homelabui-agent/ca.crt",
  "interval": 30,
  "allow": {
    "services": ["nginx", "smartd"],
    "containers": ["*"],
    "reboot": false,
    "refreshUpdates": true
  }
}
```

- `services`: systemd units that may be started, stopped and restarted. `"*"` allows every unit.
- `containers`: Docker containers by name. `"*"` allows every container.
- `reboot`: whether the host may be rebooted.
- `refreshUpdates`: whether the package lists may be refreshed (`apt-get update`), so the update count is current.

After a change, run `systemctl restart homelabui-agent`. The agent reports the list with every report. HomeLabUI shows buttons only for what is allowed, and the agent checks the list again before it runs anything. A command HomeLabUI should not have sent is refused on the host. Taking over HomeLabUI therefore does not give root on every host with an agent.

## How it works

```
host                                     HomeLabUI
homelabui-agent ── POST /api/agent/report every 30 s ──▶ AgentController ─▶ agents.report (JSONB)
                ── GET  /api/agent/commands (held 25 s) ─▶ AgentCommands (long poll)
                ◀─ [{id, action, target}] ──────────────  widget button / automation
                ── POST /api/agent/commands/{id} ───────▶ answer, shown on the button
```

- **The agent connects out.** Nothing listens on the host, so it works behind NAT and firewalls. Commands arrive over a long poll: the request waits up to 25 seconds and is answered at once when a command comes. A button therefore gets its answer within a second or two. It waits at most 45 seconds.
- **The agent is written in Go** (`agent/`) with the standard library only. It builds to one static program of about 6 MB for amd64 and arm64. It reads `/proc`, `/sys`, `systemctl` and the Docker socket (`/var/run/docker.sock`) directly, without the `docker` command.
- **On the server, an agent is an integration of type `AGENT`.**
  - `AgentAdapter` reads widget data from the latest stored report instead of calling a service.
  - It reports problems through `IntegrationAdapter.problems()`:
    - a disk 90% or 95% full;
    - memory 95% used;
    - failed services;
    - unhealthy containers and containers that stopped with an exit code other than 0;
    - a needed reboot;
    - security updates;
    - temperatures of 85 °C or more.
  - An agent that has not reported for 100 seconds counts as unreachable.
  - Pure functions in `AgentReports` turn a report into widgets, problems and history metrics, so they are tested without a database.

## Security

- **Tokens.** The install code works once and only for an hour. The agent trades it for a token of its own: 32 random bytes. The server stores the SHA-256 hashes of codes and tokens, never the codes or tokens themselves. The agent sends its token in the `X-Agent-Token` header. Enrolment is limited to 5 attempts per minute per address, like sign-in.
- **The install chain is checked end to end, even before HomeLabUI's certificate is trusted.**
  1. The command on the Agents page contains the SHA-256 of the install script and runs the script only if it matches.
  2. The script contains the SHA-256 of each agent program and of the certificate authority, and refuses a download that differs.
  3. The agent then trusts exactly that authority for all its connections.
- **Commands.** A command runs only if both of these allow it:
  - the list the host reported, checked on the server;
  - the agent's own configuration, checked on the host.

  Names of units and containers are checked against a strict pattern, and commands run without a shell, so they cannot become options or paths. A command that the agent did not pick up within two minutes expires, so a host that comes back hours later does not run old commands. Every command is in the audit log and in the agent's command list.
- **The systemd service** runs with `NoNewPrivileges`, `PrivateTmp` and a read-only `/home`. It runs as root, because it reads systemd and Docker and runs the allowed actions.

## Building the agent

The backend's Docker image builds the agent (`backend/Dockerfile`), and HomeLabUI serves it to hosts from `/app/agent`. To build it by hand:

```bash
cd agent
go test ./...
CGO_ENABLED=0 GOARCH=amd64 go build -ldflags "-s -w -X main.version=1.0.0" -o homelabui-agent-linux-amd64 .
```

Outside Docker, set `AGENT_BINARIES_DIR` to the folder with the programs. When HomeLabUI uses a certificate that is not publicly trusted, set `AGENT_CA` to its authority, as a file or an `http://` address. The Docker setup does both itself.

`homelabui-agent report` prints one report without sending it, to see what the agent reads on a host.
