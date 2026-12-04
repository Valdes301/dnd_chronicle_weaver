package it.tessitoredicronache.app;

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.gms.common.api.Status;
import com.google.android.gms.nearby.Nearby;
import com.google.android.gms.nearby.connection.AdvertisingOptions;
import com.google.android.gms.nearby.connection.ConnectionInfo;
import com.google.android.gms.nearby.connection.ConnectionLifecycleCallback;
import com.google.android.gms.nearby.connection.ConnectionResolution;
import com.google.android.gms.nearby.connection.ConnectionsClient;
import com.google.android.gms.nearby.connection.DiscoveredEndpointInfo;
import com.google.android.gms.nearby.connection.DiscoveryOptions;
import com.google.android.gms.nearby.connection.EndpointDiscoveryCallback;
import com.google.android.gms.nearby.connection.Payload;
import com.google.android.gms.nearby.connection.PayloadCallback;
import com.google.android.gms.nearby.connection.PayloadTransferUpdate;
import com.google.android.gms.nearby.connection.Strategy;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@CapacitorPlugin(
    name = "NearbyConnections",
    permissions = {
        @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION }),
        @Permission(alias = "bluetoothScan", strings = { Manifest.permission.BLUETOOTH_SCAN }),
        @Permission(alias = "bluetoothConnect", strings = { Manifest.permission.BLUETOOTH_CONNECT }),
        @Permission(alias = "bluetoothAdvertise", strings = { Manifest.permission.BLUETOOTH_ADVERTISE }),
        @Permission(alias = "nearbyWifi", strings = { Manifest.permission.NEARBY_WIFI_DEVICES })
    }
)
public class NearbyConnectionsPlugin extends Plugin {

    private static final Strategy STRATEGY = Strategy.P2P_STAR;
    private final Map<String, String> knownEndpointNames = new HashMap<>();

    private ConnectionsClient getClient() {
        return Nearby.getConnectionsClient(getContext());
    }

    private final PayloadCallback payloadCallback = new PayloadCallback() {
        @Override
        public void onPayloadReceived(@NonNull String endpointId, @NonNull Payload payload) {
            if (payload.getType() == Payload.Type.BYTES) {
                byte[] bytes = payload.asBytes();
                if (bytes != null) {
                    String data = new String(bytes, StandardCharsets.UTF_8);
                    JSObject ret = new JSObject();
                    ret.put("endpointId", endpointId);
                    ret.put("data", data);
                    notifyListeners("payloadReceived", ret);
                }
            }
        }

        @Override
        public void onPayloadTransferUpdate(@NonNull String endpointId, @NonNull PayloadTransferUpdate update) {
            // Byte payloads arrive atomically upon completion.
        }
    };

    private final ConnectionLifecycleCallback connectionLifecycleCallback = new ConnectionLifecycleCallback() {
        @Override
        public void onConnectionInitiated(@NonNull String endpointId, @NonNull ConnectionInfo connectionInfo) {
            knownEndpointNames.put(endpointId, connectionInfo.getEndpointName());
            getClient().acceptConnection(endpointId, payloadCallback);
        }

        @Override
        public void onConnectionResult(@NonNull String endpointId, @NonNull ConnectionResolution result) {
            Status status = result.getStatus();
            JSObject ret = new JSObject();
            ret.put("endpointId", endpointId);
            ret.put("endpointName", knownEndpointNames.getOrDefault(endpointId, endpointId));
            ret.put("connected", status.isSuccess());
            ret.put("statusCode", status.getStatusCode());
            notifyListeners("connectionResult", ret);
        }

        @Override
        public void onDisconnected(@NonNull String endpointId) {
            knownEndpointNames.remove(endpointId);
            JSObject ret = new JSObject();
            ret.put("endpointId", endpointId);
            notifyListeners("endpointDisconnected", ret);
        }
    };

    private final EndpointDiscoveryCallback endpointDiscoveryCallback = new EndpointDiscoveryCallback() {
        @Override
        public void onEndpointFound(@NonNull String endpointId, @NonNull DiscoveredEndpointInfo info) {
            knownEndpointNames.put(endpointId, info.getEndpointName());
            JSObject ret = new JSObject();
            ret.put("endpointId", endpointId);
            ret.put("endpointName", info.getEndpointName());
            ret.put("serviceId", info.getServiceId());
            notifyListeners("endpointFound", ret);
        }

        @Override
        public void onEndpointLost(@NonNull String endpointId) {
            JSObject ret = new JSObject();
            ret.put("endpointId", endpointId);
            notifyListeners("endpointLost", ret);
        }
    };

