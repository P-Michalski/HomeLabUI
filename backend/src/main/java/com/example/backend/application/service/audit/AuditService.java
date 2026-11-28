package com.example.backend.application.service.audit;

import com.example.backend.application.dto.audit.AuditEventResponse;
import com.example.backend.application.dto.audit.AuditPageResponse;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.audit.AuditCategory;
import com.example.backend.domain.audit.AuditEvent;
import com.example.backend.domain.audit.AuditEventRepository;
import com.example.backend.domain.user.User;
import com.example.backend.infrastructure.security.service.ClientInfoProvider;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.UUID;

/**
 * Writes the audit log. Each entry is saved in its own transaction, so a failed login, which rolls back everything
 * else, is still recorded; and a problem with the log never makes the action itself fail.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class AuditService {
    private final AuditEventRepository repository;
    private final ClientInfoProvider clientInfo;
    private final org.springframework.transaction.PlatformTransactionManager transactionManager;
    private static final int MAX_PAGE_SIZE = 200;

    private final Clock clock = Clock.systemUTC();

    @Value("${app.audit.retention-days:365}")
    private int retentionDays;

    /** Records an action of the signed-in user. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(AuditAction action, boolean success, String target, String details) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        User user = authentication != null && authentication.getPrincipal() instanceof User principal ? principal : null;
        recordFor(user, action, success, target, details);
    }

    /** Records an action of a given user, for example during login, before anyone is signed in. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordFor(User user, AuditAction action, boolean success, String target, String details) {
        recordFor(user == null ? null : user.getId(), user == null ? null : user.getUsername(), action, success, target, details);
    }

    /**
     * Records an action of an account made in the current transaction. The entry is written in its own
     * transaction, which cannot see the new account before the current one commits, so it waits until then (and
     * is skipped if the account was rolled back).
     */
    public void recordForNewAccount(User user, AuditAction action, String details) {
        UUID id = user.getId();
        String username = user.getUsername();
        ClientInfo client = clientInfo.current();
        Runnable write = () -> {
            try {
                repository.save(AuditEvent.builder()
                        .createdAt(clock.instant())
                        .userId(id)
                        .username(cut(username, 100))
                        .category(action.category())
                        .action(action)
                        .success(true)
                        .details(cut(details, 1000))
                        .ipAddress(cut(client.ipAddress(), 64))
                        .userAgent(cut(client.userAgent(), 300))
                        .build());
            } catch (RuntimeException e) {
                log.warn("Could not write the audit log entry {}: {}", action, e.getMessage());
            }
        };
        if (org.springframework.transaction.support.TransactionSynchronizationManager.isSynchronizationActive()) {
            org.springframework.transaction.support.TransactionSynchronizationManager.registerSynchronization(
                    new org.springframework.transaction.support.TransactionSynchronization() {
                        @Override
                        public void afterCommit() {
                            // The finished transaction's resources are still bound here, so the entry gets a new
                            // transaction of its own; otherwise it would never be committed.
                            var template = new org.springframework.transaction.support.TransactionTemplate(transactionManager);
                            template.setPropagationBehavior(org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRES_NEW);
                            template.executeWithoutResult(status -> write.run());
                        }
                    });
        } else {
            write.run();
        }
    }

    /** Records an action where only the typed-in login is known, such as a login to an account that does not exist. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordFor(UUID userId, String username, AuditAction action, boolean success, String target, String details) {
        try {
            ClientInfo client = clientInfo.current();
            repository.save(AuditEvent.builder()
                    .createdAt(clock.instant())
                    .userId(userId)
                    .username(cut(username, 100))
                    .category(action.category())
                    .action(action)
                    .success(success)
                    .target(cut(target, 200))
                    .details(cut(details, 1000))
                    .ipAddress(cut(client.ipAddress(), 64))
                    .userAgent(cut(client.userAgent(), 300))
                    .build());
        } catch (RuntimeException e) {
            log.warn("Could not write the audit log entry {}: {}", action, e.getMessage());
        }
    }

    /** One page of the audit log for administrators, newest first. */
    @Transactional(readOnly = true)
    public AuditPageResponse search(AuditQuery query, int page, int size) {
        int pageSize = Math.max(1, Math.min(size, MAX_PAGE_SIZE));
        Page<AuditEvent> result = repository.findAll(query.toSpecification(),
                PageRequest.of(Math.max(page, 0), pageSize, Sort.by(Sort.Direction.DESC, "createdAt")));
        return new AuditPageResponse(result.map(AuditEventResponse::from).getContent(), result.getTotalElements(), result.getNumber(), pageSize);
    }

    /** The user's own sign-ins and account changes, for the security page. */
    @Transactional(readOnly = true)
    public List<AuditEventResponse> securityEventsOf(UUID userId, int limit) {
        return repository.findByUserIdAndCategoryInOrderByCreatedAtDesc(userId, List.of(AuditCategory.AUTH, AuditCategory.ACCOUNT),
                PageRequest.of(0, Math.max(1, Math.min(limit, MAX_PAGE_SIZE)))).map(AuditEventResponse::from).getContent();
    }

    /** Old entries are removed once a day; the default keeps a year. */
    @Scheduled(cron = "0 30 3 * * *")
    @Transactional
    public void purgeOldEntries() {
        if (retentionDays <= 0) {
            return;
        }
        int removed = repository.deleteOlderThan(clock.instant().minus(Duration.ofDays(retentionDays)));
        if (removed > 0) {
            log.info("Removed {} audit log entries older than {} days", removed, retentionDays);
        }
    }

    private static String cut(String value, int length) {
        return value == null || value.length() <= length ? value : value.substring(0, length);
    }
}
