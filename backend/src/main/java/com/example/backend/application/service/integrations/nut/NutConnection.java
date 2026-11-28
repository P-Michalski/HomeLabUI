package com.example.backend.application.service.integrations.nut;

import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.application.service.integrations.core.IntegrationCallException.Reason;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * One conversation with a NUT server (upsd) over its plain-text network protocol (RFC 9271): a command per line,
 * and lists between "BEGIN LIST ..." and "END LIST ...". Reading needs no login, so none is sent. Answers are capped,
 * so a server that never ends a list cannot fill the memory.
 */
final class NutConnection implements AutoCloseable {
    static final int DEFAULT_PORT = 3493;
    private static final int TIMEOUT_MILLIS = 8000;
    private static final int MAX_LINES = 5000;
    private static final int MAX_LINE_LENGTH = 4096;
    private static final String SERVICE = "The NUT server";

    private final Socket socket;
    private final BufferedReader in;
    private final Writer out;

    NutConnection(String host, int port) {
        try {
            socket = new Socket();
            socket.connect(new InetSocketAddress(host, port), TIMEOUT_MILLIS);
            socket.setSoTimeout(TIMEOUT_MILLIS);
            in = new BufferedReader(new InputStreamReader(socket.getInputStream(), StandardCharsets.UTF_8));
            out = new OutputStreamWriter(socket.getOutputStream(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IntegrationCallException("Cannot reach the NUT server at " + host + ":" + port + ".", Reason.UNREACHABLE);
        }
    }

    /** Sends "LIST {query}" and returns the lines between BEGIN and END. */
    List<String> list(String query) {
        String first = command("LIST " + query);
        if (!first.equals("BEGIN LIST " + query)) {
            throw unexpected(first);
        }
        List<String> lines = new ArrayList<>();
        while (true) {
            String line = readLine();
            if (line.equals("END LIST " + query)) return lines;
            if (lines.size() >= MAX_LINES) {
                throw new IntegrationCallException(SERVICE + " sent a list that is too long.", Reason.BAD_RESPONSE);
            }
            lines.add(line);
        }
    }

    /** Sends one line and returns the first line of the answer, turning "ERR ..." into an exception. */
    private String command(String line) {
        try {
            out.write(line + "\n");
            out.flush();
        } catch (IOException e) {
            throw new IntegrationCallException(SERVICE + " closed the connection.", Reason.UNREACHABLE);
        }
        String answer = readLine();
        if (answer.startsWith("ERR ")) throw error(answer.substring(4).trim());
        return answer;
    }

    private String readLine() {
        try {
            String line = in.readLine();
            if (line == null) throw new IntegrationCallException(SERVICE + " closed the connection.", Reason.UNREACHABLE);
            if (line.length() > MAX_LINE_LENGTH) throw new IntegrationCallException(SERVICE + " sent a line that is too long.", Reason.BAD_RESPONSE);
            return line;
        } catch (SocketTimeoutException e) {
            throw new IntegrationCallException(SERVICE + " did not answer in time.", Reason.UNREACHABLE);
        } catch (IOException e) {
            throw new IntegrationCallException(SERVICE + " closed the connection.", Reason.UNREACHABLE);
        }
    }

    /** The error codes of RFC 9271 that mean something to the user. */
    static IntegrationCallException error(String code) {
        return switch (code.split(" ")[0]) {
            case "UNKNOWN-UPS" -> new IntegrationCallException(SERVICE + " has no UPS with that name.", Reason.NOT_FOUND);
            case "ACCESS-DENIED" -> new IntegrationCallException(SERVICE + " refused access from this address. Check LISTEN and the firewall.", Reason.FORBIDDEN);
            case "DATA-STALE", "DRIVER-NOT-CONNECTED" -> new IntegrationCallException(SERVICE + " has no current data from the UPS driver (" + code + ").", Reason.SERVER_ERROR);
            default -> new IntegrationCallException(SERVICE + " answered with an error: " + code + ".", Reason.SERVER_ERROR);
        };
    }

    private static IntegrationCallException unexpected(String line) {
        return new IntegrationCallException(SERVICE + " sent an unexpected answer. Check that the address points at upsd (port 3493).", Reason.BAD_RESPONSE);
    }

    /**
     * Splits a line into words: spaces separate them, double quotes group them, and a backslash escapes the next
     * character, so {@code VAR ups ups.model "Smart \"X\" 1500"} gives four words.
     */
    static List<String> words(String line) {
        List<String> words = new ArrayList<>();
        StringBuilder word = new StringBuilder();
        boolean quoted = false;
        boolean inWord = false;
        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (c == '\\' && i + 1 < line.length()) {
                word.append(line.charAt(++i));
                inWord = true;
            } else if (c == '"') {
                quoted = !quoted;
                inWord = true;
            } else if (c == ' ' && !quoted) {
                if (inWord) words.add(word.toString());
                word.setLength(0);
                inWord = false;
            } else {
                word.append(c);
                inWord = true;
            }
        }
        if (inWord) words.add(word.toString());
        return words;
    }

    @Override
    public void close() {
        try {
            out.write("LOGOUT\n");
            out.flush();
        } catch (IOException e) {
            // Closing anyway.
        }
        try {
            socket.close();
        } catch (IOException e) {
            // Nothing left to do.
        }
    }
}
