package com.example.backend.application.service.integrations.core;

import javax.net.ssl.KeyManagerFactory;
import javax.net.ssl.SSLContext;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.SecureRandom;
import java.security.cert.Certificate;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.security.spec.InvalidKeySpecException;
import java.security.spec.PKCS8EncodedKeySpec;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * TLS with a client certificate (mutual TLS), as the Docker Engine API uses it: the client proves who it is with a
 * certificate and key, and trusts the server only if its certificate is signed by the given CA.
 * <p>
 * Everything is PEM text, as Docker's own tools write it. The key may be PKCS#8 ("BEGIN PRIVATE KEY", RSA or EC) or
 * PKCS#1 ("BEGIN RSA PRIVATE KEY"). Without a CA the JDK's trusted authorities are used, so a publicly signed server
 * certificate works too.
 */
public final class ClientCertificates {
    private static final Pattern PEM = Pattern.compile("-----BEGIN ([A-Z0-9 ]+)-----([^-]+)-----END \\1-----");
    private static final char[] NO_PASSWORD = new char[0];

    private ClientCertificates() {
    }

    /** A TLS context that presents the client certificate and trusts the CA (or, with trustAll, any server). */
    public static SSLContext context(String caPem, String certificatePem, String keyPem, TrustManager[] trustAll) {
        try {
            List<X509Certificate> chain = certificates(certificatePem);
            if (chain.isEmpty()) throw new IllegalStateException("The client certificate is missing or is not a PEM certificate.");
            KeyStore keys = KeyStore.getInstance("PKCS12");
            keys.load(null, null);
            keys.setKeyEntry("client", privateKey(keyPem), NO_PASSWORD, chain.toArray(Certificate[]::new));
            KeyManagerFactory keyManagers = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
            keyManagers.init(keys, NO_PASSWORD);

            TrustManager[] trust = trustAll;
            if (trust == null) {
                TrustManagerFactory trustManagers = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
                List<X509Certificate> authorities = caPem == null || caPem.isBlank() ? List.of() : certificates(caPem);
                if (authorities.isEmpty()) {
                    trustManagers.init((KeyStore) null);
                } else {
                    KeyStore trusted = KeyStore.getInstance("PKCS12");
                    trusted.load(null, null);
                    for (int i = 0; i < authorities.size(); i++) trusted.setCertificateEntry("ca" + i, authorities.get(i));
                    trustManagers.init(trusted);
                }
                trust = trustManagers.getTrustManagers();
            }
            SSLContext context = SSLContext.getInstance("TLS");
            context.init(keyManagers.getKeyManagers(), trust, new SecureRandom());
            return context;
        } catch (GeneralSecurityException | java.io.IOException e) {
            throw new IllegalStateException("The client certificate or key could not be used: " + e.getMessage());
        }
    }

    static List<X509Certificate> certificates(String pem) throws GeneralSecurityException {
        CertificateFactory factory = CertificateFactory.getInstance("X.509");
        List<X509Certificate> certificates = new ArrayList<>();
        for (byte[] der : blocks(pem, "CERTIFICATE")) {
            certificates.add((X509Certificate) factory.generateCertificate(new ByteArrayInputStream(der)));
        }
        return certificates;
    }

    static PrivateKey privateKey(String pem) throws GeneralSecurityException {
        List<byte[]> pkcs8 = blocks(pem, "PRIVATE KEY");
        List<byte[]> pkcs1 = blocks(pem, "RSA PRIVATE KEY");
        if (!pkcs8.isEmpty()) {
            for (String algorithm : List.of("RSA", "EC", "Ed25519")) {
                try {
                    return KeyFactory.getInstance(algorithm).generatePrivate(new PKCS8EncodedKeySpec(pkcs8.get(0)));
                } catch (InvalidKeySpecException e) {
                    // Try the next algorithm.
                }
            }
            throw new IllegalStateException("The client key is neither an RSA, EC nor Ed25519 key.");
        }
        if (!pkcs1.isEmpty()) {
            return KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(rsaPkcs1ToPkcs8(pkcs1.get(0))));
        }
        if (pem != null && pem.contains("BEGIN EC PRIVATE KEY")) {
            throw new IllegalStateException("Convert the EC key to PKCS#8 first: openssl pkcs8 -topk8 -nocrypt -in key.pem");
        }
        if (pem != null && pem.contains("ENCRYPTED")) {
            throw new IllegalStateException("The client key is protected with a password. Use a key without one.");
        }
        throw new IllegalStateException("The client key is missing or is not a PEM private key.");
    }

    private static List<byte[]> blocks(String pem, String type) {
        List<byte[]> blocks = new ArrayList<>();
        if (pem == null) return blocks;
        Matcher matcher = PEM.matcher(pem.replace("\r", ""));
        while (matcher.find()) {
            if (matcher.group(1).equals(type)) {
                blocks.add(Base64.getMimeDecoder().decode(matcher.group(2).getBytes(StandardCharsets.US_ASCII)));
            }
        }
        return blocks;
    }

    /** Wraps a PKCS#1 RSA key in the PKCS#8 structure the JDK reads: version, rsaEncryption, and the key as an octet string. */
    static byte[] rsaPkcs1ToPkcs8(byte[] pkcs1) {
        byte[] algorithm = {0x30, 0x0d, 0x06, 0x09, 0x2a, (byte) 0x86, 0x48, (byte) 0x86, (byte) 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00};
        byte[] version = {0x02, 0x01, 0x00};
        byte[] octets = derTag(0x04, pkcs1);
        byte[] body = new byte[version.length + algorithm.length + octets.length];
        System.arraycopy(version, 0, body, 0, version.length);
        System.arraycopy(algorithm, 0, body, version.length, algorithm.length);
        System.arraycopy(octets, 0, body, version.length + algorithm.length, octets.length);
        return derTag(0x30, body);
    }

    private static byte[] derTag(int tag, byte[] content) {
        int length = content.length;
        byte[] lengthBytes;
        if (length < 0x80) {
            lengthBytes = new byte[]{(byte) length};
        } else if (length < 0x100) {
            lengthBytes = new byte[]{(byte) 0x81, (byte) length};
        } else if (length < 0x10000) {
            lengthBytes = new byte[]{(byte) 0x82, (byte) (length >> 8), (byte) length};
        } else {
            lengthBytes = new byte[]{(byte) 0x83, (byte) (length >> 16), (byte) (length >> 8), (byte) length};
        }
        byte[] out = new byte[1 + lengthBytes.length + length];
        out[0] = (byte) tag;
        System.arraycopy(lengthBytes, 0, out, 1, lengthBytes.length);
        System.arraycopy(content, 0, out, 1 + lengthBytes.length, length);
        return out;
    }
}
