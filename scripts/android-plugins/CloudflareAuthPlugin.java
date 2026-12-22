package it.tessitoredicronache.app;

import android.app.Activity;
import android.app.Dialog;
import android.graphics.Color;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.security.KeyChain;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.ClientCertRequest;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONObject;

import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "CloudflareAuth")
public class CloudflareAuthPlugin extends Plugin {

    private static String extractCfAuthorization(String cookieHeader) {
        if (cookieHeader == null || cookieHeader.trim().isEmpty()) {
            return null;
        }
        String lastValid = null;
        String[] parts = cookieHeader.split(";");
        for (String part : parts) {
            String trimmed = part.trim();
            if (trimmed.startsWith("CF_Authorization=")) {
                String val = trimmed.substring("CF_Authorization=".length()).trim();
                if (!val.isEmpty()) {
                    lastValid = val;
                }
            }
        }
        return lastValid;
    }

    private static boolean isCloudflareChallengeUrl(String url) {
        if (url == null) return true;
        String low = url.toLowerCase();
        return low.contains("/cdn-cgi/access") || low.contains("cloudflareaccess.com");
    }

    private static boolean isPrivateLanHost(String host) {
        if (host == null || host.trim().isEmpty()) return false;
        String h = host.trim().toLowerCase();
        return h.equals("localhost")
            || h.equals("127.0.0.1")
            || h.equals("::1")
            || h.equals("[::1]")
            || h.endsWith(".local")
            || h.matches("^192\\.168\\.\\d{1,3}\\.\\d{1,3}$")
            || h.matches("^10\\.\\d{1,3}\\.\\d{1,3}\\.\\d{1,3}$")
            || h.matches("^172\\.(1[6-9]|2\\d|3[01])\\.\\d{1,3}\\.\\d{1,3}$");
    }

    private static String resolveTargetOrigin(String rawUrl) {
        try {
            Uri uri = Uri.parse(rawUrl);
            String scheme = uri.getScheme() != null ? uri.getScheme() : "https";
            String host = uri.getHost();
            if (host == null || host.isEmpty()) return rawUrl;
            int port = uri.getPort();
            return port > 0 ? (scheme + "://" + host + ":" + port) : (scheme + "://" + host);
        } catch (Throwable t) {
            return rawUrl;
        }
    }

