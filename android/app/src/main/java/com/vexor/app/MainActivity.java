package com.vexor.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.nfc.NfcAdapter;
import android.nfc.Tag;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.RelativeLayout;

import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

public class MainActivity extends Activity {

    private static final String PREFS_NAME = "VexorPrefs";
    private static final String KEY_SERVER_URL = "server_url";
    private static final String LOCAL_HOST = "app.vexor.local";
    private static final String DEFAULT_URL = "https://" + LOCAL_HOST + "/index.html";
    private static final String CLOUD_URL = "https://vexor-web.pages.dev";
    private static final String APP_VERSION = "2.2.0";
    private static final int PERMISSION_REQUEST_CODE = 1001;

    private WebView webView;
    private ProgressBar progressBar;
    private LocationManager locationManager;
    private LocationListener adaptiveLocationListener;
    private NfcAdapter nfcAdapter;
    private String serverUrl;
    private String activePowerMode = "low";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getWindow().setFlags(
                WindowManager.LayoutParams.FLAG_FULLSCREEN,
                WindowManager.LayoutParams.FLAG_FULLSCREEN
        );
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
        );

        RelativeLayout root = new RelativeLayout(this);
        root.setBackgroundColor(Color.parseColor("#09090F"));

        progressBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setId(View.generateViewId());
        progressBar.setMax(100);
        progressBar.setProgressTintList(ColorStateList.valueOf(Color.parseColor("#0071E3")));

        RelativeLayout.LayoutParams pbParams = new RelativeLayout.LayoutParams(
                RelativeLayout.LayoutParams.MATCH_PARENT,
                6
        );
        pbParams.addRule(RelativeLayout.ALIGN_PARENT_TOP);
        root.addView(progressBar, pbParams);

        webView = new WebView(this);
        webView.setId(View.generateViewId());
        RelativeLayout.LayoutParams wvParams = new RelativeLayout.LayoutParams(
                RelativeLayout.LayoutParams.MATCH_PARENT,
                RelativeLayout.LayoutParams.MATCH_PARENT
        );
        wvParams.addRule(RelativeLayout.BELOW, progressBar.getId());
        root.addView(webView, wvParams);

        setContentView(root);
        locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        nfcAdapter = NfcAdapter.getDefaultAdapter(this);
        configureWebView();
        requestHardwarePermissions();

        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        serverUrl = prefs.getString(KEY_SERVER_URL, DEFAULT_URL);
        if (serverUrl == null || serverUrl.trim().isEmpty()) {
            serverUrl = DEFAULT_URL;
        }
        loadApp();
    }

    private void requestHardwarePermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            String[] perms = new String[] {
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION,
                    Manifest.permission.CAMERA
            };
            boolean needsRequest = false;
            for (String p : perms) {
                if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) {
                    needsRequest = true;
                    break;
                }
            }
            if (needsRequest) {
                requestPermissions(perms, PERMISSION_REQUEST_CODE);
            } else {
                applyAdaptiveGpsSchedule(activePowerMode, 8000L);
            }
        } else {
            applyAdaptiveGpsSchedule(activePowerMode, 8000L);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == PERMISSION_REQUEST_CODE) {
            applyAdaptiveGpsSchedule(activePowerMode, "high".equals(activePowerMode) ? 1000L : 8000L);
        }
    }

    private void configureWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUserAgentString(settings.getUserAgentString() + " VexorApp/" + APP_VERSION);

        webView.addJavascriptInterface(new VexorNativeBridge(), "VexorNativeBridge");

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int progress) {
                progressBar.setProgress(progress);
                if (progress == 100) {
                    progressBar.setVisibility(View.GONE);
                } else {
                    progressBar.setVisibility(View.VISIBLE);
                }
            }

            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback callback) {
                callback.invoke(origin, true, false);
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                request.grant(request.getResources());
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("https".equals(uri.getScheme()) && LOCAL_HOST.equals(uri.getHost())) {
                    String rawPath = uri.getPath();
                    String relPath = (rawPath == null || rawPath.equals("/") || rawPath.isEmpty())
                            ? "index.html"
                            : rawPath.replaceFirst("^/+", "");
                    if (!relPath.contains("..")) {
                        try {
                            InputStream stream = getAssets().open("www/" + relPath);
                            return createAssetResponse(relPath, stream);
                        } catch (Exception e) {
                            if (!relPath.contains(".")) {
                                try {
                                    InputStream fallback = getAssets().open("www/index.html");
                                    return createAssetResponse("index.html", fallback);
                                } catch (Exception ignored) {
                                }
                            }
                        }
                    }
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl().toString();
                if (url.startsWith("http://") || url.startsWith("https://")) {
                    view.loadUrl(url);
                    return true;
                }
                return false;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame()) {
                    showErrorPage();
                }
            }
        });
    }

    private WebResourceResponse createAssetResponse(String path, InputStream stream) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Access-Control-Allow-Origin", "*");
        headers.put("Cache-Control", "no-cache");
        return new WebResourceResponse(guessMimeType(path), "UTF-8", 200, "OK", headers, stream);
    }

    private static String guessMimeType(String path) {
        String lower = path.toLowerCase(Locale.US);
        if (lower.endsWith(".html")) return "text/html";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) return "application/json";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    private void enableNfcReader() {
        if (nfcAdapter == null || !nfcAdapter.isEnabled()) return;
        try {
            int flags = NfcAdapter.FLAG_READER_NFC_A
                    | NfcAdapter.FLAG_READER_NFC_B
                    | NfcAdapter.FLAG_READER_NFC_F
                    | NfcAdapter.FLAG_READER_NFC_V;
            nfcAdapter.enableReaderMode(this, (Tag tag) -> {
                byte[] id = tag != null ? tag.getId() : null;
                if (id == null) return;
                StringBuilder hex = new StringBuilder("VEXOR-NFC-");
                for (byte b : id) {
                    hex.append(String.format(Locale.US, "%02X", b));
                }
                final String uid = hex.toString();
                runOnUiThread(() -> {
                    if (webView != null) {
                        webView.evaluateJavascript(
                                "window.__vexorNativeNfc && window.__vexorNativeNfc('" + uid + "');",
                                null
                        );
                    }
                });
            }, flags, null);
        } catch (Exception ignored) {
        }
    }

    private void disableNfcReader() {
        if (nfcAdapter == null) return;
        try {
            nfcAdapter.disableReaderMode(this);
        } catch (Exception ignored) {
        }
    }

    private void applyAdaptiveGpsSchedule(String mode, long intervalMs) {
        activePowerMode = mode != null ? mode : "low";
        if (locationManager == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                && checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED
                && checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            return;
        }
        try {
            if (adaptiveLocationListener != null) {
                locationManager.removeUpdates(adaptiveLocationListener);
            }
            adaptiveLocationListener = new LocationListener() {
                @Override
                public void onLocationChanged(Location location) {
                    if (location == null) return;
                    final String js = String.format(
                            Locale.US,
                            "window.__vexorNativeGps && window.__vexorNativeGps(%.7f, %.7f, %.2f);",
                            location.getLatitude(),
                            location.getLongitude(),
                            location.getAccuracy()
                    );
                    runOnUiThread(() -> {
                        if (webView != null) {
                            webView.evaluateJavascript(js, null);
                        }
                    });
                }
            };
            String provider = "high".equals(activePowerMode)
                    ? LocationManager.GPS_PROVIDER
                    : LocationManager.NETWORK_PROVIDER;
            float minDistance = "high".equals(activePowerMode) ? 1.0f : 12.0f;
            if (locationManager.isProviderEnabled(provider)) {
                locationManager.requestLocationUpdates(provider, Math.max(1000L, intervalMs), minDistance, adaptiveLocationListener);
            } else if (locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                locationManager.requestLocationUpdates(LocationManager.GPS_PROVIDER, Math.max(1000L, intervalMs), minDistance, adaptiveLocationListener);
            }
        } catch (SecurityException ignored) {
        }
    }

    public class VexorNativeBridge {
        @JavascriptInterface
        public String getAppVersion() {
            return APP_VERSION;
        }

        @JavascriptInterface
        public boolean isRustCoreLoaded() {
            return VexorNativeCore.isNativeLoaded();
        }

        @JavascriptInterface
        public boolean isNfcAvailable() {
            return nfcAdapter != null && nfcAdapter.isEnabled();
        }

        @JavascriptInterface
        public int nativeSelectPowerMode(int batteryPct, boolean isCharging, int zoneDensityPct, boolean sosActive, int manualMode) {
            return VexorNativeCore.selectPowerMode(batteryPct, isCharging, zoneDensityPct, sosActive, manualMode);
        }

        @JavascriptInterface
        public double nativeDistanceMeters(double lat1, double lng1, double lat2, double lng2) {
            return VexorNativeCore.haversineMeters(lat1, lng1, lat2, lng2);
        }

        @JavascriptInterface
        public int nativeCrushEtaMinutes(int densityPct, int thresholdPct, int capacity, int inflowPerMin, int outflowPerMin) {
            return VexorNativeCore.crushEtaMinutes(densityPct, thresholdPct, capacity, inflowPerMin, outflowPerMin);
        }

        @JavascriptInterface
        public void setPowerProfile(final String mode, final long gpsIntervalMs) {
            runOnUiThread(() -> applyAdaptiveGpsSchedule(mode, gpsIntervalMs));
        }

        @JavascriptInterface
        public void relayMeshPacket(final String jsonPacket) {
            // Hook point for Android Nearby Connections / BLE Mesh transport in hardware builds
        }

        @JavascriptInterface
        public void openEndpointSetup() {
            runOnUiThread(MainActivity.this::showUrlSetupDialog);
        }

        @JavascriptInterface
        public void useOfflineBundle() {
            runOnUiThread(() -> {
                serverUrl = DEFAULT_URL;
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putString(KEY_SERVER_URL, serverUrl).apply();
                loadApp();
            });
        }
    }

    private void showUrlSetupDialog() {
        AlertDialog.Builder builder = new AlertDialog.Builder(this);
        builder.setTitle("Vexor Endpoint");
        builder.setMessage("Switch between offline bundled engine and live edge deployment:");
        builder.setCancelable(true);

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        int padding = (int) (16 * getResources().getDisplayMetrics().density);
        layout.setPadding(padding, padding, padding, padding);

        EditText input = new EditText(this);
        input.setHint(CLOUD_URL);
        input.setText(CLOUD_URL.equals(serverUrl) ? CLOUD_URL : serverUrl);
        input.setSelectAllOnFocus(true);
        layout.addView(input);
        builder.setView(layout);

        builder.setPositiveButton("Connect URL", (dialog, which) -> {
            String url = input.getText().toString().trim();
            if (!url.startsWith("http")) {
                url = "https://" + url;
            }
            if (url.endsWith("/")) {
                url = url.substring(0, url.length() - 1);
            }
            serverUrl = url;
            SharedPreferences.Editor editor = getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit();
            editor.putString(KEY_SERVER_URL, serverUrl);
            editor.apply();
            loadApp();
        });

        builder.setNeutralButton("Use Offline Bundle", (dialog, which) -> {
            serverUrl = DEFAULT_URL;
            getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit().putString(KEY_SERVER_URL, serverUrl).apply();
            loadApp();
        });

        builder.show();
    }

    private void loadApp() {
        if (serverUrl != null && !serverUrl.isEmpty()) {
            webView.loadUrl(serverUrl);
        }
    }

    private void showErrorPage() {
        String html = "<!DOCTYPE html><html><head><meta name='viewport' content='width=device-width, initial-scale=1'>"
                + "<style>body{background:#09090F;color:#F5F5F7;font-family:-apple-system,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center;padding:20px;box-sizing:border-box}"
                + ".logo{width:76px;height:76px;margin-bottom:16px}h1{color:#FFFFFF;font-size:26px;letter-spacing:-0.02em;margin:0 0 8px}p{color:#A1A1A6;margin:0 0 24px;font-size:14px}"
                + ".row{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}"
                + ".btn{background:linear-gradient(135deg,#0071E3,#8B5CF6);color:white;border:none;padding:12px 24px;border-radius:999px;font-size:14px;font-weight:600;cursor:pointer;text-decoration:none}"
                + ".btn2{background:rgba(255,255,255,0.12);color:white;border:none;padding:12px 24px;border-radius:999px;font-size:14px;font-weight:600;cursor:pointer}</style></head>"
                + "<body><svg class='logo' viewBox='0 0 128 128'><rect width='128' height='128' rx='30' fill='#111827'/>"
                + "<path d='M26 34 L64 98 L102 34 L86 34 L64 72 L42 34 Z' fill='#0071E3'/>"
                + "<path d='M35 34 L64 83 L93 34 L84 34 L64 68 L44 34 Z' fill='#00F5D4'/>"
                + "<circle cx='64' cy='36' r='6' fill='#8B5CF6'/></svg>"
                + "<h1>Vexor</h1>"
                + "<p>Cannot connect to remote edge deployment.<br>Switch to the offline on-device bundle anytime.</p>"
                + "<div class='row'><button class='btn' onclick='VexorNativeBridge.useOfflineBundle()'>Open Offline Bundle</button>"
                + "<button class='btn2' onclick='window.location.href=\"" + serverUrl + "\"'>Retry</button></div></body></html>";
        webView.loadData(html, "text/html", "UTF-8");
    }

    @Override
    public void onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        webView.onResume();
        enableNfcReader();
        applyAdaptiveGpsSchedule(activePowerMode, "high".equals(activePowerMode) ? 1000L : 8000L);
    }

    @Override
    protected void onPause() {
        super.onPause();
        disableNfcReader();
        if (locationManager != null && adaptiveLocationListener != null) {
            locationManager.removeUpdates(adaptiveLocationListener);
        }
        webView.onPause();
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (locationManager != null && adaptiveLocationListener != null) {
            locationManager.removeUpdates(adaptiveLocationListener);
        }
        webView.destroy();
    }
}
