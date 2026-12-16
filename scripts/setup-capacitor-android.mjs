import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { generateWebAppIcons, generateAndroidAppIcons } from './generate-app-icons.mjs';

const rootDir = process.cwd();
const androidDir = path.join(rootDir, 'android');
const outDir = path.join(rootDir, 'out');
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
const stringsPath = path.join(androidDir, 'app', 'src', 'main', 'res', 'values', 'strings.xml');
const appGradlePath = path.join(androidDir, 'app', 'build.gradle');
const androidJavaPkgDir = path.join(androidDir, 'app', 'src', 'main', 'java', 'it', 'tessitoredicronache', 'app');
const pluginSourcePath = path.join(rootDir, 'scripts', 'android-plugins', 'NearbyConnectionsPlugin.java');
const exportPluginSourcePath = path.join(rootDir, 'scripts', 'android-plugins', 'DeviceExportPlugin.java');
const mtlsPluginSourcePath = path.join(rootDir, 'scripts', 'android-plugins', 'MtlsHttpPlugin.java');
const cloudflarePluginSourcePath = path.join(rootDir, 'scripts', 'android-plugins', 'CloudflareAuthPlugin.java');
const resXmlDir = path.join(androidDir, 'app', 'src', 'main', 'res', 'xml');

function run(cmd) {
  console.log(`⚙️  [Capacitor Setup] Esecuzione: ${cmd}`);
  execSync(cmd, { stdio: 'inherit', cwd: rootDir });
}

function ensureManifestPermissions() {
  if (!fs.existsSync(manifestPath)) {
    console.warn('⚠️ [Capacitor Setup] AndroidManifest.xml non trovato, salto patch permessi.');
    return;
  }

  let xml = fs.readFileSync(manifestPath, 'utf-8');
  const requiredPermissions = [
    '<uses-permission android:name="android.permission.INTERNET" />',
    '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
    '<uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />',
    '<uses-permission android:name="android.permission.CHANGE_WIFI_STATE" />',
    '<uses-permission android:name="android.permission.BLUETOOTH" android:maxSdkVersion="30" />',
    '<uses-permission android:name="android.permission.BLUETOOTH_ADMIN" android:maxSdkVersion="30" />',
    '<uses-permission android:name="android.permission.BLUETOOTH_SCAN" android:usesPermissionFlags="neverForLocation" />',
    '<uses-permission android:name="android.permission.BLUETOOTH_ADVERTISE" />',
    '<uses-permission android:name="android.permission.BLUETOOTH_CONNECT" />',
    '<uses-permission android:name="android.permission.NEARBY_WIFI_DEVICES" android:usesPermissionFlags="neverForLocation" />',
    '<uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
    '<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
    '<uses-permission android:name="android.permission.CAMERA" />',
    '<uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />',
    '<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
    '<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" android:maxSdkVersion="29" />',
    '<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />',
  ];

  const missingPermissions = requiredPermissions.filter((perm) => {
    const nameMatch = perm.match(/android:name="([^"]+)"/);
    return nameMatch && !xml.includes(`android:name="${nameMatch[1]}"`);
  });

  if (missingPermissions.length > 0) {
    xml = xml.replace(
      '<application',
      `${missingPermissions.map((p) => `    ${p}`).join('\n')}\n\n    <application`
    );
  }

  if (!xml.includes('android:hardwareAccelerated=')) {
    xml = xml.replace('<application', '<application\n        android:hardwareAccelerated="true"');
  }
  if (!xml.includes('android:usesCleartextTraffic=')) {
    xml = xml.replace('<application', '<application\n        android:usesCleartextTraffic="true"');
  }
  if (!xml.includes('android:networkSecurityConfig=')) {
    xml = xml.replace('<application', '<application\n        android:networkSecurityConfig="@xml/network_security_config"');
  }

  fs.writeFileSync(manifestPath, xml, 'utf-8');
  console.log('✅ [Capacitor Setup] Permessi (Camera, Bluetooth, Nearby Wi-Fi Direct, Network Security) aggiornati in AndroidManifest.xml.');
}

