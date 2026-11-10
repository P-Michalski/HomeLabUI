package com.example.backend.application.service.integrations.portainer;

import com.example.backend.application.dto.integrations.portainer.PortainerDtos.Container;
import com.example.backend.application.dto.integrations.portainer.PortainerDtos.Environment;
import com.example.backend.application.dto.integrations.portainer.PortainerDtos.Overview;
import com.example.backend.application.dto.integrations.portainer.PortainerDtos.Stack;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;

class PortainerServiceTest {

    @Test
    void overviewAddsUpEnvironments() {
        Overview overview = PortainerService.toOverview(Map.of("ServerVersion", "2.45"), PortainerService.toEnvironments(List.of(
                Map.of("Name", "a", "Status", 1, "Snapshots", List.of(Map.of("RunningContainerCount", 3, "StoppedContainerCount", 1))),
                Map.of("Name", "b", "Status", 2, "Snapshots", List.of(Map.of("RunningContainerCount", 2))))), 4);

        assertEquals(2, overview.environments());
        assertEquals(1, overview.environmentsDown());
        assertEquals(5, overview.running());
        assertEquals(4, overview.stacks());
    }

    @Test
    void environmentWithoutSnapshotStaysEmpty() {
        Environment environment = PortainerService.toEnvironments(List.of(Map.of("Name", "new", "Status", 1))).get(0);

        assertEquals(0, environment.running());
        assertNull(environment.snapshotTime());
    }

    @Test
    void stacksNameTheirEnvironment() {
        Stack stack = PortainerService.toStacks(List.of(Map.of("Name", "web", "Status", 2, "EndpointId", 7)), List.of(Map.of("Id", 7, "Name", "nas"))).get(0);

        assertEquals("nas", stack.environment());
        assertFalse(stack.active());
    }

    @Test
    void containerNamesLoseTheirSlashAndNoHealthCheckStaysEmpty() {
        Container container = PortainerService.toContainers("local", 1, List.of(Map.of("Names", List.of("/web"), "State", "running", "Health", Map.of("Status", "none")))).get(0);

        assertEquals("web", container.name());
        assertNull(container.health());
    }
}
