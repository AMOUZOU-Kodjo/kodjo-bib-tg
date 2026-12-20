package com.archivia.biblio;

import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        // L'API est sur un autre domaine que le site : le cookie JWT est donc
        // tiers. Android WebView le bloque par défaut, ce qui déconnecte
        // l'utilisateur dès qu'une route protégée recharge /auth/me.
        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        if (getBridge() != null) {
            WebView webView = getBridge().getWebView();
            if (webView != null) {
                cookies.setAcceptThirdPartyCookies(webView, true);
                // L'APK charge le site distant : l'échelle WebView doit suivre la
                // densité de l'appareil comme dans un navigateur mobile, sans zoom
                // forcé qui rend l'interface trop grande sur certains écrans.
                webView.getSettings().setUseWideViewPort(true);
                webView.getSettings().setLoadWithOverviewMode(true);
                webView.getSettings().setSupportZoom(false);
                webView.getSettings().setBuiltInZoomControls(false);
                webView.getSettings().setDisplayZoomControls(false);
                webView.setInitialScale(0);
            }
        }
        cookies.flush();
    }
}
