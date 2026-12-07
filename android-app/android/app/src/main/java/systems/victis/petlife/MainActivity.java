package systems.victis.petlife;

import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Plugins must be registered before the bridge starts in super.onCreate.
        registerPlugin(SaveFilePlugin.class);
        registerPlugin(PetPlugin.class);
        registerPlugin(PrintPlugin.class);
        keepAction(getIntent());
        super.onCreate(savedInstanceState);

        // Back button: give the page a chance to handle it first (it can listen for
        // the "victisandroidback" event and call preventDefault, for example to close
        // a sheet). If the page doesn't, go back in WebView history when there is any,
        // otherwise send the app to the background like a normal Android app's home
        // screen, keeping it running so nothing on screen is lost.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                if (webView == null) {
                    moveTaskToBack(true);
                    return;
                }
                webView.evaluateJavascript(
                    "(function(){try{return window.__victisAndroidBack?window.__victisAndroidBack():false;}catch(e){return false;}})()",
                    (result) -> {
                        if ("true".equals(result)) {
                            return;
                        }
                        if (webView.canGoBack()) {
                            webView.goBack();
                        } else {
                            moveTaskToBack(true);
                        }
                    }
                );
            }
        });
    }

    // A reminder's tap opens the app with an action (which screen to show).
    // It waits here until the page asks for it (PetPlugin.takeAction).
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (keepAction(intent)) {
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (webView != null) {
                webView.post(() -> webView.evaluateJavascript(
                    "(function(){try{window.__petAction&&window.__petAction();}catch(e){}})()", null));
            }
        }
    }

    private boolean keepAction(Intent intent) {
        if (intent == null) return false;
        String action = intent.getStringExtra(PetStore.EXTRA_ACTION);
        if (action == null) return false;
        intent.removeExtra(PetStore.EXTRA_ACTION);
        PetPlugin.setPendingAction(action);
        return true;
    }
}
