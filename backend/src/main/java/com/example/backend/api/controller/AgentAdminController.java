package com.example.backend.api.controller;

import com.example.backend.application.service.agents.AgentCommands;
import com.example.backend.application.service.agents.AgentInstaller;
import com.example.backend.application.service.agents.AgentService;
import com.example.backend.application.service.agents.AgentService.AgentView;
import com.example.backend.domain.agents.Agent;
import com.example.backend.domain.agents.AgentCommand;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** The Agents page: adding agents, their install commands, removing them and what they were asked to do. */
@RestController
@RequestMapping("/api/agents")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AgentAdminController {
    private final AgentService agents;
    private final AgentCommands commands;
    private final AgentInstaller installer;

    /**
     * available: whether this installation has the agent program to hand out (the Docker image has it).
     * version: the agent version it hands out; agents reporting another one can be updated with updateCommand.
     */
    public record AgentList(boolean available, String version, String updateCommand, List<AgentView> agents) {
    }

    public record NewAgent(String name, String allow) {
    }

    public record CodeRequest(String allow) {
    }

    /** The one-time code and the command to run on the host; shown once. */
    public record InstallCommand(AgentView agent, String code, Instant expiresAt, String command, String uninstall) {
    }

    public record CommandInfo(UUID id, String action, String target, String status, String output, String requestedBy,
                              Instant createdAt, Instant finishedAt) {
    }

    @GetMapping
    public AgentList list() {
        String version = installer.version();
        return new AgentList(installer.available(), version, installer.available() ? installer.updateCommand() : null, agents.list());
    }

    @PostMapping
    public InstallCommand create(@RequestBody NewAgent request) {
        installer.checkAllow(request.allow());
        return install(agents.create(request.name()), request.allow());
    }

    @PostMapping("/{id}/code")
    public InstallCommand renewCode(@PathVariable UUID id, @RequestBody(required = false) CodeRequest request) {
        String allow = request == null ? null : request.allow();
        installer.checkAllow(allow);
        return install(agents.renewCode(id), allow);
    }

    @DeleteMapping("/{id}")
    public void remove(@PathVariable UUID id) {
        agents.remove(id);
    }

    /** Asks the agent to replace its program with the version this HomeLabUI hands out, when its host allows that. */
    @PostMapping("/{id}/update")
    public CommandInfo update(@PathVariable UUID id, Authentication user) {
        String version = installer.version();
        Agent agent = agents.forUpdate(id, version, arch -> installer.binary(arch).isPresent());
        return info(commands.run(agent, "agent.update", version, user.getName()));
    }

    @GetMapping("/{id}/commands")
    public List<CommandInfo> history(@PathVariable UUID id) {
        return commands.history(id).stream().map(AgentAdminController::info).toList();
    }

    private InstallCommand install(AgentService.Code code, String allow) {
        return new InstallCommand(code.agent(), code.code(), code.expiresAt(), installer.command(code.code(), allow), installer.uninstallCommand());
    }

    private static CommandInfo info(AgentCommand command) {
        return new CommandInfo(command.getId(), command.getAction(), command.getTarget(), command.getStatus().name(), command.getOutput(),
                command.getRequestedBy(), command.getCreatedAt(), command.getFinishedAt());
    }
}
