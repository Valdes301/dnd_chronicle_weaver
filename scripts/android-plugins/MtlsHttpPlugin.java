package it.tessitoredicronache.app;

import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.security.KeyChain;
import android.security.KeyChainAliasCallback;
import android.util.Log;
import android.webkit.CookieManager;
import android.webkit.WebSettings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import org.json.JSONTokener;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Socket;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.Principal;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.KeyManager;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLEngine;
import javax.net.ssl.TrustManager;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509ExtendedKeyManager;

@CapacitorPlugin(name = "MtlsHttp")
public class MtlsHttpPlugin extends Plugin {

    private static final String TAG = "MtlsHttpPlugin";
    public static final String PREFS_NAME = "tessitore_mtls_prefs";
    public static final String PREF_ALIAS_KEY = "mtls_cert_alias";

    private final ExecutorService executor = Executors.newCachedThreadPool();

    public static String getSavedAlias(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String alias = prefs.getString(PREF_ALIAS_KEY, null);
        return (alias != null && !alias.trim().isEmpty()) ? alias.trim() : null;
    }

    public static void saveAlias(Context context, String alias) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (alias == null || alias.trim().isEmpty()) {
            prefs.edit().remove(PREF_ALIAS_KEY).apply();
        } else {
            prefs.edit().putString(PREF_ALIAS_KEY, alias.trim()).apply();
        }
    }

    @PluginMethod
    public void getSelectedAlias(PluginCall call) {
        String alias = getSavedAlias(getContext());
        JSObject res = new JSObject();
        res.put("hasAlias", alias != null);
        res.put("alias", alias != null ? alias : JSONObject.NULL);
        call.resolve(res);
    }

    @PluginMethod
    public void clearSelectedAlias(PluginCall call) {
        saveAlias(getContext(), null);
        JSObject res = new JSObject();
        res.put("cleared", true);
        call.resolve(res);
    }

    @PluginMethod
    public void selectClientCertificate(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity Android non disponibile per selezionare il certificato.");
            return;
        }

        String rawHost = call.getString("host", null);
        Integer rawPort = call.getInt("port", -1);
        String host = null;
        int port = (rawPort != null && rawPort > 0) ? rawPort : -1;

        if (rawHost != null && !rawHost.trim().isEmpty()) {
            String trimmed = rawHost.trim();
            if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
                try {
                    Uri uri = Uri.parse(trimmed);
                    host = uri.getHost();
                    if (port <= 0 && uri.getPort() > 0) {
                        port = uri.getPort();
                    }
                } catch (Throwable ignored) {}
            } else {
                host = trimmed;
            }
        }

        String preselected = getSavedAlias(getContext());
        final String targetHost = host;
        final int targetPort = port;

        activity.runOnUiThread(() -> {
            try {
                KeyChain.choosePrivateKeyAlias(
                    activity,
                    new KeyChainAliasCallback() {
                        @Override
                        public void alias(String chosenAlias) {
                            JSObject out = new JSObject();
                            if (chosenAlias != null && !chosenAlias.trim().isEmpty()) {
                                saveAlias(getContext(), chosenAlias);
                                out.put("selected", true);
                                out.put("alias", chosenAlias.trim());
                            } else {
                                out.put("selected", false);
                                out.put("alias", JSONObject.NULL);
                            }
                            call.resolve(out);
                        }
                    },
                    null,
                    null,
                    targetHost,
                    targetPort,
                    preselected
                );
            } catch (Throwable t) {
                call.reject("Impossibile aprire il selettore certificati Android: " + t.getMessage());
            }
        });
    }

    @PluginMethod
    public void request(PluginCall call) {
        String urlStr = call.getString("url", "");
        String method = call.getString("method", "GET");
        JSObject headersObj = call.getObject("headers", new JSObject());
        Object bodyRaw = call.getData().opt("data");
        int timeoutMs = call.getInt("timeoutMs", 25000);

        if (urlStr == null || urlStr.trim().isEmpty()) {
            call.reject("URL mancante");
            return;
        }

        final Context appContext = getContext().getApplicationContext();
        final String savedAlias = getSavedAlias(appContext);

        executor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(urlStr.trim());
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod(method != null ? method.toUpperCase() : "GET");
                conn.setConnectTimeout(timeoutMs);
                conn.setReadTimeout(timeoutMs);
                conn.setInstanceFollowRedirects(true);

                if (conn instanceof HttpsURLConnection && savedAlias != null) {
                    SSLContext sslContext = buildMtlsSslContext(appContext, savedAlias);
                    ((HttpsURLConnection) conn).setSSLSocketFactory(sslContext.getSocketFactory());
                }

                String explicitCookie = null;
                boolean hasUserAgent = false;
                if (headersObj != null) {
                    Iterator<String> keys = headersObj.keys();
                    while (keys.hasNext()) {
                        String k = keys.next();
                        String v = headersObj.optString(k, null);
                        if (k != null && v != null) {
                            if ("cookie".equalsIgnoreCase(k)) {
                                explicitCookie = v;
                            } else {
                                if ("user-agent".equalsIgnoreCase(k) && !v.trim().isEmpty()) {
                                    hasUserAgent = true;
                                }
                                conn.setRequestProperty(k, v);
                            }
                        }
                    }
                }

                if (!hasUserAgent) {
                    try {
                        String webViewUa = WebSettings.getDefaultUserAgent(appContext);
                        if (webViewUa != null && !webViewUa.trim().isEmpty()) {
                            conn.setRequestProperty("User-Agent", webViewUa.trim());
                        }
                    } catch (Throwable ignored) {}
                }

                try {
                    CookieManager cm = CookieManager.getInstance();
                    String urlCookie = cm.getCookie(urlStr.trim());
                    String originCookie = null;
                    try {
                        Uri parsedUri = Uri.parse(urlStr.trim());
                        String scheme = parsedUri.getScheme();
                        String host = parsedUri.getHost();
                        int port = parsedUri.getPort();
                        if (scheme != null && host != null) {
                            String origin = port > 0 ? (scheme + "://" + host + ":" + port) : (scheme + "://" + host);
                            originCookie = cm.getCookie(origin);
                        }
                    } catch (Throwable ignored) {}

                    String mergedCookie = mergeCookiesDeduplicated(explicitCookie, originCookie, urlCookie);
                    if (mergedCookie != null && !mergedCookie.isEmpty()) {
                        conn.setRequestProperty("Cookie", mergedCookie);
                    }
                } catch (Throwable ignored) {
                    String fallbackCookie = mergeCookiesDeduplicated(explicitCookie);
                    if (fallbackCookie != null && !fallbackCookie.isEmpty()) {
                        conn.setRequestProperty("Cookie", fallbackCookie);
                    }
                }

                if (bodyRaw != null && bodyRaw != JSONObject.NULL) {
                    String upper = conn.getRequestMethod();
                    if ("POST".equals(upper) || "PUT".equals(upper) || "PATCH".equals(upper) || "DELETE".equals(upper)) {
                        conn.setDoOutput(true);
                        String bodyStr = (bodyRaw instanceof String) ? (String) bodyRaw : bodyRaw.toString();
                        byte[] payload = bodyStr.getBytes(StandardCharsets.UTF_8);
                        if (conn.getRequestProperty("Content-Type") == null) {
                            conn.setRequestProperty("Content-Type", "application/json");
                        }
                        try (OutputStream os = conn.getOutputStream()) {
                            os.write(payload);
                            os.flush();
                        }
                    }
                }

                int status = conn.getResponseCode();
                InputStream stream = (status >= 200 && status < 400)
                    ? conn.getInputStream()
                    : conn.getErrorStream();

                String rawResponse = "";
                if (stream != null) {
                    try (BufferedReader reader = new BufferedReader(new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                        StringBuilder sb = new StringBuilder();
                        char[] buf = new char[4096];
                        int n;
                        while ((n = reader.read(buf)) != -1) {
                            sb.append(buf, 0, n);
                        }
                        rawResponse = sb.toString();
                    }
                }

                JSObject res = new JSObject();
                res.put("status", status);
                res.put("finalUrl", conn.getURL() != null ? conn.getURL().toString() : urlStr.trim());

                JSObject resHeaders = new JSObject();
                CookieManager cm = null;
                try {
                    cm = CookieManager.getInstance();
                } catch (Throwable ignored) {}
                String cookieTargetUrl = conn.getURL() != null ? conn.getURL().toString() : urlStr.trim();

                for (Map.Entry<String, List<String>> entry : conn.getHeaderFields().entrySet()) {
                    if (entry.getKey() != null && entry.getValue() != null && !entry.getValue().isEmpty()) {
                        resHeaders.put(entry.getKey(), entry.getValue().get(0));
                        if (cm != null && "set-cookie".equalsIgnoreCase(entry.getKey())) {
                            for (String sc : entry.getValue()) {
                                try {
                                    cm.setCookie(cookieTargetUrl, sc);
                                } catch (Throwable ignored) {}
                            }
                        }
                    }
                }
                if (cm != null) {
                    try {
                        cm.flush();
                    } catch (Throwable ignored) {}
                }
                res.put("headers", resHeaders);

                Object parsedData = parseResponseData(rawResponse);
                res.put("data", parsedData);
                call.resolve(res);
            } catch (Exception e) {
                Log.e(TAG, "Errore richiesta mTLS verso " + urlStr, e);
                call.reject("Errore connessione HTTPS/mTLS: " + (e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName()));
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }
        });
    }

    private static String mergeCookiesDeduplicated(String... cookieHeaders) {
        LinkedHashMap<String, String> map = new LinkedHashMap<>();
        if (cookieHeaders != null) {
            for (String header : cookieHeaders) {
                if (header == null || header.trim().isEmpty()) continue;
                String[] parts = header.split(";");
                for (String part : parts) {
                    String trimmed = part.trim();
                    int eq = trimmed.indexOf('=');
                    if (eq <= 0) continue;
                    String key = trimmed.substring(0, eq).trim();
                    String val = trimmed.substring(eq + 1).trim();
                    if (!key.isEmpty() && !val.isEmpty()) {
                        map.put(key, val);
                    }
                }
            }
        }
        if (map.isEmpty()) return null;
        StringBuilder sb = new StringBuilder();
        for (Map.Entry<String, String> entry : map.entrySet()) {
            if (sb.length() > 0) sb.append("; ");
            sb.append(entry.getKey()).append("=").append(entry.getValue());
        }
        return sb.toString();
    }

    private Object parseResponseData(String raw) {
        if (raw == null || raw.trim().isEmpty()) {
            return JSONObject.NULL;
        }
        String trimmed = raw.trim();
        try {
            Object tok = new JSONTokener(trimmed).nextValue();
            if (tok instanceof JSONObject) {
                return JSObject.fromJSONObject((JSONObject) tok);
            }
            if (tok instanceof JSONArray) {
                return new JSArray(trimmed);
            }
        } catch (JSONException ignored) {}
        return raw;
    }

    private SSLContext buildMtlsSslContext(final Context context, final String alias) throws Exception {
        final PrivateKey privateKey = KeyChain.getPrivateKey(context, alias);
        final X509Certificate[] certChain = KeyChain.getCertificateChain(context, alias);
        if (privateKey == null || certChain == null || certChain.length == 0) {
            throw new IllegalStateException("Certificato mTLS '" + alias + "' non accessibile o rimosso dal dispositivo.");
        }

        X509ExtendedKeyManager keyManager = new X509ExtendedKeyManager() {
            @Override
            public String[] getClientAliases(String keyType, Principal[] issuers) {
                return new String[] { alias };
            }

            @Override
            public String chooseClientAlias(String[] keyType, Principal[] issuers, Socket socket) {
                return alias;
            }

            @Override
            public String chooseEngineClientAlias(String[] keyType, Principal[] issuers, SSLEngine engine) {
                return alias;
            }

            @Override
            public String[] getServerAliases(String keyType, Principal[] issuers) {
                return null;
            }

            @Override
            public String chooseServerAlias(String keyType, Principal[] issuers, Socket socket) {
                return null;
            }

            public String chooseEngineServerAlias(String[] keyType, Principal[] issuers, SSLEngine engine) {
                return null;
            }

            @Override
            public X509Certificate[] getCertificateChain(String requestedAlias) {
                return alias.equals(requestedAlias) ? certChain : null;
            }

            @Override
            public PrivateKey getPrivateKey(String requestedAlias) {
                return alias.equals(requestedAlias) ? privateKey : null;
            }
        };

        TrustManagerFactory tmf = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        tmf.init((KeyStore) null);
        TrustManager[] trustManagers = tmf.getTrustManagers();

        SSLContext sslContext = SSLContext.getInstance("TLS");
        sslContext.init(new KeyManager[] { keyManager }, trustManagers, null);
        return sslContext;
    }
}
