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
            }
        }
        cookies.flush();
    }
}