function ensureNetworkSecurityConfig() {
  if (!fs.existsSync(path.join(androidDir, 'app', 'src', 'main'))) return;
  fs.mkdirSync(resXmlDir, { recursive: true });
  const xmlPath = path.join(resXmlDir, 'network_security_config.xml');
  const content = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="true">
        <trust-anchors>
            <certificates src="system" />
            <certificates src="user" />
        </trust-anchors>
    </base-config>
</network-security-config>
`;
  fs.writeFileSync(xmlPath, content, 'utf-8');
  console.log('✅ [Capacitor Setup] network_security_config.xml configurato (LAN HTTP + certificati sistema/utente).');
}

function ensureStringsXml() {
  if (!fs.existsSync(stringsPath)) return;
  let xml = fs.readFileSync(stringsPath, 'utf-8');
  xml = xml.replace(/<string name="app_name">[^<]*<\/string>/g, '<string name="app_name">Tessitore di Cronache</string>');
  xml = xml.replace(
    /<string name="title_activity_main">[^<]*<\/string>/g,
    '<string name="title_activity_main">Tessitore di Cronache</string>'
  );
  fs.writeFileSync(stringsPath, xml, 'utf-8');
  console.log('✅ [Capacitor Setup] Nome app configurato in strings.xml.');
}

function ensureStylesXml() {
  const stylesPath = path.join(androidDir, 'app', 'src', 'main', 'res', 'values', 'styles.xml');
  if (!fs.existsSync(stylesPath)) return;
  let xml = fs.readFileSync(stylesPath, 'utf-8');
  if (!xml.includes('android:statusBarColor')) {
    xml = xml.replace(
      /<style name="AppTheme\.NoActionBar"[^>]*>/,
      `$&\n        <item name="android:statusBarColor">#000000</item>\n        <item name="android:navigationBarColor">#000000</item>\n        <item name="android:windowBackground">#000000</item>`
    );
  }
  fs.writeFileSync(stylesPath, xml, 'utf-8');
  console.log('✅ [Capacitor Setup] Barra di stato nera configurata in styles.xml.');
}

function ensureNearbyPluginFiles() {
  if (!fs.existsSync(pluginSourcePath)) {
    console.warn('⚠️ [Capacitor Setup] Template NearbyConnectionsPlugin.java non trovato.');
    return;
  }

  fs.mkdirSync(androidJavaPkgDir, { recursive: true });
  const targetPluginPath = path.join(androidJavaPkgDir, 'NearbyConnectionsPlugin.java');
  fs.copyFileSync(pluginSourcePath, targetPluginPath);
  if (fs.existsSync(exportPluginSourcePath)) {
    fs.copyFileSync(exportPluginSourcePath, path.join(androidJavaPkgDir, 'DeviceExportPlugin.java'));
  }
  if (fs.existsSync(mtlsPluginSourcePath)) {
    fs.copyFileSync(mtlsPluginSourcePath, path.join(androidJavaPkgDir, 'MtlsHttpPlugin.java'));
  }
  if (fs.existsSync(cloudflarePluginSourcePath)) {
    fs.copyFileSync(cloudflarePluginSourcePath, path.join(androidJavaPkgDir, 'CloudflareAuthPlugin.java'));
  }

  const mainActivityPath = path.join(androidJavaPkgDir, 'MainActivity.java');
  const desiredMainActivity = `package it.tessitoredicronache.app;

import android.graphics.Color;
import android.os.Bundle;
import android.security.KeyChain;
import android.view.View;
import android.view.Window;
import android.webkit.ClientCertRequest;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebViewClient;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.concurrent.Executors;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NearbyConnectionsPlugin.class);
        registerPlugin(DeviceExportPlugin.class);
        registerPlugin(MtlsHttpPlugin.class);
        registerPlugin(CloudflareAuthPlugin.class);
        super.onCreate(savedInstanceState);

        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setWebViewClient(new BridgeWebViewClient(getBridge()) {
                @Override
                public void onReceivedClientCertRequest(WebView view, final ClientCertRequest request) {
                    final String savedAlias = MtlsHttpPlugin.getSavedAlias(MainActivity.this);
                    if (savedAlias != null) {
                        Executors.newSingleThreadExecutor().execute(() -> {
                            try {
                                PrivateKey key = KeyChain.getPrivateKey(MainActivity.this, savedAlias);
                                X509Certificate[] chain = KeyChain.getCertificateChain(MainActivity.this, savedAlias);
                                if (key != null && chain != null && chain.length > 0) {
                                    request.proceed(key, chain);
                                    return;
                                }
                            } catch (Throwable ignored) {}
                            MainActivity.this.runOnUiThread(() -> promptClientCertSelection(request));
                        });
                        return;
                    }
                    promptClientCertSelection(request);
                }
            });
        }

        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);
        window.setStatusBarColor(Color.BLACK);
        window.setNavigationBarColor(Color.BLACK);

        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(false);
        }

        View contentView = findViewById(android.R.id.content);
        if (contentView != null) {
            contentView.setBackgroundColor(Color.BLACK);
            ViewCompat.setOnApplyWindowInsetsListener(contentView, (v, windowInsets) -> {
                Insets bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                v.setBackgroundColor(Color.BLACK);
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(contentView);
        }
    }

    private void promptClientCertSelection(final ClientCertRequest request) {
        KeyChain.choosePrivateKeyAlias(
            MainActivity.this,
            alias -> {
                if (alias == null) {
                    request.cancel();
                    return;
                }
                MtlsHttpPlugin.saveAlias(MainActivity.this, alias);
                Executors.newSingleThreadExecutor().execute(() -> {
                    try {
                        PrivateKey key = KeyChain.getPrivateKey(MainActivity.this, alias);
                        X509Certificate[] chain = KeyChain.getCertificateChain(MainActivity.this, alias);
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
`;
  fs.writeFileSync(mainActivityPath, desiredMainActivity, 'utf-8');
  console.log('✅ [Capacitor Setup] MainActivity.java configurata con NearbyConnections, DeviceExport e MtlsHttp (.p12 KeyChain).');
}

