package com.example.backend.application.service.agents;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AgentInstallerTest {
    @TempDir
    Path dir;

    @Test
    void theScriptCarriesTheChecksumsOfWhatItDownloads() throws Exception {
        Files.writeString(dir.resolve("homelabui-agent-linux-amd64"), "agent program");
        Path ca = Files.writeString(dir.resolve("root.crt"), "-----BEGIN CERTIFICATE-----\nx\n-----END CERTIFICATE-----\n");
        AgentInstaller installer = new AgentInstaller(dir.toString(), ca.toString(), "https://homelab.lan/");

        String script = installer.script();

        assertThat(script).contains("SERVER='https://homelab.lan'")
                .contains("[amd64]='" + AgentInstaller.sha256("agent program".getBytes(StandardCharsets.UTF_8)) + "'")
                .contains("[arm64]=''")
                .contains("CA_SHA256='" + AgentInstaller.sha256(Files.readAllBytes(ca)) + "'")
                .contains("CURL_TLS='-k'")
                .doesNotContain("@SERVER@", "@SHA256_AMD64@");
        assertThat(installer.available()).isTrue();
        assertThat(installer.binary("arm64")).isEmpty();
        assertThat(installer.binary("../etc")).isEmpty();
    }

    @Test
    void theCommandChecksTheScriptBeforeRunningIt() {
        AgentInstaller installer = new AgentInstaller(dir.toString(), "", "https://homelab.example.com");

        String command = installer.command("ABCD-2345", "service:nginx,container:*");

        String sha = AgentInstaller.sha256(installer.script().getBytes(StandardCharsets.UTF_8));
        assertThat(command).isEqualTo("curl -fsSL https://homelab.example.com/api/agent/install.sh -o /tmp/homelabui-agent-install.sh"
                + " && echo '" + sha + "  /tmp/homelabui-agent-install.sh' | sha256sum -c --quiet"
                + " && bash /tmp/homelabui-agent-install.sh --code ABCD-2345 --allow 'service:nginx,container:*'");
        assertThat(installer.available()).isFalse();
    }

    @Test
    void refusesShellInTheAllowedActions() {
        AgentInstaller installer = new AgentInstaller(dir.toString(), "", "https://homelab.lan");

        assertThatThrownBy(() -> installer.command("ABCD-2345", "reboot'; rm -rf / #")).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> installer.command("ABCD-2345", "service:$(id)")).isInstanceOf(IllegalStateException.class);
    }
}
