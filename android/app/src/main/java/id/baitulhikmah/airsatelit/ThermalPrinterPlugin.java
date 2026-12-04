package id.baitulhikmah.airsatelit;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.UUID;

/**
 * Native Capacitor Plugin untuk Printer Thermal Bluetooth Classic (SPP) 58mm ESC/POS.
 * Kompatibel dengan printer populer Indonesia: VSC, Panda, Eppos, Iware, RPP02N, MTP-II, dll.
 */
@CapacitorPlugin(
    name = "ThermalPrinter",
    permissions = {
        @Permission(
            alias = "bluetooth",
            strings = {
                Manifest.permission.BLUETOOTH_CONNECT,
                Manifest.permission.BLUETOOTH_SCAN
            }
        )
    }
)
public class ThermalPrinterPlugin extends Plugin {
    private static final UUID SPP_UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");

    private boolean hasBluetoothConnectPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
            return true;
        }
        return ContextCompat.checkSelfPermission(
            getContext(),
            Manifest.permission.BLUETOOTH_CONNECT
        ) == PackageManager.PERMISSION_GRANTED;
    }

    private BluetoothAdapter getBluetoothAdapter() {
        BluetoothManager manager = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        if (manager != null && manager.getAdapter() != null) {
            return manager.getAdapter();
        }
        return BluetoothAdapter.getDefaultAdapter();
    }

    @PluginMethod
    public void checkPermissions(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", hasBluetoothConnectPermission());
        call.resolve(result);
    }

    @PluginMethod
    public void requestPermissions(PluginCall call) {
        if (hasBluetoothConnectPermission()) {
            JSObject result = new JSObject();
            result.put("granted", true);
            call.resolve(result);
            return;
        }
        requestPermissionForAlias("bluetooth", call, "bluetoothPermsCallback");
    }

    @PermissionCallback
    private void bluetoothPermsCallback(PluginCall call) {
        JSObject result = new JSObject();
        boolean granted = getPermissionState("bluetooth") == PermissionState.GRANTED || hasBluetoothConnectPermission();
        result.put("granted", granted);
        call.resolve(result);
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void listPairedDevices(PluginCall call) {
        if (!hasBluetoothConnectPermission()) {
            call.reject("Izin Bluetooth belum diberikan.");
            return;
        }

        BluetoothAdapter adapter = getBluetoothAdapter();
        if (adapter == null) {
            call.reject("Perangkat ini tidak mendukung Bluetooth.");
            return;
        }
        if (!adapter.isEnabled()) {
            call.reject("Bluetooth sedang mati. Aktifkan Bluetooth terlebih dahulu.");
            return;
        }

        JSArray devicesArray = new JSArray();
        Set<BluetoothDevice> bonded = adapter.getBondedDevices();
        if (bonded != null) {
            for (BluetoothDevice device : bonded) {
                JSObject item = new JSObject();
                item.put("name", device.getName() != null ? device.getName() : "Printer Bluetooth");
                item.put("address", device.getAddress());
                devicesArray.put(item);
            }
        }

        JSObject result = new JSObject();
        result.put("devices", devicesArray);
        call.resolve(result);
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void printRawText(PluginCall call) {
        if (!hasBluetoothConnectPermission()) {
            call.reject("Izin Bluetooth belum diberikan.");
            return;
        }

        String address = call.getString("address");
        JSArray lines = call.getArray("lines");
        boolean cut = Boolean.TRUE.equals(call.getBoolean("cut", false));

        if (address == null || address.trim().isEmpty()) {
            call.reject("Alamat MAC printer Bluetooth tidak valid.");
            return;
        }
        if (lines == null || lines.length() == 0) {
            call.reject("Tidak ada baris teks untuk dicetak.");
            return;
        }

        BluetoothAdapter adapter = getBluetoothAdapter();
        if (adapter == null || !adapter.isEnabled()) {
            call.reject("Bluetooth tidak aktif. Nyalakan Bluetooth lalu coba lagi.");
            return;
        }

        new Thread(() -> {
            BluetoothSocket socket = null;
            try {
                BluetoothDevice device = adapter.getRemoteDevice(address);
                adapter.cancelDiscovery();
                socket = device.createRfcommSocketToServiceRecord(SPP_UUID);
                socket.connect();

                OutputStream out = socket.getOutputStream();
                // ESC @ (Reset / Initialize printer)
                out.write(new byte[]{0x1B, 0x40});

                for (int i = 0; i < lines.length(); i++) {
                    String rawLine = lines.optString(i, "");
                    boolean center = false;
                    boolean bold = false;

                    if (rawLine.startsWith("[C]")) {
                        center = true;
                        rawLine = rawLine.substring(3);
                    }
                    if (rawLine.startsWith("[B]")) {
                        bold = true;
                        rawLine = rawLine.substring(3);
                    }
                    if (rawLine.startsWith("[C]")) {
                        center = true;
                        rawLine = rawLine.substring(3);
                    }

                    // Set alignment: 0x01 center, 0x00 left
                    out.write(new byte[]{0x1B, 0x61, (byte) (center ? 0x01 : 0x00)});
                    // Set bold: 0x01 on, 0x00 off
                    out.write(new byte[]{0x1B, 0x45, (byte) (bold ? 0x01 : 0x00)});

                    String asciiSafe = rawLine
                        .replace("→", "->")
                        .replace("×", "x")
                        .replace("m³", "m3")
                        .replace("—", "-");
                    out.write((asciiSafe + "\n").getBytes(StandardCharsets.UTF_8));
                }

                // Reset style & feed kertas 3 baris
                out.write(new byte[]{0x1B, 0x45, 0x00});
                out.write(new byte[]{0x1B, 0x61, 0x00});
                out.write(new byte[]{0x1B, 0x64, 0x03});

                if (cut) {
                    out.write(new byte[]{0x1D, 0x56, 0x42, 0x00});
                }

                out.flush();
                Thread.sleep(300);

                JSObject result = new JSObject();
                result.put("ok", true);
                call.resolve(result);
            } catch (Exception ex) {
                call.reject("Gagal terhubung ke printer thermal 58mm: " + ex.getMessage());
            } finally {
                if (socket != null) {
                    try {
                        socket.close();
                    } catch (Exception ignored) {
                    }
                }
            }
        }).start();
    }
}
