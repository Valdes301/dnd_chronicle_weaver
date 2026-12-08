package it.tessitoredicronache.app;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.Locale;

@CapacitorPlugin(name = "DeviceExport")
public class DeviceExportPlugin extends Plugin {

    private static final String CHANNEL_ID = "tessitore_pdf_exports";
    private static final String DEFAULT_SUBFOLDER = "TessitoreDiCronache";

    private String sanitizeFilename(String raw) {
        if (raw == null || raw.trim().isEmpty()) {
            return "documento_" + System.currentTimeMillis() + ".pdf";
        }
        String leaf = raw.trim().replaceAll("^.*[/\\\\]", "");
        String cleaned = leaf.replaceAll("[^a-zA-Z0-9._\\-() ]+", "_").trim();
        if (cleaned.isEmpty() || ".".equals(cleaned) || "..".equals(cleaned)) {
            return "documento_" + System.currentTimeMillis() + ".pdf";
        }
        return cleaned;
    }

    private String sanitizeSubfolder(String raw) {
        if (raw == null || raw.trim().isEmpty()) {
            return DEFAULT_SUBFOLDER;
        }
        String cleaned = raw.trim().replaceAll("[^a-zA-Z0-9._\\-]+", "_").trim();
        return cleaned.isEmpty() ? DEFAULT_SUBFOLDER : cleaned;
    }

