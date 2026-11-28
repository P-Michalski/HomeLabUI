package com.example.backend.application.dto.integrations.crowdsec;

/** Response shapes for the CrowdSec widgets. */
public final class CrowdSecDtos {
    private CrowdSecDtos() {
    }

    public record Overview(long activeDecisions, long blockedAddresses, long alerts24h, long alertsListed, String topScenario,
                           Long lastAlertAt) {
    }

    /**
     * One active remediation.
     *
     * @param scope     Ip, Range, Country or AS
     * @param type      ban, captcha...
     * @param origin    crowdsec (a local scenario), cscli (added by hand), CAPI or lists (from the community)
     * @param expiresIn seconds until the decision ends
     */
    public record Decision(long id, String value, String scope, String type, String reason, String origin, Long expiresIn) {
    }

    /** One alert: a scenario that fired for a source. Times are seconds since 1970. */
    public record Alert(long id, String scenario, String source, String scope, String country, String network, long events,
                        long decisions, String origin, Long at) {
    }
}
