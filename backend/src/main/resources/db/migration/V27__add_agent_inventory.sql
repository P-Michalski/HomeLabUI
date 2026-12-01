-- What a host with an agent is made of (hardware, disks, network cards, packages), and which of its packages have
-- known vulnerabilities according to OSV.dev.
ALTER TABLE agents
    ADD COLUMN inventory          JSONB,
    ADD COLUMN inventory_at       TIMESTAMP WITH TIME ZONE,
    ADD COLUMN vulnerabilities    JSONB,
    ADD COLUMN vulnerabilities_at TIMESTAMP WITH TIME ZONE;
