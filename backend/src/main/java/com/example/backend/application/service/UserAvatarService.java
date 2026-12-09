package com.example.backend.application.service;

import com.example.backend.application.dto.user.UserResponse;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserAvatar;
import com.example.backend.domain.user.UserAvatarRepository;
import com.example.backend.domain.user.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.time.Clock;
import java.time.ZonedDateTime;
import java.util.Arrays;
import java.util.Optional;

/**
 * Pictures users upload for their account. The browser crops and scales the picture to a small square before
 * sending it, so the server only keeps it and checks that it really is a PNG, JPEG or WebP image of a sensible
 * size: it reads the file's own signature, never the name or the type the browser claims. Anything else, SVG
 * included (it can carry scripts), is refused.
 * <p>
 * The account's avatar address becomes "upload:&lt;time&gt;", which changes with every new picture so that
 * browsers do not show an old copy.
 */
@Service
public class UserAvatarService {
    public static final String UPLOAD_PREFIX = "upload:";
    static final int MAX_BYTES = 512 * 1024;
    static final int MIN_SIDE = 32;
    static final int MAX_SIDE = 1024;

    private final UserAvatarRepository avatars;
    private final UserRepository users;
    private Clock clock = Clock.systemUTC();

    public UserAvatarService(UserAvatarRepository avatars, UserRepository users) {
        this.avatars = avatars;
        this.users = users;
    }

    void useClock(Clock clock) {
        this.clock = clock;
    }

    /** A stored picture: its type and bytes. */
    public record Picture(String contentType, byte[] data) {
    }

    @Transactional
    public UserResponse upload(String username, byte[] data) {
        String type = checkedType(data);
        User user = users.findByUsername(username).orElseThrow(() -> new IllegalStateException("User not found"));
        ZonedDateTime now = ZonedDateTime.now(clock);
        avatars.save(UserAvatar.builder().userId(user.getId()).contentType(type).data(data).updatedAt(now).build());
        user.setAvatarUrl(UPLOAD_PREFIX + now.toInstant().toEpochMilli());
        return UserResponse.fromEntity(users.save(user));
    }

    public Optional<Picture> find(String username) {
        return users.findByUsername(username)
                .flatMap(user -> avatars.findById(user.getId()))
                .map(avatar -> new Picture(avatar.getContentType(), avatar.getData()));
    }

    /** The image type read from the file's signature, after checking its size; refuses anything else. */
    static String checkedType(byte[] data) {
        if (data == null || data.length == 0) throw new IllegalStateException("The picture is empty.");
        if (data.length > MAX_BYTES) throw new IllegalStateException("The picture is too large (at most 512 KB).");
        if (startsWith(data, 0, new byte[]{(byte) 0x89, 'P', 'N', 'G', '\r', '\n', 0x1a, '\n'})) {
            checkDecodes(data);
            return "image/png";
        }
        if (startsWith(data, 0, new byte[]{(byte) 0xff, (byte) 0xd8, (byte) 0xff})) {
            checkDecodes(data);
            return "image/jpeg";
        }
        if (data.length > 30 && startsWith(data, 0, "RIFF".getBytes()) && startsWith(data, 8, "WEBP".getBytes())) {
            checkWebp(data);
            return "image/webp";
        }
        throw new IllegalStateException("Only PNG, JPEG and WebP pictures can be used.");
    }

    private static void checkDecodes(byte[] data) {
        BufferedImage image;
        try {
            image = ImageIO.read(new ByteArrayInputStream(data));
        } catch (IOException | RuntimeException e) {
            image = null;
        }
        if (image == null) throw new IllegalStateException("The picture could not be read.");
        checkSides(image.getWidth(), image.getHeight());
    }

    /** Java cannot decode WebP, so the RIFF size and the size in the first image chunk are checked by hand. */
    private static void checkWebp(byte[] data) {
        long riffSize = (data[4] & 0xffL) | (data[5] & 0xffL) << 8 | (data[6] & 0xffL) << 16 | (data[7] & 0xffL) << 24;
        if (riffSize + 8 != data.length) throw new IllegalStateException("The picture could not be read.");
        String chunk = new String(data, 12, 4, java.nio.charset.StandardCharsets.US_ASCII);
        int width, height;
        switch (chunk) {
            case "VP8X" -> {
                width = 1 + u24(data, 24);
                height = 1 + u24(data, 27);
            }
            case "VP8 " -> {
                if ((data[23] & 0xff) != 0x9d || (data[24] & 0xff) != 0x01 || (data[25] & 0xff) != 0x2a) {
                    throw new IllegalStateException("The picture could not be read.");
                }
                width = ((data[26] & 0xff) | (data[27] & 0xff) << 8) & 0x3fff;
                height = ((data[28] & 0xff) | (data[29] & 0xff) << 8) & 0x3fff;
            }
            case "VP8L" -> {
                if ((data[20] & 0xff) != 0x2f) throw new IllegalStateException("The picture could not be read.");
                int bits = (data[21] & 0xff) | (data[22] & 0xff) << 8 | (data[23] & 0xff) << 16 | (data[24] & 0xff) << 24;
                width = 1 + (bits & 0x3fff);
                height = 1 + ((bits >>> 14) & 0x3fff);
            }
            default -> throw new IllegalStateException("The picture could not be read.");
        }
        checkSides(width, height);
    }

    private static void checkSides(int width, int height) {
        if (width < MIN_SIDE || height < MIN_SIDE || width > MAX_SIDE || height > MAX_SIDE) {
            throw new IllegalStateException("The picture must be between " + MIN_SIDE + " and " + MAX_SIDE + " pixels on each side.");
        }
    }

    private static int u24(byte[] data, int offset) {
        return (data[offset] & 0xff) | (data[offset + 1] & 0xff) << 8 | (data[offset + 2] & 0xff) << 16;
    }

    private static boolean startsWith(byte[] data, int offset, byte[] prefix) {
        return data.length >= offset + prefix.length && Arrays.equals(data, offset, offset + prefix.length, prefix, 0, prefix.length);
    }
}
