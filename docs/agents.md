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

**Updating.** The HomeLabUI image is built with the agent of the same commit (`AGENT_VERSION`, set by `deploy/install.sh` and the image workflow). When an agent reports another version, the Agents page shows **Update available** with a command. It runs the same install script with `--update`, which checks and replaces the program and keeps the token and the allowed actions.

A host can also let HomeLabUI update its agent (`agentUpdate`). The dialog for adding an agent asks for it. Then the Agents page has an **Update now** button, and **Update all** when several agents are outdated. For an agent installed without it, the update dialog adds `--allow agent-update` to the command, so that command is the last one to run by hand. An agent older than this feature needs that one command too.

The agent downloads the program over HTTPS and compares it with the checksum sent along. It then starts the new program twice: to see that it is the promised version, and to see that it can report to HomeLabUI with this host's settings (`homelabui-agent check`). Only then does it replace the old one and start again. If anything fails, the old agent keeps running and the reason is shown.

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

## Inventory and vulnerabilities

Besides the reports, each agent sends an **inventory**. It reads it every hour and sends it when it changed, and at least once a day:

- hardware (`/sys/class/dmi/id`, or the board model on a Raspberry Pi), processor, memory and BIOS;
- the system and kernel;
- physical disks (`lsblk`) and network cards;
- every installed package with its source package (`dpkg-query`).

`homelabui-agent inventory` prints it without sending it.

The server checks the packages against **OSV.dev**, the open vulnerability database fed by the Debian and Ubuntu security trackers. Only package names and versions are sent. One batch query finds the packages with any record, and only those are read in full. What OSV says about a package version is kept for 12 hours and shared by all hosts, so hosts on the same release cost one lookup. A host is checked when its inventory changed and every 12 hours.

For each vulnerability that concerns the host's release:

- **Fix.** The fixed version for exactly that release is read (`Debian:13`, `Ubuntu:24.04:LTS`).
- **Severity.** The CVSS 3 base score is computed from the vector OSV gives (`Cvss`, by the CVSS 3.1 specification).
- **Unimportant.** Vulnerabilities that the distribution marked *unimportant* are left out.

Debian versions are compared like dpkg does (`DebianVersion`), to pick the newest fix.

The **Vulnerabilities** widget lists packages with fixes, worst first, with the CVE, score and fixed version. Vulnerabilities without a fix yet are only counted. The problem log gets one problem per host: an error when any fixable vulnerability is critical (CVSS 9.0 or more), otherwise a warning. Installing the updates removes it on the next scan. The **Inventory** widget shows the rest.

Limits:

- Only Debian and Ubuntu (and Proxmox VE, which is Debian) are checked.
- Proxmox replaces some Debian packages with its own builds (versions with `pmx` or `pve`), which Debian's advisories may not describe exactly.
- To turn the check off, set `AGENT_VULNERABILITY_CHECK=false`.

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
    "refreshUpdates": true,
    "agentUpdate": true
  }
}
```

- `services`: systemd units that may be started, stopped and restarted. `"*"` allows every unit.
- `containers`: Docker containers by name. `"*"` allows every container.
- `reboot`: whether the host may be rebooted.
- `refreshUpdates`: whether the package lists may be refreshed (`apt-get update`), so the update count is current.
- `agentUpdate`: whether HomeLabUI may replace the agent with the version it hands out.

After a change, run `systemctl restart homelabui-agent`. The agent reports the list with every report. HomeLabUI shows buttons only for what is allowed, and the agent checks the list again before it runs anything. A command HomeLabUI should not have sent is refused on the host. Taking over HomeLabUI therefore does not give root on every host with an agent.

`agentUpdate` is the exception: the new program comes from HomeLabUI and runs as root, so whoever controls HomeLabUI could run anything on a host that allows it. Turn it off (`false`) on hosts where that matters more than convenient updates.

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

The HomeLabUI Docker image builds the agent (the `Dockerfile` in the repository root), and HomeLabUI serves it to hosts from `/app/agent`. To build it by hand:

```bash
cd agent
go test ./...
CGO_ENABLED=0 GOARCH=amd64 go build -ldflags "-s -w -X main.version=1.0.0" -o homelabui-agent-linux-amd64 .
```

Outside Docker, set `AGENT_BINARIES_DIR` to the folder with the programs. When HomeLabUI uses a certificate that is not publicly trusted, set `AGENT_CA` to its authority, as a file or an `http://` address. The Docker setup does both itself.

`homelabui-agent report` prints one report without sending it, to see what the agent reads on a host.
