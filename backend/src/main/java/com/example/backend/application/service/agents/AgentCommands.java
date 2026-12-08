package com.example.backend.application.service.agents;

import com.example.backend.application.service.audit.AuditService;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.domain.agents.Agent;
import com.example.backend.domain.agents.AgentCommand;
import com.example.backend.domain.agents.AgentCommandRepository;
import com.example.backend.domain.audit.AuditAction;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.context.request.async.DeferredResult;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.function.Supplier;

/**
 * Commands for agents. The agent keeps one request open (a long poll), so a command reaches it within a moment
 * although nothing on the host listens for connections. The widget button waits for the agent's answer.
 */
@Service
public class AgentCommands {
    /** How long one long poll stays open before it ends empty and the agent asks again. */
    static final Duration POLL = Duration.ofSeconds(25);
    /** How long a button waits for the agent to answer. */
    static final Duration ANSWER = Duration.ofSeconds(45);
    /** Commands not picked up by then are given up, so a host that comes back hours later does not run stale ones. */
    static final Duration STALE = Duration.ofMinutes(2);

    private final AgentCommandRepository commands;
    private final AuditService audit;
    private final TransactionTemplate committed;
    private final Clock clock = Clock.systemUTC();

    public AgentCommands(AgentCommandRepository commands, AuditService audit, PlatformTransactionManager transactions) {
        this.commands = commands;
        this.audit = audit;
        // Every change is committed at once, also when the caller is inside a transaction: the agent's answer comes
        // in on another request and must find the command.
        this.committed = new TransactionTemplate(transactions);
        this.committed.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    private <T> T committed(Supplier<T> work) {
        return committed.execute(status -> work.get());
    }

    private final Map<UUID, DeferredResult<List<CommandDto>>> polls = new ConcurrentHashMap<>();
    private final Map<UUID, CompletableFuture<AgentCommand>> answers = new ConcurrentHashMap<>();
    private final Map<UUID, Object> locks = new ConcurrentHashMap<>();

    public record CommandDto(String id, String action, String target) {
    }

    /** Runs an action on the agent's host and returns the agent's answer. */
    public AgentCommand run(Agent agent, String action, String target, String requestedBy) {
        String host = agent.getIntegration().getName();
        if (!AgentService.online(agent, clock.instant())) {
            throw new IntegrationCallException("The agent on " + host + " is offline, so it cannot run anything.", IntegrationCallException.Reason.UNREACHABLE);
        }
        if (!AgentReports.permits(agent.getAllowed(), action, target)) {
            throw new IllegalStateException(host + " does not allow " + action + (target == null ? "" : " " + target)
                    + ". Allow it in /etc/homelabui-agent/agent.json on the host.");
        }
        AgentCommand command = committed(() -> commands.save(AgentCommand.builder()
                .id(UUID.randomUUID()).agentId(agent.getId()).action(action).target(target)
                .status(AgentCommand.Status.PENDING).requestedBy(requestedBy).createdAt(clock.instant()).build()));
        CompletableFuture<AgentCommand> answer = new CompletableFuture<>();
        answers.put(command.getId(), answer);
        deliver(agent.getId());
        String what = action + (target == null ? "" : " " + target);
        try {
            AgentCommand done = answer.get(ANSWER.toMillis(), TimeUnit.MILLISECONDS);
            audit.record(AuditAction.AGENT_COMMAND, done.getStatus() == AgentCommand.Status.DONE, host, what + ": " + done.getOutput());
            if (done.getStatus() != AgentCommand.Status.DONE) {
                throw new IllegalStateException(host + " could not " + what + ": " + done.getOutput());
            }
            return done;
        } catch (TimeoutException e) {
            AgentCommand current = committed(() -> {
                AgentCommand found = commands.findById(command.getId()).orElse(command);
                if (found.getStatus() == AgentCommand.Status.PENDING) {
                    found.setStatus(AgentCommand.Status.EXPIRED);
                    found.setFinishedAt(clock.instant());
                    found.setOutput("The agent did not pick the command up.");
                    commands.save(found);
                }
                return found;
            });
            audit.record(AuditAction.AGENT_COMMAND, false, host, what + ": no answer");
            throw new IntegrationCallException("The agent on " + host + " did not answer within " + ANSWER.toSeconds() + " seconds"
                    + (current.getStatus() == AgentCommand.Status.SENT ? "; it may still be running the command." : "."),
                    IntegrationCallException.Reason.UNREACHABLE);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while waiting for the agent.");
        } catch (ExecutionException e) {
            throw new IllegalStateException(e.getCause());
        } finally {
            answers.remove(command.getId());
        }
    }

    /** The agent's long poll: answers at once with waiting commands, or when one comes, or empty after a while. */
    public DeferredResult<List<CommandDto>> poll(Agent agent) {
        UUID agentId = agent.getId();
        DeferredResult<List<CommandDto>> result = new DeferredResult<>(POLL.toMillis(), List.of());
        synchronized (lock(agentId)) {
            List<CommandDto> pending = takePending(agentId);
            if (!pending.isEmpty()) {
                result.setResult(pending);
                return result;
            }
            DeferredResult<List<CommandDto>> previous = polls.put(agentId, result);
            if (previous != null) previous.setResult(List.of());
        }
        result.onCompletion(() -> polls.remove(agentId, result));
        return result;
    }

    private void deliver(UUID agentId) {
        synchronized (lock(agentId)) {
            DeferredResult<List<CommandDto>> waiting = polls.remove(agentId);
            if (waiting == null) return;
            List<CommandDto> pending = takePending(agentId);
            if (pending.isEmpty() || waiting.setResult(pending)) return;
            // The poll ended in the meantime: the commands wait for the next one.
            committed(() -> {
                pending.forEach(dto -> commands.findById(UUID.fromString(dto.id())).ifPresent(command -> {
                    command.setStatus(AgentCommand.Status.PENDING);
                    commands.save(command);
                }));
                return null;
            });
        }
    }

    private List<CommandDto> takePending(UUID agentId) {
        Instant fresh = clock.instant().minus(STALE);
        return committed(() -> commands.findByAgentIdAndStatusOrderByCreatedAtAsc(agentId, AgentCommand.Status.PENDING).stream()
                .filter(command -> command.getCreatedAt().isAfter(fresh))
                .map(command -> {
                    command.setStatus(AgentCommand.Status.SENT);
                    commands.save(command);
                    return new CommandDto(command.getId().toString(), command.getAction(), command.getTarget());
                })
                .toList());
    }

    /** The agent's answer to a command it was sent. */
    public void answer(Agent agent, UUID commandId, boolean ok, String output) {
        AgentCommand command = committed(() -> {
            AgentCommand found = commands.findById(commandId)
                    .filter(item -> item.getAgentId().equals(agent.getId()))
                    .orElseThrow(() -> new IllegalStateException("There is no such command for this agent."));
            if (found.getStatus() != AgentCommand.Status.SENT) return null;
            found.setStatus(ok ? AgentCommand.Status.DONE : AgentCommand.Status.FAILED);
            found.setOutput(output == null ? "" : output.length() > 4000 ? output.substring(output.length() - 4000) : output);
            found.setFinishedAt(clock.instant());
            return commands.save(found);
        });
        if (command == null) return;
        CompletableFuture<AgentCommand> waiting = answers.get(commandId);
        if (waiting != null) waiting.complete(command);
    }

    public List<AgentCommand> history(UUID agentId) {
        return commands.findTop20ByAgentIdOrderByCreatedAtDesc(agentId);
    }

    @Scheduled(fixedDelay = 60_000, initialDelay = 60_000)
    @Transactional
    public void expire() {
        Instant now = clock.instant();
        commands.expireOlderThan(now.minus(STALE), now);
        commands.deleteOlderThan(now.minus(Duration.ofDays(30)));
    }

    private Object lock(UUID agentId) {
        return locks.computeIfAbsent(agentId, id -> new Object());
    }
}
