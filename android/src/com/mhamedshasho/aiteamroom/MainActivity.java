package com.mhamedshasho.aiteamroom;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import org.json.JSONObject;
import java.util.HashMap;
import java.util.Map;

/**
 * AI Team Room for Android.
 * The user's idea: sign in to each AI once inside the app, and the app
 * connects the accounts to the team automatically.
 * Each teammate gets a hidden WebView with persistent cookies (the app
 * never sees passwords). The room asks a teammate through the bridge;
 * the app types the message into that teammate's real site, waits for
 * the reply, and brings it back to the room. The user just watches.
 */
public class MainActivity extends Activity {
    private WebView room;
    private FrameLayout root;
    private LinearLayout loginBar;
    private final Map<String, WebView> workers = new HashMap<>();
    private final Map<String, String> urls = new HashMap<>();
    private final Handler ui = new Handler(Looper.getMainLooper());

    private WebView makeWebView() {
        WebView view = new WebView(this);
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setUserAgentString(
            "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 " +
            "(KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36");
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(view, true);
        view.addJavascriptInterface(new Bridge(), "AndroidBridge");
        view.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                Uri url = request.getUrl();
                String host = url.getHost() == null ? "" : url.getHost();
                if ("file".equals(url.getScheme())
                        || host.endsWith("claude.ai") || host.endsWith("chatgpt.com")
                        || host.endsWith("openai.com") || host.endsWith("gemini.google.com")
                        || host.endsWith("accounts.google.com") || host.endsWith("deepseek.com")
                        || host.endsWith("google.com")) {
                    return false;
                }
                startActivity(new Intent(Intent.ACTION_VIEW, url));
                return true;
            }
        });
        return view;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        urls.put("claude", "https://claude.ai/new");
        urls.put("gemini", "https://gemini.google.com/app");
        urls.put("chatgpt", "https://chatgpt.com/");
        urls.put("deepseek", "https://chat.deepseek.com/");

        root = new FrameLayout(this);
        room = makeWebView();
        root.addView(room, new FrameLayout.LayoutParams(-1, -1));
        for (String id : urls.keySet()) {
            WebView worker = makeWebView();
            worker.setVisibility(View.GONE);
            workers.put(id, worker);
            root.addView(worker, new FrameLayout.LayoutParams(-1, -1));
        }
        loginBar = new LinearLayout(this);
        loginBar.setOrientation(LinearLayout.HORIZONTAL);
        Button back = new Button(this);
        back.setText("✅ خلصت تسجيل الدخول — رجوع للغرفة");
        back.setOnClickListener(v -> hideWorkers());
        loginBar.addView(back, new LinearLayout.LayoutParams(-1, -2));
        loginBar.setVisibility(View.GONE);
        FrameLayout.LayoutParams barParams = new FrameLayout.LayoutParams(-1, -2);
        barParams.gravity = android.view.Gravity.BOTTOM;
        root.addView(loginBar, barParams);
        setContentView(root);
        room.loadUrl("file:///android_asset/index.html");
    }

    private void hideWorkers() {
        for (WebView worker : workers.values()) worker.setVisibility(View.GONE);
        loginBar.setVisibility(View.GONE);
        room.setVisibility(View.VISIBLE);
        CookieManager.getInstance().flush();
    }

    private void sendResult(String callbackId, String text, String error) {
        String script = "window.__teamResult && window.__teamResult("
            + JSONObject.quote(callbackId) + ","
            + JSONObject.quote(text == null ? "" : text) + ","
            + JSONObject.quote(error == null ? "" : error) + ")";
        ui.post(() -> room.evaluateJavascript(script, null));
    }

    private String askScript(String agentId, String prompt, String callbackId) {
        return "(function(){"
            + "var PROMPT=" + JSONObject.quote(prompt) + ";"
            + "var CB=" + JSONObject.quote(callbackId) + ";"
            + "var SEL={"
            + "claude:{input:['div[contenteditable=\"true\"][data-testid=\"chat-input\"]','div[contenteditable=\"true\"].ProseMirror','div[contenteditable=\"true\"]','textarea'],send:['button[aria-label*=\"Send\" i]','button[type=\"submit\"]'],resp:['[data-testid=\"assistant-message\"]','.font-claude-message']},"
            + "chatgpt:{input:['#prompt-textarea','div[contenteditable=\"true\"]','textarea'],send:['button[data-testid=\"send-button\"]','button[aria-label*=\"Send\" i]'],resp:['[data-message-author-role=\"assistant\"]']},"
            + "gemini:{input:['div[contenteditable=\"true\"][role=\"textbox\"]','div[contenteditable=\"true\"]','textarea'],send:['button[aria-label*=\"Send\" i]','button[type=\"submit\"]'],resp:['message-content','.model-response-text']},"
            + "deepseek:{input:['textarea','div[contenteditable=\"true\"]'],send:['button[type=\"submit\"]','div[role=\"button\"][aria-label*=\"Send\" i]'],resp:['.ds-markdown']}"
            + "}[" + JSONObject.quote(agentId) + "];"
            + "function vis(el){return el&&el.offsetParent!==null;}"
            + "function find(list){for(var i=0;i<list.length;i++){var els=document.querySelectorAll(list[i]);for(var j=0;j<els.length;j++){if(vis(els[j]))return els[j];}}return null;}"
            + "function lastResp(){for(var i=0;i<SEL.resp.length;i++){var els=document.querySelectorAll(SEL.resp[i]);if(els.length)return els[els.length-1].innerText||'';}return '';}"
            + "var tries=0;"
            + "function attempt(){"
            + " var input=find(SEL.input);"
            + " if(!input){if(++tries>20){AndroidBridge.result(CB,'','NEEDS_LOGIN');return;}setTimeout(attempt,1000);return;}"
            + " var before=lastResp();"
            + " input.focus();"
            + " if(input.tagName==='TEXTAREA'||input.tagName==='INPUT'){"
            + "   var setter=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input),'value').set;"
            + "   setter.call(input,PROMPT);input.dispatchEvent(new Event('input',{bubbles:true}));"
            + " }else{document.execCommand('selectAll',false,null);document.execCommand('insertText',false,PROMPT);}"
            + " setTimeout(function(){"
            + "   var btn=find(SEL.send);"
            + "   if(btn&&!btn.disabled)btn.click();"
            + "   else input.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));"
            + "   var last='',stable=0,waited=0;"
            + "   var timer=setInterval(function(){"
            + "     waited+=2;var now=lastResp();"
            + "     if(now&&now!==before&&now===last){if(++stable>=3){clearInterval(timer);AndroidBridge.result(CB,now,'');}}"
            + "     else{stable=0;last=now;}"
            + "     if(waited>240){clearInterval(timer);AndroidBridge.result(CB,last,last?'':'TIMEOUT');}"
            + "   },2000);"
            + " },800);"
            + "}"
            + "attempt();"
            + "})()";
    }

    public class Bridge {
        /** Room -> ask a teammate on his real site, in his hidden WebView. */
        @JavascriptInterface
        public void ask(String agentId, String prompt, String callbackId, boolean fresh) {
            ui.post(() -> {
                WebView worker = workers.get(agentId);
                if (worker == null) { sendResult(callbackId, "", "UNKNOWN_AGENT"); return; }
                Runnable inject = () -> ui.postDelayed(
                    () -> worker.evaluateJavascript(askScript(agentId, prompt, callbackId), null), 2500);
                if (fresh || worker.getUrl() == null) {
                    worker.setWebViewClient(new WorkerClient(inject));
                    worker.loadUrl(urls.get(agentId));
                } else {
                    inject.run();
                }
            });
        }

        /** Room -> show a teammate's site so the user logs in once. */
        @JavascriptInterface
        public void openLogin(String agentId) {
            ui.post(() -> {
                hideWorkers();
                WebView worker = workers.get(agentId);
                if (worker == null) return;
                room.setVisibility(View.GONE);
                worker.setVisibility(View.VISIBLE);
                loginBar.setVisibility(View.VISIBLE);
                worker.loadUrl(urls.get(agentId));
            });
        }

        /** Injected page script -> reply back to the room. */
        @JavascriptInterface
        public void result(String callbackId, String text, String error) {
            sendResult(callbackId, text, error);
        }
    }

    private class WorkerClient extends WebViewClient {
        private final Runnable onLoaded;
        private boolean fired = false;
        WorkerClient(Runnable onLoaded) { this.onLoaded = onLoaded; }
        @Override
        public void onPageFinished(WebView view, String url) {
            if (!fired) { fired = true; onLoaded.run(); }
        }
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
            return false;
        }
    }

    @Override
    public void onBackPressed() {
        for (WebView worker : workers.values()) {
            if (worker.getVisibility() == View.VISIBLE) {
                if (worker.canGoBack()) worker.goBack(); else hideWorkers();
                return;
            }
        }
        if (room != null && room.canGoBack()) room.goBack();
        else super.onBackPressed();
    }
}
