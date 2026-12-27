package com.mhamedshasho.aiteamroom;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.CookieManager;
import android.webkit.WebViewClient;

/**
 * AI Team Room for Android.
 * The room itself (team, shared memory, manual relay) runs inside the app.
 * In Settings the user logs in to each teammate once, inside the app;
 * cookies persist in the WebView and the app never sees their passwords.
 * Automatic connected-accounts mode is in the Windows .exe.
 */
public class MainActivity extends Activity {
    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true); // shared team memory (localStorage)
        // Log in once in Settings: cookies persist inside the app, like a browser.
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                String host = url.getHost() == null ? "" : url.getHost();
                if ("file".equals(url.getScheme())
                        || host.endsWith("claude.ai")
                        || host.endsWith("chatgpt.com")
                        || host.endsWith("openai.com")
                        || host.endsWith("gemini.google.com")
                        || host.endsWith("accounts.google.com")
                        || host.endsWith("deepseek.com")) {
                    return false; // room + teammate logins stay inside the app
                }
                startActivity(new Intent(Intent.ACTION_VIEW, url));
                return true;
            }
        });
        setContentView(webView);
        webView.loadUrl("file:///android_asset/index.html");
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
