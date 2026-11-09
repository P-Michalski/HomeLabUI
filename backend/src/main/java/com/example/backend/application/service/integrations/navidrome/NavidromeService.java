package com.example.backend.application.service.integrations.navidrome;

import com.example.backend.application.dto.integrations.navidrome.NavidromeDtos.Album;
import com.example.backend.application.dto.integrations.navidrome.NavidromeDtos.Genre;
import com.example.backend.application.dto.integrations.navidrome.NavidromeDtos.NowPlaying;
import com.example.backend.application.dto.integrations.navidrome.NavidromeDtos.Overview;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.decimal;
import static com.example.backend.application.service.integrations.core.ApiResponses.epochSeconds;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class NavidromeService {
    private static final String SERVICE_NAME = "Navidrome";
    private static final String CLIENT_NAME = "HomeLabUI";
    private static final String API_VERSION = "1.16.1";
    private static final int WRONG_LOGIN_CODE = 40;
    private static final int RECENT_ALBUMS = 15;

    private final IntegrationHttpClientFactory httpClients;

    /** MD5 is what the Subsonic protocol requires. A new salt per request keeps the password itself out of the address. */
    static String token(String password, String salt) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("MD5").digest((password + salt).getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("MD5 is not available.", e);
        }
    }

    private Map<String, Object> call(Integration integration, String method, String extraQuery, Object... extraVariables) {
        String salt = UUID.randomUUID().toString().replace("-", "");
        Object[] variables = new Object[extraVariables.length + 5];
        variables[0] = httpClients.getCredential(integration, "username");
        variables[1] = token(String.valueOf(httpClients.getCredential(integration, "password")), salt);
        variables[2] = salt;
        variables[3] = API_VERSION;
        variables[4] = CLIENT_NAME;
        System.arraycopy(extraVariables, 0, variables, 5, extraVariables.length);
        return unwrap(ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(),
                "/rest/" + method + ".view?u={user}&t={token}&s={salt}&v={version}&c={client}&f=json" + extraQuery, variables));
    }

    /** Subsonic servers report errors, including a wrong password, in a normal response. */
    static Map<String, Object> unwrap(Map<String, Object> body) {
        Map<String, Object> response = child(body, "subsonic-response");
        if ("ok".equals(text(response, "status"))) {
            return response;
        }
        if (whole(child(response, "error"), "code") == WRONG_LOGIN_CODE) {
            throw new IllegalStateException("Navidrome rejected the username or password.");
        }
        throw new IllegalStateException("Navidrome could not answer the request.");
    }

    public void testConnection(Integration integration) {
        call(integration, "ping", "");
    }

    public Overview getOverview(Integration integration) {
        Map<String, Object> scan = call(integration, "getScanStatus", "");
        return toOverview(text(scan, "serverVersion"), child(scan, "scanStatus"), children(child(call(integration, "getArtists", ""), "artists"), "index"));
    }

    public List<NowPlaying> getNowPlaying(Integration integration) {
        return children(child(call(integration, "getNowPlaying", ""), "nowPlaying"), "entry").stream()
                .map(entry -> new NowPlaying(text(entry, "title"), text(entry, "artist"), text(entry, "album"), text(entry, "username"), text(entry, "playerName"), whole(entry, "minutesAgo")))
                .toList();
    }

    public List<Album> getRecentAlbums(Integration integration) {
        return toAlbums(children(child(call(integration, "getAlbumList2", "&type=newest&size={size}", RECENT_ALBUMS), "albumList2"), "album"));
    }

    public List<Genre> getGenres(Integration integration) {
        return children(child(call(integration, "getGenres", ""), "genres"), "genre").stream()
                .map(genre -> new Genre(text(genre, "value"), whole(genre, "songCount"), whole(genre, "albumCount")))
                .sorted(Comparator.comparingLong(Genre::songs).reversed().thenComparing(Genre::name))
                .toList();
    }

    /** An album with several artists counts once for each of them, because the protocol has no total. */
    static Overview toOverview(String version, Map<String, Object> scan, List<Map<String, Object>> index) {
        List<Map<String, Object>> artists = index.stream().flatMap(letter -> children(letter, "artist").stream()).toList();
        return new Overview(version, whole(scan, "count"), artists.stream().mapToLong(artist -> whole(artist, "albumCount")).sum(), artists.size(), flag(scan, "scanning"), epochSeconds(text(scan, "lastScan")));
    }

    static List<Album> toAlbums(List<Map<String, Object>> albums) {
        return albums.stream()
                .map(album -> new Album(text(album, "name"), text(album, "artist"), album.get("year") instanceof Number year ? year.longValue() : null, whole(album, "songCount"), decimal(album, "duration"), epochSeconds(text(album, "created"))))
                .toList();
    }
}
