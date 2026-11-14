package com.example.backend.application.service.map;

import lombok.Builder;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * What one integration knows about the shape of the homelab: the machines it sees, what runs on them, and the
 * addresses they are reached at. The homelab map joins the topologies of all integrations into one graph, so the
 * keys here only have to be unique within one integration.
 */
public record Topology(List<Item> items) {
    public Topology {
        items = List.copyOf(items);
    }

    /** What kind of thing an item is. Clients only help to connect other items and never show on the map themselves. */
    public enum Kind {
        CLUSTER, SERVER, VM, LXC, DOCKER_HOST, CONTAINER, NETWORK_DEVICE, DEVICE, HOST, SERVICE, CLIENT
    }

    /** From best to worst, so the worse of two states is the larger one. OFF means stopped on purpose. */
    public enum Status {
        OFF, OK, UNKNOWN, WARNING, ERROR;

        public Status worse(Status other) {
            return other != null && other.ordinal() > ordinal() ? other : this;
        }
    }

    /**
     * One machine, container or device.
     *
     * @param parent the key of the item it runs on, or for clients and network devices the device it is connected to
     * @param ips    IPv4 addresses (or host names) it is reached at; used to recognise the same machine in other integrations
     * @param macs   MAC addresses, lower case
     * @param ports  ports published on the host, for containers; used to find which container a service runs in
     * @param hint   text that may name the software inside (a container's image), for services with no matching port
     * @param facts  details shown on the map, with keys the frontend knows how to show
     */
    @Builder
    public record Item(String key, Kind kind, String label, Status status, String parent, List<String> ips, List<String> macs,
                       List<Integer> ports, String hint, Map<String, Object> facts) {
        public Item {
            Objects.requireNonNull(key);
            Objects.requireNonNull(kind);
            label = label == null || label.isBlank() ? key : label;
            status = status == null ? Status.UNKNOWN : status;
            ips = ips == null ? List.of() : ips.stream().filter(Objects::nonNull).map(String::toLowerCase).distinct().toList();
            macs = macs == null ? List.of() : macs.stream().filter(Objects::nonNull).map(String::toLowerCase).distinct().toList();
            ports = ports == null ? List.of() : ports.stream().filter(Objects::nonNull).distinct().toList();
            // Missing values are left out rather than sent as null.
            Map<String, Object> present = new LinkedHashMap<>();
            if (facts != null) facts.forEach((name, value) -> {
                if (value != null && !(value instanceof String text && text.isBlank())) present.put(name, value);
            });
            facts = present;
        }
    }

    /** Facts from pairs of name and value; null values are dropped. */
    public static Map<String, Object> facts(Object... pairs) {
        Map<String, Object> facts = new LinkedHashMap<>();
        for (int i = 0; i + 1 < pairs.length; i += 2) {
            if (pairs[i + 1] != null) facts.put(String.valueOf(pairs[i]), pairs[i + 1]);
        }
        return facts;
    }
}
