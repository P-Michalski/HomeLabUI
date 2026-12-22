package com.example.backend.api.controller;

import com.example.backend.application.service.agents.AgentCommands;
import com.example.backend.application.service.agents.AgentCommands.CommandDto;
import com.example.backend.application.service.agents.AgentInstaller;
import com.example.backend.application.service.agents.AgentService;
import com.example.backend.application.service.agents.AgentService.EnrollRequest;
import com.example.backend.domain.agents.Agent;
import com.example.backend.infrastructure.security.service.ClientInfoProvider;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.context.request.async.DeferredResult;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * What agents call. Not signed in as a user: installing uses a one-time code, everything after it the agent's own
 * token in the X-Agent-Token header. The install files are public, as they hold nothing secret.
 */
@RestController
@RequestMapping("/api/agent")
@RequiredArgsConstructor
public class AgentController {
    /** Reports are a few kilobytes; anything far bigger is refused rather than stored. */
    private static final long MAX_REPORT_BYTES = 1024 * 1024;
    private static final long MAX_INVENTORY_BYTES = 8 * 1024 * 1024;
    private static final MediaType SHELL = MediaType.parseMediaType("text/x-shellscript;charset=UTF-8");

    private final AgentService agents;
    private final AgentCommands commands;
    private final AgentInstaller installer;
    private final ClientInfoProvider clientInfo;

    public record Answer(boolean ok, String output) {
    }

    @GetMapping("/install.sh")
    public ResponseEntity<String> installScript() {
        return ResponseEntity.ok().contentType(SHELL).header(HttpHeaders.CACHE_CONTROL, "no-store").body(installer.script());
    }

    @GetMapping("/download/{arch}")
    public ResponseEntity<Resource> download(@PathVariable String arch) {
        return installer.binary(arch)
                .<ResponseEntity<Resource>>map(file -> ResponseEntity.ok()
                        .contentType(MediaType.APPLICATION_OCTET_STREAM)
                        .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=homelabui-agent")
                        // For agents that update themselves; the install script carries the sums itself.
                        .header("X-Agent-Sha256", installer.binarySha256(arch))
                        .body(new FileSystemResource(file)))
                .orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/ca.crt")
    public ResponseEntity<byte[]> certificateAuthority() {
        return installer.certificateAuthority()
                .map(pem -> ResponseEntity.ok().contentType(MediaType.parseMediaType("application/x-pem-file")).body(pem))
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping("/enroll")
    public ResponseEntity<?> enroll(@RequestBody EnrollRequest request) {
        return agents.enroll(request)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElse(ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "The code is unknown, used or expired. Get a new one on the Agents page.")));
    }

    @PostMapping("/report")
    public ResponseEntity<?> report(@RequestHeader(value = "X-Agent-Token", required = false) String token,
                                    @RequestBody Map<String, Object> report, HttpServletRequest request) {
        if (request.getContentLengthLong() > MAX_REPORT_BYTES) {
            return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE).build();
        }
        Agent agent = agents.authenticate(token).orElse(null);
        if (agent == null) return unauthorized();
        agents.report(agent, report, clientInfo.of(request).ipAddress());
        return ResponseEntity.ok(Map.of("interval", AgentService.REPORT_INTERVAL_SECONDS));
    }

    /** The host's inventory, sent when it changed and once a day; a few hundred kilobytes with the package list. */
    @PostMapping("/inventory")
    public ResponseEntity<?> inventory(@RequestHeader(value = "X-Agent-Token", required = false) String token,
                                       @RequestBody Map<String, Object> inventory, HttpServletRequest request) {
        if (request.getContentLengthLong() > MAX_INVENTORY_BYTES) {
            return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE).build();
        }
        Agent agent = agents.authenticate(token).orElse(null);
        if (agent == null) return unauthorized();
        agents.inventory(agent, inventory);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/commands")
    public Object commands(@RequestHeader(value = "X-Agent-Token", required = false) String token) {
        Agent agent = agents.authenticate(token).orElse(null);
        if (agent == null) return unauthorized();
        DeferredResult<List<CommandDto>> result = commands.poll(agent);
        return result;
    }

    @PostMapping("/commands/{id}")
    public ResponseEntity<?> answer(@RequestHeader(value = "X-Agent-Token", required = false) String token,
                                    @PathVariable UUID id, @RequestBody Answer answer) {
        Agent agent = agents.authenticate(token).orElse(null);
        if (agent == null) return unauthorized();
        commands.answer(agent, id, answer.ok(), answer.output());
        return ResponseEntity.noContent().build();
    }

    private static ResponseEntity<Map<String, String>> unauthorized() {
        return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("error", "Unknown agent token."));
    }
}
