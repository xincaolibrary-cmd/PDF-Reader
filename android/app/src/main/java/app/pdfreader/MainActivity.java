package app.pdfreader;

import android.app.ActivityManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintDocumentInfo;
import android.print.PrintManager;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup.MarginLayoutParams;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.activity.ComponentActivity;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewAssetLoader;

import com.google.android.gms.auth.api.identity.AuthorizationClient;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.GoogleAuthUtil;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.Scope;

import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Shows the app's pages, which are packed inside it, and does what a page cannot: receive PDFs, save files and sign in to Google.
    This is the library window. A PDF with its own window is a DocumentActivity. */
public class MainActivity extends ComponentActivity {
    private static final String HOME = "https://" + WebViewAssetLoader.DEFAULT_DOMAIN + "/www/";
    private static final Scope DRIVE = new Scope("https://www.googleapis.com/auth/drive.file");

    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private WebView web;
    private boolean ready, full;
    private String book = ""; // the PDF this window shows, so Android can bring it back after closing the app
    private String waiting; // a PDF that arrived before the page was ready
    private int asked;      // which call from the page a system dialog belongs to
    private ValueCallback<Uri[]> chooser;
    private File out;
    private OutputStream outStream;

    private final ActivityResultLauncher<Intent> pick = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), r -> {
        Uri[] got = null;
        Intent d = r.getData();
        if (r.getResultCode() == RESULT_OK && d != null) {
            if (d.getClipData() != null) {
                got = new Uri[d.getClipData().getItemCount()];
                for (int i = 0; i < got.length; i++) got[i] = d.getClipData().getItemAt(i).getUri();
            } else if (d.getData() != null) got = new Uri[]{d.getData()};
        }
        if (chooser != null) chooser.onReceiveValue(got);
        chooser = null;
    });
    private final ActivityResultLauncher<Intent> keep = registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), r -> {
        Uri to = r.getResultCode() == RESULT_OK && r.getData() != null ? r.getData().getData() : null;
        int id = asked;
        if (to == null) { reply(id, null, "declined"); return; }
        io.execute(() -> {
            try (InputStream in = new FileInputStream(out); OutputStream o = getContentResolver().openOutputStream(to, "wt")) {
                copy(in, o);
                reply(id, null, "saved");
            } catch (Exception e) { reply(id, "The file could not be saved there.", null); }
            finally { out.delete(); }
        });
    });
    private final ActivityResultLauncher<IntentSenderRequest> consent = registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), r -> {
        try { answer(asked, Identity.getAuthorizationClient(this).getAuthorizationResultFromIntent(r.getData())); }
        catch (Exception e) { reply(asked, "signin", null); }
    });

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        EdgeToEdge.enable(this);
        web = new WebView(this);
        setContentView(web);
        bars();
        ViewCompat.setOnApplyWindowInsetsListener(web, (v, in) -> {
            Insets i = in.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            MarginLayoutParams p = (MarginLayoutParams) v.getLayoutParams();
            p.setMargins(i.left, i.top, i.right, i.bottom);
            v.setLayoutParams(p);
            return WindowInsetsCompat.CONSUMED;
        });

        File inbox = new File(getCacheDir(), "inbox");
        clear(inbox); // only what is old: another window may be reading its PDF from here
        clear(getCacheDir());
        inbox.mkdirs();
        WebViewAssetLoader files = new WebViewAssetLoader.Builder()
                .addPathHandler("/inbox/", new WebViewAssetLoader.InternalStoragePathHandler(this, inbox))
                .addPathHandler("/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true); // lets the page read PDFs the person picked
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "Native");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return files.shouldInterceptRequest(r.getUrl()); }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (r.getUrl().toString().startsWith(HOME)) return false;
                browse(r.getUrl()); // links inside PDFs open in the browser, never in here
                return true;
            }
            @Override public boolean onRenderProcessGone(WebView v, android.webkit.RenderProcessGoneDetail d) { recreate(); return true; }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = cb;
                String want = String.join(",", p.getAcceptTypes());
                boolean pdf = want.contains("pdf"), image = want.contains("image/"); // backups and certificates have no type that every file app agrees on
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(pdf ? "application/pdf" : image ? "image/*" : "*/*")
                        .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try { pick.launch(i); } catch (ActivityNotFoundException e) { chooser = null; return false; }
                return true;
            }
        });
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                web.evaluateJavascript("window.goBack ? goBack() : false", used -> { if (!"true".equals(used)) leaveWindow(); });
            }
        });
        book = state != null ? state.getString("book", "") : wanted(getIntent());
        web.loadUrl(HOME + "index.html" + (book.isEmpty() ? "" : "?book=" + book));
        if (state == null) receive(getIntent());
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i);
        String id = wanted(i);
        if (id.isEmpty()) receive(i); else if (!id.equals(book)) web.evaluateJavascript("window.openBook && openBook('" + id + "')", null); // asked for again after going back to the library here
    }
    @Override public void onConfigurationChanged(Configuration c) { super.onConfigurationChanged(c); bars(); }
    @Override protected void onDestroy() { web.destroy(); io.shutdown(); super.onDestroy(); }

    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); b.putString("book", book); }
    /** Back on the library page. */
    protected void leaveWindow() { moveTaskToBack(true); }

    private void bars() { // icons in the status bar stay readable in light and dark
        boolean dark = (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        ((View) web.getParent()).setBackgroundColor(Color.parseColor(dark ? "#232529" : "#FFFFFF"));
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), web);
        c.setAppearanceLightStatusBars(!dark);
        c.setAppearanceLightNavigationBars(!dark);
    }

    /** The PDF from the library that a new window was opened for. */
    private static String wanted(Intent i) {
        Uri u = i == null ? null : i.getData();
        String id = u != null && "pdfreader".equals(u.getScheme()) && "book".equals(u.getHost()) ? String.valueOf(u.getLastPathSegment()) : "";
        return id.matches("[0-9a-f]{8,64}") ? id : "";
    }
    /** A PDF from "Open with" or Share: take a private copy, then tell the page where it is. */
    private void receive(Intent i) {
        if (i == null) return;
        Uri u = Intent.ACTION_VIEW.equals(i.getAction()) ? i.getData()
                : Intent.ACTION_SEND.equals(i.getAction()) ? (Uri) i.getParcelableExtra(Intent.EXTRA_STREAM) : null;
        if (u == null) return;
        // another app must not be able to point this one at its own private files
        if (!"content".equals(u.getScheme()) || String.valueOf(u.getAuthority()).startsWith(getPackageName())) return;
        io.execute(() -> {
            String name = "Document.pdf";
            try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                if (c != null && c.moveToFirst() && c.getString(0) != null) name = c.getString(0);
            } catch (Exception ignored) { }
            String file = UUID.randomUUID() + ".pdf";
            try (InputStream in = getContentResolver().openInputStream(u); OutputStream o = new FileOutputStream(new File(getCacheDir(), "inbox/" + file))) {
                copy(in, o);
            } catch (Exception e) { file = "missing"; }
            String call = "openIncoming('/inbox/" + file + "'," + JSONObject.quote(name) + ")";
            runOnUiThread(() -> { if (ready) web.evaluateJavascript(call, null); else waiting = call; });
        });
    }

    private void browse(Uri u) {
        if (!List.of("https", "http", "mailto").contains(String.valueOf(u.getScheme()))) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException ignored) { }
    }
    private void reply(int id, String error, String value) {
        runOnUiThread(() -> web.evaluateJavascript("nativeReply(" + id + "," + (error == null ? "null" : JSONObject.quote(error)) + "," + (value == null ? "null" : JSONObject.quote(value)) + ")", null));
    }
    private void answer(int id, AuthorizationResult r) {
        if (r.getAccessToken() != null) reply(id, null, r.getAccessToken()); else reply(id, "signin", null);
    }
    private static void copy(InputStream in, OutputStream o) throws java.io.IOException {
        byte[] b = new byte[65536];
        for (int n; (n = in.read(b)) > 0; ) o.write(b, 0, n);
    }
    private static void clear(File dir) {
        File[] all = dir.listFiles();
        if (all != null) for (File f : all) if (f.isFile() && f.lastModified() < System.currentTimeMillis() - 86400000L) f.delete();
    }

    /** Gives Android the finished PDF to print. */
    private class PrintFile extends PrintDocumentAdapter {
        private final File file;
        private final String name;
        PrintFile(File file, String name) { this.file = file; this.name = name; }
        @Override public void onLayout(PrintAttributes was, PrintAttributes now, CancellationSignal stop, LayoutResultCallback done, Bundle extras) {
            if (stop.isCanceled()) done.onLayoutCancelled();
            else done.onLayoutFinished(new PrintDocumentInfo.Builder(name + ".pdf").setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).build(), false);
        }
        @Override public void onWrite(PageRange[] pages, ParcelFileDescriptor to, CancellationSignal stop, WriteResultCallback done) {
            io.execute(() -> {
                try (InputStream in = new FileInputStream(file); OutputStream o = new FileOutputStream(to.getFileDescriptor())) {
                    copy(in, o);
                    runOnUiThread(() -> done.onWriteFinished(new PageRange[]{PageRange.ALL_PAGES}));
                } catch (Exception e) { runOnUiThread(() -> done.onWriteFailed("The document could not be printed.")); }
            });
        }
        @Override public void onFinish() { file.delete(); }
    }

    /** What the page may ask for. Only the app's own pages are ever loaded here. */
    private class Bridge {
        @JavascriptInterface public void ready() {
            runOnUiThread(() -> { ready = true; if (waiting != null) web.evaluateJavascript(waiting, null); waiting = null; });
        }
        @JavascriptInterface public void openUrl(String url) { runOnUiThread(() -> browse(Uri.parse(url))); }
        /** Another window: a PDF from the library, or the library itself. Android brings a PDF's window to the front if it has one. */
        @JavascriptInterface public void openWindow(String id, boolean beside) {
            Uri u = Uri.parse(id.isEmpty() ? "pdfreader://library/" + UUID.randomUUID() : "pdfreader://book/" + id);
            Intent i = new Intent(MainActivity.this, DocumentActivity.class).setData(u).addFlags(Intent.FLAG_ACTIVITY_NEW_DOCUMENT | Intent.FLAG_ACTIVITY_NEW_TASK | (beside ? Intent.FLAG_ACTIVITY_LAUNCH_ADJACENT : 0));
            runOnUiThread(() -> startActivity(i));
        }
        /** Which PDF is open here: its title is the window's name in the list of recent apps. */
        @JavascriptInterface public void showing(String id, String title) {
            runOnUiThread(() -> { book = id; setTaskDescription(new ActivityManager.TaskDescription(title)); });
        }
        @JavascriptInterface public void fullScreen() {
            runOnUiThread(() -> {
                WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), web);
                c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                full = !full;
                if (full) c.hide(WindowInsetsCompat.Type.systemBars()); else c.show(WindowInsetsCompat.Type.systemBars());
            });
        }

        // A file on its way out: started, sent in pieces, then saved where the person chooses.
        @JavascriptInterface public void fileStart() throws Exception {
            if (outStream != null) outStream.close();
            if (out != null) out.delete();
            out = new File(getCacheDir(), "outgoing-" + UUID.randomUUID()); // each window has its own
            outStream = new FileOutputStream(out);
        }
        @JavascriptInterface public void filePart(String base64) throws Exception { outStream.write(Base64.decode(base64, Base64.DEFAULT)); }
        @JavascriptInterface public void fileSave(int id, String name, String type) throws Exception {
            outStream.close();
            outStream = null;
            runOnUiThread(() -> {
                asked = id;
                try { keep.launch(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(type).putExtra(Intent.EXTRA_TITLE, name)); }
                catch (ActivityNotFoundException e) { reply(id, "This tablet has no app for saving files.", null); }
            });
        }

        /** Opens Android's print window with the file that was just sent over. */
        @JavascriptInterface public void filePrint(int id, String name) throws Exception {
            outStream.close();
            outStream = null;
            File job = new File(getCacheDir(), "printing-" + UUID.randomUUID() + ".pdf");
            if (!out.renameTo(job)) { reply(id, "The document could not be printed.", null); return; }
            runOnUiThread(() -> {
                PrintManager m = (PrintManager) getSystemService(PRINT_SERVICE);
                if (m == null) { reply(id, "This tablet cannot print.", null); return; }
                m.print(name, new PrintFile(job, name), null);
                reply(id, null, "printing");
            });
        }

        /** A pass for the app's own files in Google Drive. Quiet once the person has agreed; it only shows a window when they tapped to sign in. */
        @JavascriptInterface public void googleToken(int id, boolean tapped, String stale) {
            AuthorizationClient c = Identity.getAuthorizationClient(MainActivity.this);
            Runnable ask = () -> c.authorize(AuthorizationRequest.builder().setRequestedScopes(List.of(DRIVE)).build())
                    .addOnSuccessListener(r -> {
                        if (!r.hasResolution()) answer(id, r);
                        else if (!tapped) reply(id, "signin", null);
                        else { asked = id; consent.launch(new IntentSenderRequest.Builder(r.getPendingIntent().getIntentSender()).build()); }
                    })
                    .addOnFailureListener(e -> reply(id, tapped ? "signin" : "offline", null));
            if (stale.isEmpty()) ask.run();
            else io.execute(() -> { // the old pass was refused: drop it, or Android hands out the same one again
                try { GoogleAuthUtil.clearToken(MainActivity.this, stale); } catch (Exception ignored) { }
                ask.run();
            });
        }
    }
}
