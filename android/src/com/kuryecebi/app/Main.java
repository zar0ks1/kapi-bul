package com.kuryecebi.app;

import android.Manifest;
import android.app.Activity;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.webkit.*;
import java.io.*;
import java.util.HashMap;
import java.util.Map;

/** Web uygulamasını APK içindeki dosyalardan açar. */
public class Main extends Activity {
    /* sitenin kendi adresi: dosyalar APK içinden verilir, veri sunucusu uygulamayı sitedekiyle aynı görür */
    private static final String HOST = "zar0ks1.github.io";
    private WebView web;
    private String geoOrigin;
    private GeolocationPermissions.Callback geoCb;
    private ValueCallback<Uri[]> fileCb;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setGeolocationEnabled(true);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "KBApp");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String p = u.getPath();
                if (p != null && p.startsWith("/kapi-bul/")) p = p.substring(9);
                if (p == null || p.equals("/")) p = "/index.html";
                Map<String, String> h = new HashMap<>();
                h.put("Cache-Control", "no-cache");
                try {
                    InputStream in = getAssets().open("www" + p);
                    return new WebResourceResponse(mime(p), "utf-8", 200, "OK", h, in);
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0]));
                }
            }
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                open(u.toString());
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
                if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    cb.invoke(origin, true, false);
                    return;
                }
                geoOrigin = origin;
                geoCb = cb;
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, 1);
            }
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try {
                    startActivityForResult(i, 2);
                } catch (Exception e) {
                    fileCb = null;
                    return false;
                }
                return true;
            }
        });
        if (b == null || web.restoreState(b) == null) web.loadUrl("https://" + HOST + "/kapi-bul/index.html");
    }

    private static String mime(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json") || p.endsWith(".webmanifest")) return "application/json";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    /** Yol tarifi, Yandex, telefon ve dış bağlantılar */
    private void open(String url) {
        try {
            if (url.startsWith("intent:")) {
                Intent i = Intent.parseUri(url, Intent.URI_INTENT_SCHEME);
                i.addCategory(Intent.CATEGORY_BROWSABLE);
                i.setComponent(null);
                i.setSelector(null);
                try {
                    startActivity(i);
                } catch (Exception e) {
                    String f = i.getStringExtra("browser_fallback_url");
                    if (f != null && f.startsWith("https://")) startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(f)));
                }
                return;
            }
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (Exception e) {
            android.widget.Toast.makeText(this, "Açacak uygulama bulunamadı", android.widget.Toast.LENGTH_SHORT).show();
        }
    }

    public class Bridge {
        @JavascriptInterface public void save(String name, String text) {
            try {
                String n = name.replaceAll("[^A-Za-z0-9._-]", "_");
                OutputStream out;
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues v = new ContentValues();
                    v.put("_display_name", n);
                    v.put("mime_type", "application/json");
                    v.put("relative_path", "Download");
                    Uri u = getContentResolver().insert(Uri.parse("content://media/external/downloads"), v);
                    out = getContentResolver().openOutputStream(u);
                } else {
                    out = new FileOutputStream(new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), n));
                }
                out.write(text.getBytes("UTF-8"));
                out.close();
            } catch (Exception e) {
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        android.widget.Toast.makeText(Main.this, "Dosya kaydedilemedi", android.widget.Toast.LENGTH_LONG).show();
                    }
                });
            }
        }
    }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] res) {
        if (code == 1 && geoCb != null) {
            boolean ok = false;
            for (int r : res) ok |= r == PackageManager.PERMISSION_GRANTED;
            geoCb.invoke(geoOrigin, ok, false);
            geoCb = null;
        }
    }

    @Override protected void onActivityResult(int code, int result, Intent data) {
        if (code == 2 && fileCb != null) {
            fileCb.onReceiveValue(result == RESULT_OK && data != null && data.getData() != null ? new Uri[]{data.getData()} : null);
            fileCb = null;
        }
    }

    @Override public void onBackPressed() {
        web.evaluateJavascript("!!(window.kbBack&&window.kbBack())", new ValueCallback<String>() {
            @Override public void onReceiveValue(String v) {
                if (!"true".equals(v)) moveTaskToBack(true);
            }
        });
    }

    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); }
}