function ensureAppBuildGradleSigning() {
  if (!fs.existsSync(appGradlePath)) return;
  let gradle = fs.readFileSync(appGradlePath, 'utf-8');

  if (!gradle.includes('play-services-nearby')) {
    gradle = gradle.replace(
      /dependencies\s*\{/,
      `dependencies {\n    implementation 'com.google.android.gms:play-services-nearby:19.3.0'`
    );
  }

  const marker = '// TESSITORE_CI_ANDROID_CONFIG';

  if (gradle.includes(marker)) {
    fs.writeFileSync(appGradlePath, gradle, 'utf-8');
    console.log('ℹ️ [Capacitor Setup] Configurazione Gradle già applicata (Nearby verificato).');
    return;
  }

  const extraGradle = `
${marker}
android {
    defaultConfig {
        if (System.getenv("APP_VERSION_CODE")) {
            versionCode Integer.parseInt(System.getenv("APP_VERSION_CODE"))
        }
        if (System.getenv("APP_VERSION_NAME")) {
            versionName System.getenv("APP_VERSION_NAME")
        }
    }
    signingConfigs {
        release {
            def ksPath = System.getenv("ANDROID_KEYSTORE_PATH") ?: "release-keystore.jks"
            def ksFile = file(ksPath)
            if (ksFile.exists() && System.getenv("ANDROID_KEYSTORE_PASSWORD")) {
                storeFile ksFile
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        release {
            def ksPath = System.getenv("ANDROID_KEYSTORE_PATH") ?: "release-keystore.jks"
            if (file(ksPath).exists() && System.getenv("ANDROID_KEYSTORE_PASSWORD")) {
                signingConfig signingConfigs.release
            }
        }
    }
}
`;

  gradle = `${gradle.trimEnd()}\n${extraGradle}`;
  fs.writeFileSync(appGradlePath, gradle, 'utf-8');
  console.log('✅ [Capacitor Setup] Configurazione Gradle, Play Services Nearby e firma applicate.');
}

async function main() {
  if (!fs.existsSync(outDir)) {
    console.warn('⚠️ [Capacitor Setup] Cartella out/ non trovata. Esegui "npm run build:mobile" prima di generare l\'APK.');
  }

  if (!fs.existsSync(androidDir)) {
    console.log('🤖 [Capacitor Setup] Inizializzazione progetto nativo Android tramite Capacitor...');
    run('npx cap add android');
  } else {
    console.log('🤖 [Capacitor Setup] Progetto android/ già presente.');
  }

  ensureManifestPermissions();
  ensureNetworkSecurityConfig();
  ensureStringsXml();
  ensureStylesXml();
  ensureNearbyPluginFiles();
  ensureAppBuildGradleSigning();

  await generateWebAppIcons(rootDir, false);
  await generateAndroidAppIcons(rootDir);

  if (fs.existsSync(outDir)) {
    run('npx cap sync android');
    console.log('🎉 [Capacitor Setup] Sincronizzazione Capacitor Android completata!');
  } else {
    run('npx cap update android');
    console.log('🎉 [Capacitor Setup] Plugin Capacitor Android aggiornati (eseguire "npm run build:mobile && npx cap sync android" per copiare i file web).');
  }
}

main().catch((err) => {
  console.error('❌ [Capacitor Setup] Errore fatale:', err);
  process.exit(1);
});