    @PluginMethod
    public void getCookies(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || url.trim().isEmpty()) {
            call.reject("URL mancante");
            return;
        }
        CookieManager cm = CookieManager.getInstance();
        String cookieHeader = cm.getCookie(url.trim());
        String cfAuth = extractCfAuthorization(cookieHeader);
        JSObject res = new JSObject();
        res.put("cookieHeader", cookieHeader != null ? cookieHeader : "");
        res.put("cfAuthorization", cfAuth != null ? cfAuth : JSONObject.NULL);
        res.put("hasCfAuthorization", cfAuth != null);
        call.resolve(res);
    }

    private static void expireCloudflareCookies(CookieManager cm, String origin, String fullUrl) {
        if (cm == null) return;
        String[] cookieNames = new String[] { "CF_Authorization", "CF_AppSession" };
        for (String name : cookieNames) {
            if (origin != null && !origin.isEmpty()) {
                cm.setCookie(origin, name + "=; Path=/; Max-Age=0");
                try {
                    String host = Uri.parse(origin).getHost();
                    if (host != null && !host.isEmpty()) {
                        cm.setCookie(origin, name + "=; Domain=" + host + "; Path=/; Max-Age=0");
                        String[] segments = host.split("\\.");
                        if (segments.length >= 3) {
                            String parentDomain = "." + host.substring(host.indexOf('.') + 1);
                            cm.setCookie(origin, name + "=; Domain=" + parentDomain + "; Path=/; Max-Age=0");
                        }
                    }
                } catch (Throwable ignored) {}
            }
            if (fullUrl != null && !fullUrl.isEmpty() && !fullUrl.equals(origin)) {
                cm.setCookie(fullUrl, name + "=; Path=/; Max-Age=0");
            }
        }
    }

    @PluginMethod
    public void clearCookies(PluginCall call) {
        String url = call.getString("url", "");
        CookieManager cm = CookieManager.getInstance();
        if (url != null && !url.trim().isEmpty()) {
            String trimmed = url.trim();
            String origin = resolveTargetOrigin(trimmed);
            expireCloudflareCookies(cm, origin, trimmed);
        }
        cm.removeSessionCookies(null);
        cm.flush();
        JSObject res = new JSObject();
        res.put("cleared", true);
        call.resolve(res);
    }

    @PluginMethod
    public void authenticate(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity Android non disponibile per aprire il login Cloudflare.");
            return;
        }

        String rawUrl = call.getString("url", "");
        if (rawUrl == null || !rawUrl.trim().toLowerCase().startsWith("https://")) {
            call.reject("Cloudflare Access OTP richiede un indirizzo pubblico HTTPS valido (es. https://dominio.it).");
            return;
        }

        final String startUrl = rawUrl.trim();
        final String targetOrigin = resolveTargetOrigin(startUrl);
        final boolean forceReauth = Boolean.TRUE.equals(call.getBoolean("forceReauth", false));
        final String targetHost;
        try {
            targetHost = Uri.parse(startUrl).getHost();
        } catch (Throwable t) {
            call.reject("URL non valido.");
            return;
        }
        if (isPrivateLanHost(targetHost)) {
            call.reject("Cloudflare Access OTP non può aprirsi su un indirizzo locale (" + targetHost + "). Usa l'URL pubblico HTTPS.");
            return;
        }

        activity.runOnUiThread(() -> {
            final AtomicBoolean settled = new AtomicBoolean(false);
            final Handler handler = new Handler(Looper.getMainLooper());
            final Dialog dialog = new Dialog(activity, android.R.style.Theme_Black_NoTitleBar_Fullscreen);
            dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);

            LinearLayout root = new LinearLayout(activity);
            root.setOrientation(LinearLayout.VERTICAL);
            root.setBackgroundColor(Color.parseColor("#0c0a09"));

            LinearLayout toolbar = new LinearLayout(activity);
            toolbar.setOrientation(LinearLayout.HORIZONTAL);
            toolbar.setGravity(Gravity.CENTER_VERTICAL);
            toolbar.setBackgroundColor(Color.parseColor("#1c1917"));
            int pad = (int) (10 * activity.getResources().getDisplayMetrics().density);
            toolbar.setPadding(pad, pad, pad, pad);

            LinearLayout titleCol = new LinearLayout(activity);
            titleCol.setOrientation(LinearLayout.VERTICAL);
            LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(
                0,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                1f
            );
            titleCol.setLayoutParams(titleParams);

            TextView titleView = new TextView(activity);
            titleView.setText("Accesso Cloudflare OTP");
            titleView.setTextColor(Color.parseColor("#fde68a"));
            titleView.setTextSize(15f);

            TextView urlView = new TextView(activity);
            urlView.setText(targetHost != null ? targetHost : startUrl);
            urlView.setTextColor(Color.parseColor("#a8a29e"));
            urlView.setTextSize(11f);
            urlView.setSingleLine(true);

            titleCol.addView(titleView);
            titleCol.addView(urlView);

            final WebView webView = new WebView(activity);

            Button reloadBtn = new Button(activity);
            reloadBtn.setText("Ricarica");
            reloadBtn.setTextSize(12f);
            reloadBtn.setAllCaps(false);
            reloadBtn.setOnClickListener(v -> {
                webView.clearCache(true);
                webView.loadUrl(startUrl);
            });

            Button doneBtn = new Button(activity);
            doneBtn.setText("Fatto");
            doneBtn.setTextSize(12f);
            doneBtn.setAllCaps(false);

            Button closeBtn = new Button(activity);
            closeBtn.setText("Chiudi");
            closeBtn.setTextSize(12f);
            closeBtn.setAllCaps(false);

            toolbar.addView(titleCol);
            toolbar.addView(reloadBtn);
            toolbar.addView(doneBtn);
            toolbar.addView(closeBtn);

            TextView warnView = new TextView(activity);
            warnView.setVisibility(View.GONE);
            warnView.setBackgroundColor(Color.parseColor("#7f1d1d"));
            warnView.setTextColor(Color.parseColor("#fecaca"));
            warnView.setTextSize(12f);
            int wPad = (int) (10 * activity.getResources().getDisplayMetrics().density);
            warnView.setPadding(wPad, wPad / 2, wPad, wPad / 2);

            ProgressBar progressBar = new ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal);
            progressBar.setMax(100);
            progressBar.setLayoutParams(new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                (int) (3 * activity.getResources().getDisplayMetrics().density)
            ));

            LinearLayout.LayoutParams webParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
            );
            webView.setLayoutParams(webParams);

            root.addView(toolbar);
            root.addView(warnView);
            root.addView(progressBar);
            root.addView(webView);
            dialog.setContentView(root);

            CookieManager cm = CookieManager.getInstance();
            cm.setAcceptCookie(true);
            cm.setAcceptThirdPartyCookies(webView, true);

            final String initialCfAuth = extractCfAuthorization(cm.getCookie(targetOrigin));
            final AtomicBoolean sawChallengePage = new AtomicBoolean(false);

            if (forceReauth) {
                try {
                    expireCloudflareCookies(cm, targetOrigin, startUrl);
                    cm.removeSessionCookies(null);
                    cm.flush();
                } catch (Throwable ignored) {}
            }

            WebSettings settings = webView.getSettings();
            settings.setJavaScriptEnabled(true);
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
            settings.setLoadWithOverviewMode(true);
            settings.setUseWideViewPort(true);
            settings.setSupportMultipleWindows(false);
            try {
                webView.clearCache(true);
                webView.clearHistory();
            } catch (Throwable ignored) {}

            final Runnable finishSuccess = () -> {
                String cookieHeader = cm.getCookie(targetOrigin);
                if (cookieHeader == null || cookieHeader.trim().isEmpty()) {
                    cookieHeader = cm.getCookie(startUrl);
                }
                String cfAuth = extractCfAuthorization(cookieHeader);
                if (cfAuth == null || cfAuth.isEmpty()) {
                    return;
                }
                if (!settled.compareAndSet(false, true)) {
                    return;
                }
                cm.flush();
                handler.removeCallbacksAndMessages(null);
                try {
                    webView.stopLoading();
                    webView.destroy();
                } catch (Throwable ignored) {}
                if (dialog.isShowing()) {
                    dialog.dismiss();
                }
                JSObject out = new JSObject();
                out.put("authenticated", true);
                out.put("cfAuthorization", cfAuth);
                out.put("cookieHeader", cookieHeader != null ? cookieHeader : ("CF_Authorization=" + cfAuth));
                out.put("url", targetOrigin);
                call.resolve(out);
            };

            final Runnable cancelFlow = () -> {
                if (!settled.compareAndSet(false, true)) {
                    return;
                }
                handler.removeCallbacksAndMessages(null);
                try {
                    webView.stopLoading();
                    webView.destroy();
                } catch (Throwable ignored) {}
                if (dialog.isShowing()) {
                    dialog.dismiss();
                }
                JSObject out = new JSObject();
                out.put("authenticated", false);
                out.put("cancelled", true);
                call.resolve(out);
            };

            doneBtn.setOnClickListener(v -> {
                cm.flush();
                String cookieHeader = cm.getCookie(targetOrigin);
                if (cookieHeader == null || extractCfAuthorization(cookieHeader) == null) {
                    cookieHeader = cm.getCookie(startUrl);
                }
                String cfAuth = extractCfAuthorization(cookieHeader);
                if (cfAuth != null && !cfAuth.isEmpty()) {
                    finishSuccess.run();
                } else {
                    titleView.setText("Completa prima il codice OTP");
                }
            });

            closeBtn.setOnClickListener(v -> cancelFlow.run());
            dialog.setOnCancelListener(d -> cancelFlow.run());

            webView.setWebChromeClient(new WebChromeClient() {
                @Override
                public void onProgressChanged(WebView view, int newProgress) {
                    progressBar.setProgress(newProgress);
                    progressBar.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
                }
            });

            webView.setWebViewClient(new WebViewClient() {
                private void updateUrlBanner(String url) {
                    if (url == null || url.trim().isEmpty()) return;
                    try {
                        Uri u = Uri.parse(url);
                        String h = u.getHost();
                        String p = u.getPath() != null ? u.getPath() : "";
                        urlView.setText((h != null ? h : url) + p);
                        if (isPrivateLanHost(h)) {
                            warnView.setText("Attenzione: il server ha reindirizzato all'indirizzo locale " + h + ". Verifica che il Tunnel Cloudflare punti alla porta dell'app (:3000) e non a OpenMediaVault (:80).");
                            warnView.setVisibility(View.VISIBLE);
                        } else {
                            warnView.setVisibility(View.GONE);
                        }
                    } catch (Throwable ignored) {}
                }

                @Override
                public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                    if (request != null && request.getUrl() != null) {
                        String reqUrl = request.getUrl().toString();
                        updateUrlBanner(reqUrl);
                        if (isCloudflareChallengeUrl(reqUrl)) {
                            sawChallengePage.set(true);
                        }
                    }
                    return false;
                }

                @Override
                public void onPageFinished(WebView view, String currentUrl) {
                    super.onPageFinished(view, currentUrl);
                    updateUrlBanner(currentUrl);
                    cm.flush();
                    if (isCloudflareChallengeUrl(currentUrl)) {
                        sawChallengePage.set(true);
                        return;
                    }
                    String currentHost = null;
                    try {
                        currentHost = Uri.parse(currentUrl).getHost();
                    } catch (Throwable ignored) {}

                    if (isPrivateLanHost(currentHost)) {
                        return;
                    }

                    boolean backOnTargetHost = targetHost != null && targetHost.equalsIgnoreCase(currentHost);
                    if (backOnTargetHost) {
                        String cookieHeader = cm.getCookie(targetOrigin);
                        if (cookieHeader == null || extractCfAuthorization(cookieHeader) == null) {
                            cookieHeader = cm.getCookie(startUrl);
                        }
                        String cfAuth = extractCfAuthorization(cookieHeader);
                        boolean freshEnough = !forceReauth || initialCfAuth == null || sawChallengePage.get() || (cfAuth != null && !cfAuth.equals(initialCfAuth));
                        if (cfAuth != null && freshEnough) {
                            finishSuccess.run();
                        }
                    }
                }

                @Override
                public void onReceivedClientCertRequest(WebView view, ClientCertRequest request) {
                    final String savedAlias = MtlsHttpPlugin.getSavedAlias(activity);
                    if (savedAlias != null) {
                        Executors.newSingleThreadExecutor().execute(() -> {
                            try {
                                PrivateKey key = KeyChain.getPrivateKey(activity, savedAlias);
                                X509Certificate[] chain = KeyChain.getCertificateChain(activity, savedAlias);
                                if (key != null && chain != null && chain.length > 0) {
                                    request.proceed(key, chain);
                                    return;
                                }
                            } catch (Throwable ignored) {}
                            activity.runOnUiThread(() -> promptCert(activity, request));
                        });
                        return;
                    }
                    promptCert(activity, request);
                }
            });

            final Runnable pollCookie = new Runnable() {
                @Override
                public void run() {
                    if (settled.get()) return;
                    String cur = webView.getUrl();
                    if (isCloudflareChallengeUrl(cur)) {
                        sawChallengePage.set(true);
                    }
                    String curHost = null;
                    try {
                        if (cur != null) curHost = Uri.parse(cur).getHost();
                    } catch (Throwable ignored) {}
                    if (targetHost != null && targetHost.equalsIgnoreCase(curHost) && !isCloudflareChallengeUrl(cur)) {
                        String cookieHeader = cm.getCookie(targetOrigin);
                        if (cookieHeader == null || extractCfAuthorization(cookieHeader) == null) {
                            cookieHeader = cm.getCookie(startUrl);
                        }
                        String cfAuth = extractCfAuthorization(cookieHeader);
                        boolean freshEnough = !forceReauth || initialCfAuth == null || sawChallengePage.get() || (cfAuth != null && !cfAuth.equals(initialCfAuth));
                        if (cfAuth != null && freshEnough) {
                            finishSuccess.run();
                            return;
                        }
                    }
                    handler.postDelayed(this, 1000);
                }
            };
            handler.postDelayed(pollCookie, 1200);

            dialog.show();
            webView.loadUrl(startUrl);
        });
    }

    private void promptCert(Activity activity, ClientCertRequest request) {
        KeyChain.choosePrivateKeyAlias(
            activity,
            alias -> {
                if (alias == null) {
                    request.cancel();
                    return;
                }
                MtlsHttpPlugin.saveAlias(activity, alias);
                Executors.newSingleThreadExecutor().execute(() -> {
                    try {
                        PrivateKey key = KeyChain.getPrivateKey(activity, alias);
                        X509Certificate[] chain = KeyChain.getCertificateChain(activity, alias);
                        if (key != null && chain != null && chain.length > 0) {
                            request.proceed(key, chain);
                        } else {
                            request.cancel();
                        }
                    } catch (Throwable t) {
                        request.cancel();
                    }
                });
            },
            request.getKeyTypes(),
            request.getPrincipals(),
            request.getHost(),
            request.getPort(),
            null
        );
    }
}
