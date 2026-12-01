package com.example.backend.application.service.integrations.nut;

import com.example.backend.application.dto.integrations.nut.NutDtos.Ups;
import com.example.backend.application.dto.integrations.nut.NutDtos.UpsDetails;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.domain.integrations.integration.Integration;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.PrintWriter;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Talks to a small fake upsd on a local port, with answers copied from NUT 2.8.1. */
class NutServiceTest {
    private static final Map<String, String> ANSWERS = Map.of(
            "LIST UPS", """
                    BEGIN LIST UPS
                    UPS labups "Lab UPS (simulated)"
                    UPS rackups "Rack \\"main\\" UPS"
                    END LIST UPS""",
            "LIST VAR labups", """
                    BEGIN LIST VAR labups
                    VAR labups battery.charge "86"
                    VAR labups battery.runtime "1560"
                    VAR labups device.mfr "APC"
                    VAR labups device.model "Smart-UPS 1500"
                    VAR labups driver.name "dummy-ups"
                    VAR labups input.voltage "0.0"
                    VAR labups ups.load "25"
                    VAR labups ups.realpower.nominal "1000"
                    VAR labups ups.status "OB DISCHRG"
                    END LIST VAR labups""",
            "LIST VAR rackups", """
                    BEGIN LIST VAR rackups
                    VAR rackups ups.mfr "Eaton"
                    VAR rackups ups.model "5E 850i"
                    VAR rackups ups.status "OL RB"
                    END LIST VAR rackups""");

    private ServerSocket server;
    private final List<String> received = new CopyOnWriteArrayList<>();
    /** One permit per conversation the fake server has finished, so tests read {@link #received} only after it. */
    private final Semaphore conversationsDone = new Semaphore(0);
    private NutService service;
    private final Integration integration = Integration.builder().url("nut://127.0.0.1").build();

    @BeforeEach
    void startFakeServer() throws IOException {
        server = new ServerSocket(0);
        Thread thread = new Thread(() -> {
            while (!server.isClosed()) {
                try (Socket socket = server.accept();
                     BufferedReader in = new BufferedReader(new InputStreamReader(socket.getInputStream(), StandardCharsets.UTF_8));
                     PrintWriter out = new PrintWriter(socket.getOutputStream(), true, StandardCharsets.UTF_8)) {
                    String line;
                    while ((line = in.readLine()) != null) {
                        received.add(line);
                        if (line.equals("LOGOUT")) {
                            out.println("OK Goodbye");
                            break;
                        }
                        out.println(ANSWERS.getOrDefault(line, "ERR UNKNOWN-UPS"));
                    }
                } catch (IOException e) {
                    // The test closed the server.
                }
                // The client may return before the server has read its last line (LOGOUT); this marks the end.
                conversationsDone.release();
            }
        });
        thread.setDaemon(true);
        thread.start();
        service = new NutService(ignored -> new NutConnection("127.0.0.1", server.getLocalPort()));
    }

    /** Waits until the fake server has handled a whole conversation, LOGOUT included. */
    private void awaitConversation() throws InterruptedException {
        assertThat(conversationsDone.tryAcquire(5, TimeUnit.SECONDS)).as("the fake server finished the conversation").isTrue();
    }

    @AfterEach
    void stopFakeServer() throws IOException {
        server.close();
    }

    @Test
    void readsEveryUpsWithItsMainValues() throws InterruptedException {
        List<Ups> units = service.getUpsList(integration);

        assertThat(units).extracting(Ups::name).containsExactly("labups", "rackups");
        Ups lab = units.get(0);
        assertThat(lab.description()).isEqualTo("Lab UPS (simulated)");
        assertThat(lab.status()).containsExactly("OB", "DISCHRG");
        assertThat(lab.charge()).isEqualTo(86.0);
        assertThat(lab.runtime()).isEqualTo(1560L);
        assertThat(lab.load()).isEqualTo(25.0);
        assertThat(lab.inputVoltage()).isEqualTo(0.0);
        assertThat(lab.nominalPower()).isEqualTo(1000.0);
        assertThat(lab.manufacturer()).isEqualTo("APC");
        Ups rack = units.get(1);
        assertThat(rack.description()).isEqualTo("Rack \"main\" UPS");
        assertThat(rack.model()).isEqualTo("5E 850i");
        assertThat(rack.charge()).isNull();
        // Each read ends the conversation politely.
        awaitConversation();
        assertThat(received).contains("LOGOUT");
    }

    @Test
    void detailsLeaveOutTheDriversOwnSettings() {
        UpsDetails details = service.getUps(integration, "labups");

        assertThat(details.variables()).extracting(variable -> variable.name()).doesNotContain("driver.name").contains("ups.status");
    }

    @Test
    void refusesUpsNamesThatCouldChangeTheCommand() throws InterruptedException {
        assertThatThrownBy(() -> service.getUps(integration, "labups\nLIST CLIENT")).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> service.getUps(integration, "gone")).hasMessageContaining("no UPS \"gone\"");
        // The refused name never opens a connection; the second call is the only conversation, and all of it is read.
        awaitConversation();
        assertThat(received).noneMatch(line -> line.contains("CLIENT"));
    }

    @Test
    void recordsChargeAndLoadOfEachUps() {
        assertThat(service.collectMetrics(integration)).isEqualTo(Map.of("charge.labups", 86.0, "load.labups", 25.0));
    }

    @Test
    void aClosedPortIsUnreachable() throws IOException {
        int port;
        try (ServerSocket closed = new ServerSocket(0)) {
            port = closed.getLocalPort();
        }
        NutService nowhere = new NutService(ignored -> new NutConnection("127.0.0.1", port));

        assertThatThrownBy(() -> nowhere.testConnection(integration)).isInstanceOf(IntegrationCallException.class)
                .satisfies(e -> assertThat(((IntegrationCallException) e).getReason()).isEqualTo(IntegrationCallException.Reason.UNREACHABLE));
    }

    @Test
    void readsTheAddress() {
        assertThat(NutService.address("nut://192.168.1.166")).containsExactly("192.168.1.166", "3493");
        assertThat(NutService.address("tcp://ups.lan:3494")).containsExactly("ups.lan", "3494");
        assertThat(NutService.address("192.168.1.5:3493")).containsExactly("192.168.1.5", "3493");
        assertThatThrownBy(() -> NutService.address("http://192.168.1.5")).hasMessageContaining("nut://");
    }

    @Test
    void splitsQuotedWords() {
        assertThat(NutConnection.words("VAR ups ups.model \"Smart \\\"X\\\" 1500\"")).containsExactly("VAR", "ups", "ups.model", "Smart \"X\" 1500");
        assertThat(NutConnection.words("VAR ups empty \"\"")).containsExactly("VAR", "ups", "empty", "");
    }
}