    @PluginMethod
    public void isSupported(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("supported", true);
        call.resolve(ret);
    }

    private String[] getRequiredAliasesForOs() {
        List<String> aliases = new ArrayList<>();
        aliases.add("location");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            aliases.add("bluetoothScan");
            aliases.add("bluetoothConnect");
            aliases.add("bluetoothAdvertise");
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            aliases.add("nearbyWifi");
        }
        return aliases.toArray(new String[0]);
    }

    private boolean hasAllNearbyPermissions() {
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.ACCESS_FINE_LOCATION)
                != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_SCAN) != PackageManager.PERMISSION_GRANTED
                    || ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED
                    || ContextCompat.checkSelfPermission(getContext(), Manifest.permission.BLUETOOTH_ADVERTISE) != PackageManager.PERMISSION_GRANTED) {
                return false;
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.NEARBY_WIFI_DEVICES)
                    != PackageManager.PERMISSION_GRANTED) {
                return false;
            }
        }
        return true;
    }

    @PluginMethod
    public void requestPermissions(PluginCall call) {
        if (hasAllNearbyPermissions()) {
            JSObject ret = new JSObject();
            ret.put("granted", true);
            call.resolve(ret);
            return;
        }
        requestPermissionForAliases(getRequiredAliasesForOs(), call, "nearbyPermissionsCallback");
    }

    @PermissionCallback
    private void nearbyPermissionsCallback(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", hasAllNearbyPermissions());
        call.resolve(ret);
    }

    @PluginMethod
    public void startAdvertising(PluginCall call) {
        String name = call.getString("name", "Tessitore Master");
        String serviceId = call.getString("serviceId", "it.tessitoredicronache.nearby");

        AdvertisingOptions options = new AdvertisingOptions.Builder()
            .setStrategy(STRATEGY)
            .build();

        getClient()
            .startAdvertising(name, serviceId, connectionLifecycleCallback, options)
            .addOnSuccessListener(unused -> call.resolve())
            .addOnFailureListener(e -> call.reject("Errore startAdvertising: " + e.getMessage(), e));
    }

    @PluginMethod
    public void stopAdvertising(PluginCall call) {
        getClient().stopAdvertising();
        call.resolve();
    }

    @PluginMethod
    public void startDiscovery(PluginCall call) {
        String serviceId = call.getString("serviceId", "it.tessitoredicronache.nearby");

        DiscoveryOptions options = new DiscoveryOptions.Builder()
            .setStrategy(STRATEGY)
            .build();

        getClient()
            .startDiscovery(serviceId, endpointDiscoveryCallback, options)
            .addOnSuccessListener(unused -> call.resolve())
            .addOnFailureListener(e -> call.reject("Errore startDiscovery: " + e.getMessage(), e));
    }

    @PluginMethod
    public void stopDiscovery(PluginCall call) {
        getClient().stopDiscovery();
        call.resolve();
    }

    @PluginMethod
    public void connectToEndpoint(PluginCall call) {
        String endpointId = call.getString("endpointId");
        String name = call.getString("name", "Giocatore");
        if (endpointId == null || endpointId.isEmpty()) {
            call.reject("endpointId mancante");
            return;
        }

        getClient()
            .requestConnection(name, endpointId, connectionLifecycleCallback)
            .addOnSuccessListener(unused -> call.resolve())
            .addOnFailureListener(e -> call.reject("Errore connessione Nearby: " + e.getMessage(), e));
    }

    @PluginMethod
    public void disconnectFromEndpoint(PluginCall call) {
        String endpointId = call.getString("endpointId");
        if (endpointId != null && !endpointId.isEmpty()) {
            getClient().disconnectFromEndpoint(endpointId);
        }
        call.resolve();
    }

    @PluginMethod
    public void stopAllEndpoints(PluginCall call) {
        getClient().stopAllEndpoints();
        knownEndpointNames.clear();
        call.resolve();
    }

    @PluginMethod
    public void sendPayload(PluginCall call) {
        String endpointId = call.getString("endpointId");
        String data = call.getString("data");
        if (endpointId == null || data == null) {
            call.reject("Parametri endpointId/data mancanti");
            return;
        }
        Payload payload = Payload.fromBytes(data.getBytes(StandardCharsets.UTF_8));
        getClient()
            .sendPayload(endpointId, payload)
            .addOnSuccessListener(unused -> call.resolve())
            .addOnFailureListener(e -> call.reject("Errore invio dati Nearby: " + e.getMessage(), e));
    }
}