    private void ensureNotificationChannel(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = context.getSystemService(NotificationManager.class);
            if (manager != null && manager.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Esportazioni PDF e Documenti",
                    NotificationManager.IMPORTANCE_DEFAULT
                );
                channel.setDescription("Notifica posizione dei file PDF e allegati salvati sul dispositivo");
                manager.createNotificationChannel(channel);
            }
        }
    }

    private boolean postSavedNotification(Context context, String filename, String displayPath, Uri fileUri, String mimeType) {
        try {
            if (Build.VERSION.SDK_INT >= 33) {
                int perm = ContextCompat.checkSelfPermission(context, "android.permission.POST_NOTIFICATIONS");
                if (perm != PackageManager.PERMISSION_GRANTED) {
                    return false;
                }
            }
            ensureNotificationChannel(context);

            NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_download_done)
                .setContentTitle("PDF salvato: " + filename)
                .setContentText("Posizione: " + displayPath)
                .setStyle(new NotificationCompat.BigTextStyle().bigText("File salvato in:\n" + displayPath))
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT);

            if (fileUri != null) {
                Intent viewIntent = new Intent(Intent.ACTION_VIEW);
                viewIntent.setDataAndType(fileUri, mimeType);
                viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);

                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    flags |= PendingIntent.FLAG_IMMUTABLE;
                }
                PendingIntent pendingIntent = PendingIntent.getActivity(
                    context,
                    (int) (System.currentTimeMillis() & 0xFFFFFF),
                    Intent.createChooser(viewIntent, "Apri " + filename),
                    flags
                );
                builder.setContentIntent(pendingIntent);
            }

            NotificationManagerCompat.from(context).notify((int) (System.currentTimeMillis() & 0x7FFFFFFF), builder.build());
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    @PluginMethod
    public void saveFile(PluginCall call) {
        String rawFilename = call.getString("filename", "documento.pdf");
        String mimeType = call.getString("mimeType", "application/pdf");
        String base64Data = call.getString("base64Data", "");
        String rawSubfolder = call.getString("subfolder", DEFAULT_SUBFOLDER);

        if (base64Data == null || base64Data.trim().isEmpty()) {
            call.reject("Contenuto file mancante");
            return;
        }

        String cleanBase64 = base64Data.replaceFirst("^data:[^;]+;base64,", "").trim();
        byte[] bytes;
        try {
            bytes = Base64.decode(cleanBase64, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            call.reject("Dati base64 non validi: " + e.getMessage());
            return;
        }

        String filename = sanitizeFilename(rawFilename);
        String subfolder = sanitizeSubfolder(rawSubfolder);
        Context context = getContext();

        try {
            Uri savedUri = null;
            String displayPath;
            String folderPath;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = context.getContentResolver();
                String relativePath = Environment.DIRECTORY_DOWNLOADS + "/" + subfolder;
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
                values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
                values.put(MediaStore.Downloads.RELATIVE_PATH, relativePath);
                values.put(MediaStore.Downloads.IS_PENDING, 1);

                savedUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (savedUri == null) {
                    call.reject("Impossibile creare il file nella cartella Download");
                    return;
                }

                try (OutputStream out = resolver.openOutputStream(savedUri)) {
                    if (out == null) {
                        throw new Exception("Stream di scrittura non disponibile");
                    }
                    out.write(bytes);
                    out.flush();
                } catch (Exception writeErr) {
                    try {
                        resolver.delete(savedUri, null, null);
                    } catch (Throwable ignored) {}
                    throw writeErr;
                }

                ContentValues completedValues = new ContentValues();
                completedValues.put(MediaStore.Downloads.IS_PENDING, 0);
                resolver.update(savedUri, completedValues, null, null);

                folderPath = "Download/" + subfolder;
                displayPath = folderPath + "/" + filename;
            } else {
                boolean hasLegacyWritePerm =
                    ContextCompat.checkSelfPermission(context, Manifest.permission.WRITE_EXTERNAL_STORAGE)
                        == PackageManager.PERMISSION_GRANTED;

                File baseDir = hasLegacyWritePerm
                    ? Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                    : context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);

                if (baseDir == null) {
                    baseDir = context.getFilesDir();
                }

                File targetDir = new File(baseDir, subfolder);
                if (!targetDir.exists() && !targetDir.mkdirs()) {
                    throw new Exception("Impossibile creare la cartella di destinazione");
                }

                File outFile = new File(targetDir, filename);
                if (outFile.exists()) {
                    int dotIdx = filename.lastIndexOf('.');
                    String stem = dotIdx > 0 ? filename.substring(0, dotIdx) : filename;
                    String ext = dotIdx > 0 ? filename.substring(dotIdx) : "";
                    String stamped = String.format(Locale.US, "%s_%d%s", stem, System.currentTimeMillis() % 100000, ext);
                    outFile = new File(targetDir, stamped);
                    filename = stamped;
                }

                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(bytes);
                    fos.flush();
                }

                MediaScannerConnection.scanFile(
                    context,
                    new String[] { outFile.getAbsolutePath() },
                    new String[] { mimeType },
                    null
                );

                try {
                    savedUri = FileProvider.getUriForFile(
                        context,
                        context.getPackageName() + ".fileprovider",
                        outFile
                    );
                } catch (Throwable ignored) {
                    savedUri = Uri.fromFile(outFile);
                }

                folderPath = hasLegacyWritePerm ? ("Download/" + subfolder) : targetDir.getAbsolutePath();
                displayPath = folderPath + "/" + filename;
            }

            boolean systemNotified = postSavedNotification(context, filename, displayPath, savedUri, mimeType);

            JSObject result = new JSObject();
            result.put("success", true);
            result.put("filename", filename);
            result.put("folderPath", folderPath);
            result.put("displayPath", displayPath);
            result.put("uri", savedUri != null ? savedUri.toString() : "");
            result.put("systemNotificationPosted", systemNotified);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Errore salvataggio file su Android: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void openSavedFile(PluginCall call) {
        String uriStr = call.getString("uri", "");
        String mimeType = call.getString("mimeType", "application/pdf");
        if (uriStr == null || uriStr.trim().isEmpty()) {
            call.reject("URI file mancante");
            return;
        }
        try {
            Uri uri = Uri.parse(uriStr);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, mimeType);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            Intent chooser = Intent.createChooser(intent, "Apri documento");
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(chooser);
            JSObject res = new JSObject();
            res.put("success", true);
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Nessuna app trovata per aprire questo file: " + e.getMessage());
        }
    }
}
