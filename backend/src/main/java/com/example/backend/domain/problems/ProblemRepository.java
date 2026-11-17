package com.example.backend.domain.problems;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProblemRepository extends JpaRepository<Problem, Long> {
    List<Problem> findByUserIdAndResolvedAtIsNull(UUID userId);

    /** Open problems no notification decision was made for yet. */
    List<Problem> findByResolvedAtIsNullAndNotifiedAtIsNull();

    /** Problems that were announced and have ended since, without the end being announced. */
    List<Problem> findByResolvedAtIsNotNullAndNotifiedAtIsNotNullAndResolvedNotifiedAtIsNull();

    List<Problem> findByUserIdAndResolvedAtIsNotNullOrderByResolvedAtDesc(UUID userId, Pageable page);

    Optional<Problem> findByIdAndUserId(Long id, UUID userId);

    /** Problems of a user that started, were acknowledged or ended in [from, to), for the timeline. */
    @org.springframework.data.jpa.repository.Query("""
            select p from Problem p where p.userId = :userId and (
                (p.firstSeen >= :from and p.firstSeen < :to)
                or (p.acknowledgedAt >= :from and p.acknowledgedAt < :to)
                or (p.resolvedAt >= :from and p.resolvedAt < :to))
            """)
    List<Problem> findTouchedBetween(@org.springframework.data.repository.query.Param("userId") UUID userId,
                                     @org.springframework.data.repository.query.Param("from") java.time.Instant from,
                                     @org.springframework.data.repository.query.Param("to") java.time.Instant to);

    @Modifying
    @Query("DELETE FROM Problem p WHERE p.userId = :userId AND p.resolvedAt IS NOT NULL")
    int deleteResolved(UUID userId);
}
