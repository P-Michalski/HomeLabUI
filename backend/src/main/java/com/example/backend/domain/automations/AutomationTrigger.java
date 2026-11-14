package com.example.backend.domain.automations;

/** What starts an automation. */
public enum AutomationTrigger {
    /** A problem appeared in the owner's problem log. */
    PROBLEM_OPENED,
    /** A problem in the owner's problem log stopped. */
    PROBLEM_RESOLVED,
    /** A time of day on chosen weekdays. */
    SCHEDULE
}
