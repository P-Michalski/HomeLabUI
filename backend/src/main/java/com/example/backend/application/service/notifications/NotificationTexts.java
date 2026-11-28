package com.example.backend.application.service.notifications;

import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * The fixed words of problem notifications in every language of the app. Problem titles themselves come from the
 * services and are not translated; only the frame around them and the reasons an integration cannot be read are.
 */
public record NotificationTexts(
        String newProblem, String newProblems, String resolved, String resolvedProblems, String andMore,
        String testTitle, String testBody,
        String auth, String forbidden, String unreachable, String notFound, String serverError, String badResponse,
        String unknown) {

    /** Language codes the notifications can be written in; the first one is used when nothing else fits. */
    public static final List<String> LANGUAGES = List.of("en", "pl", "de", "fr", "es", "it", "pt");

    private static final Map<String, NotificationTexts> TEXTS = Map.of(
            "en", new NotificationTexts("New problem: ", "New problems: ", "Resolved: ", "Resolved problems: ", "…and %d more",
                    "HomeLabUI: test notification", "This channel works. New problems from your integrations will show up here.",
                    "the key or password was rejected", "not allowed to read the data", "not answering",
                    "the API address was not found", "the service reported an error", "the answer could not be read",
                    "cannot be checked"),
            "pl", new NotificationTexts("Nowy problem: ", "Nowe problemy: ", "Rozwiązane: ", "Rozwiązane problemy: ", "…i jeszcze %d",
                    "HomeLabUI: test powiadomienia", "Ten kanał działa. Tu pojawią się nowe problemy z integracji.",
                    "odrzucono klucz lub hasło", "brak uprawnień do odczytu", "brak odpowiedzi",
                    "nie znaleziono adresu API", "błąd po stronie usługi", "nieczytelna odpowiedź",
                    "nie można sprawdzić"),
            "de", new NotificationTexts("Neues Problem: ", "Neue Probleme: ", "Behoben: ", "Behobene Probleme: ", "…und %d weitere",
                    "HomeLabUI: Testbenachrichtigung", "Dieser Kanal funktioniert. Neue Probleme deiner Integrationen erscheinen hier.",
                    "Schlüssel oder Passwort wurde abgelehnt", "keine Berechtigung zum Lesen der Daten", "antwortet nicht",
                    "die API-Adresse wurde nicht gefunden", "der Dienst meldet einen Fehler", "die Antwort ist nicht lesbar",
                    "kann nicht geprüft werden"),
            "fr", new NotificationTexts("Nouveau problème : ", "Nouveaux problèmes : ", "Résolu : ", "Problèmes résolus : ", "…et %d de plus",
                    "HomeLabUI : notification de test", "Ce canal fonctionne. Les nouveaux problèmes de vos intégrations apparaîtront ici.",
                    "la clé ou le mot de passe a été refusé", "pas le droit de lire les données", "ne répond pas",
                    "l’adresse de l’API est introuvable", "le service signale une erreur", "la réponse est illisible",
                    "impossible à vérifier"),
            "es", new NotificationTexts("Nuevo problema: ", "Nuevos problemas: ", "Resuelto: ", "Problemas resueltos: ", "…y %d más",
                    "HomeLabUI: notificación de prueba", "Este canal funciona. Aquí aparecerán los nuevos problemas de tus integraciones.",
                    "se rechazó la clave o la contraseña", "sin permiso para leer los datos", "no responde",
                    "no se encontró la dirección de la API", "el servicio informó de un error", "la respuesta no se puede leer",
                    "no se puede comprobar"),
            "it", new NotificationTexts("Nuovo problema: ", "Nuovi problemi: ", "Risolto: ", "Problemi risolti: ", "…e altri %d",
                    "HomeLabUI: notifica di prova", "Questo canale funziona. Qui compariranno i nuovi problemi delle integrazioni.",
                    "chiave o password rifiutata", "nessun permesso per leggere i dati", "non risponde",
                    "indirizzo API non trovato", "il servizio ha segnalato un errore", "risposta non leggibile",
                    "impossibile verificare"),
            "pt", new NotificationTexts("Novo problema: ", "Novos problemas: ", "Resolvido: ", "Problemas resolvidos: ", "…e mais %d",
                    "HomeLabUI: notificação de teste", "Este canal funciona. Os novos problemas das suas integrações aparecerão aqui.",
                    "a chave ou a palavra-passe foi rejeitada", "sem permissão para ler os dados", "não responde",
                    "o endereço da API não foi encontrado", "o serviço comunicou um erro", "a resposta não pode ser lida",
                    "não é possível verificar"));

    /** The texts for a language code or a locale such as "de-DE"; English for anything else. */
    public static NotificationTexts of(String language) {
        String code = code(language);
        return TEXTS.get(code == null ? "en" : code);
    }

    /** The supported language of a code or locale, or null. */
    public static String code(String language) {
        if (language == null || language.isBlank()) return null;
        String code = language.trim().toLowerCase(Locale.ROOT).split("[-_]")[0];
        return TEXTS.containsKey(code) ? code : null;
    }

    /** Why an unreachable integration could not be read, from the reason code in its problem title. */
    public String reason(String code) {
        return switch (code) {
            case "AUTH" -> auth;
            case "FORBIDDEN" -> forbidden;
            case "UNREACHABLE" -> unreachable;
            case "NOT_FOUND" -> notFound;
            case "SERVER_ERROR" -> serverError;
            case "BAD_RESPONSE" -> badResponse;
            default -> unknown;
        };
    }
}
