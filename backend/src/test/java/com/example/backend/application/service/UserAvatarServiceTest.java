package com.example.backend.application.service;

import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserAvatar;
import com.example.backend.domain.user.UserAvatarRepository;
import com.example.backend.domain.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class UserAvatarServiceTest {
    private UserAvatarRepository avatars;
    private UserRepository users;
    private UserAvatarService service;
    private User ada;

    @BeforeEach
    void setUp() {
        avatars = mock(UserAvatarRepository.class);
        users = mock(UserRepository.class);
        service = new UserAvatarService(avatars, users);
        ada = User.builder().id(UUID.randomUUID()).username("ada").email("ada@example.com").role(Role.USER).enabled(true).build();
        when(users.findByUsername("ada")).thenReturn(Optional.of(ada));
        when(users.save(any())).thenAnswer(call -> call.getArgument(0));
    }

    private static byte[] image(String format, int side) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(side, side, BufferedImage.TYPE_INT_RGB), format, out);
        return out.toByteArray();
    }

    /** A lossless WebP header (VP8L) of the given size, enough for the checks. */
    private static byte[] webp(int side) {
        byte[] data = new byte[40];
        System.arraycopy("RIFF".getBytes(StandardCharsets.US_ASCII), 0, data, 0, 4);
        int riff = data.length - 8;
        data[4] = (byte) riff;
        System.arraycopy("WEBPVP8L".getBytes(StandardCharsets.US_ASCII), 0, data, 8, 8);
        data[20] = 0x2f;
        int bits = (side - 1) | (side - 1) << 14;
        data[21] = (byte) bits;
        data[22] = (byte) (bits >>> 8);
        data[23] = (byte) (bits >>> 16);
        data[24] = (byte) (bits >>> 24);
        return data;
    }

    @Test
    void storesAPngAndPointsTheAvatarAtIt() throws IOException {
        byte[] png = image("png", 256);

        var response = service.upload("ada", png);

        ArgumentCaptor<UserAvatar> saved = ArgumentCaptor.forClass(UserAvatar.class);
        verify(avatars).save(saved.capture());
        assertEquals("image/png", saved.getValue().getContentType());
        assertEquals(ada.getId(), saved.getValue().getUserId());
        assertTrue(response.getAvatarUrl().startsWith("upload:"));
    }

    @Test
    void readsTheTypeFromTheFileItself() throws IOException {
        assertEquals("image/jpeg", UserAvatarService.checkedType(image("jpg", 128)));
        assertEquals("image/webp", UserAvatarService.checkedType(webp(256)));
    }

    @Test
    void refusesOtherFormatsAndBrokenOrOddSizedPictures() throws IOException {
        byte[] svg = "<svg xmlns=\"http://www.w3.org/2000/svg\"><script>alert(1)</script></svg>".getBytes(StandardCharsets.UTF_8);
        assertThrows(IllegalStateException.class, () -> UserAvatarService.checkedType(svg));
        assertThrows(IllegalStateException.class, () -> UserAvatarService.checkedType(image("gif", 64)));
        assertThrows(IllegalStateException.class, () -> UserAvatarService.checkedType(new byte[0]));
        byte[] fakePng = image("png", 64);
        fakePng[20] = 0;
        fakePng[30] = 0;
        assertThrows(IllegalStateException.class, () -> UserAvatarService.checkedType(java.util.Arrays.copyOf(fakePng, 40)));
        assertThrows(IllegalStateException.class, () -> UserAvatarService.checkedType(image("png", 16)));
        assertThrows(IllegalStateException.class, () -> UserAvatarService.checkedType(webp(2000)));
        assertThrows(IllegalStateException.class, () -> UserAvatarService.checkedType(new byte[UserAvatarService.MAX_BYTES + 1]));
        verifyNoInteractions(avatars);
    }
}
