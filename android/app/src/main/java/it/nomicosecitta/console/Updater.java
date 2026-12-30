package it.nomicosecitta.console;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Locale;

/**
 * Gli aggiornamenti dalle release di GitHub: la versione sta nel tag (v1.17.0),
 * l'APK giusto per l'architettura del telefono accanto, gli hash in SHA256SUMS.txt.
 * L'APK si scrive direttamente in una sessione di PackageInstaller mentre si scarica:
 * niente file temporanei, e se l'hash non torna la sessione si butta senza installare.
 */
final class Updater {
    static final String ACTION_STATUS = "it.nomicosecitta.console.INSTALL_STATUS";

    private static final String LATEST = "https://api.github.com/repos/Pruzzo/giochi-da-salotto/releases/latest";
    private static final int CONNECT_TIMEOUT_MS = 5_000, READ_TIMEOUT_MS = 15_000;

    /** Una release più recente di quella installata. */
    static final class Release {
        final String version, apkName, apkUrl, sumsUrl;
        final long size;

        Release(String version, String apkName, String apkUrl, long size, String sumsUrl) {
            this.version = version;
            this.apkName = apkName;
            this.apkUrl = apkUrl;
            this.size = size;
            this.sumsUrl = sumsUrl;
        }

        int megabytes() {
            return (int) Math.max(1, Math.round(size / 1_048_576.0));
        }
    }

    interface Progress {
        void onProgress(int percent);
    }

    /** Il file scaricato non corrisponde a SHA256SUMS.txt. */
    static final class CorruptException extends IOException {
        CorruptException() { super("hash diverso da SHA256SUMS.txt"); }
    }

    private Updater() {}

    /** L'ultima release, se è più recente di questa; null se questa è già l'ultima. Lancia senza internet. */
    static Release latest() throws Exception {
        JSONObject release = new JSONObject(new String(get(LATEST), StandardCharsets.UTF_8));
        String version = release.getString("tag_name").replaceFirst("^v", "");
        if (compare(version, BuildConfig.VERSION_NAME) <= 0) return null;

        JSONArray assets = release.getJSONArray("assets");
        String sumsUrl = null;
        JSONObject apk = null;
        int apkRank = Integer.MAX_VALUE;
        for (int i = 0; i < assets.length(); i++) {
            JSONObject a = assets.getJSONObject(i);
            String name = a.getString("name");
            if (name.equals("SHA256SUMS.txt")) sumsUrl = a.getString("browser_download_url");
            int rank = rank(name);
            if (rank < apkRank) { apk = a; apkRank = rank; }
        }
        // Senza hash non si installa: meglio nessun aggiornamento che un APK non verificato.
        if (apk == null || sumsUrl == null) return null;
        return new Release(version, apk.getString("name"), apk.getString("browser_download_url"), apk.getLong("size"), sumsUrl);
    }

    /**
     * Quanto va bene un APK per questo dispositivo: 0 per la prima architettura che supporta,
     * via via di più per le altre, l'universale per ultimo. MAX_VALUE se non è un APK adatto.
     */
    private static int rank(String name) {
        if (!name.endsWith(".apk")) return Integer.MAX_VALUE;
        String[] abis = Build.SUPPORTED_ABIS;
        for (int i = 0; i < abis.length; i++) {
            if (name.endsWith("-" + abis[i] + ".apk")) return i;
        }
        return name.endsWith("-universal.apk") ? abis.length : Integer.MAX_VALUE;
    }

    /** Confronta due versioni a numeri (1.9.5 < 1.16.0). Una di prova viene prima di quella definitiva (1.23.0-alfa.1 < 1.23.0). */
    static int compare(String a, String b) {
        String[] x = a.split("-", 2), y = b.split("-", 2);
        int c = compareNumbers(x[0], y[0]);
        if (c != 0) return c;
        if (x.length != y.length) return x.length > y.length ? -1 : 1;
        return x.length == 1 ? 0 : compareNumbers(x[1], y[1]);
    }

    private static int compareNumbers(String a, String b) {
        String[] x = a.split("[.-]"), y = b.split("[.-]");
        for (int i = 0; i < Math.max(x.length, y.length); i++) {
            int p = i < x.length ? number(x[i]) : 0, q = i < y.length ? number(y[i]) : 0;
            if (p != q) return Integer.compare(p, q);
        }
        return 0;
    }

    private static int number(String s) {
        try { return Integer.parseInt(s); } catch (NumberFormatException e) { return 0; }
    }

    /**
     * Scarica l'APK in una sessione di installazione, ne controlla l'hash e la consegna ad Android,
     * che chiede conferma all'utente. L'esito arriva a MainActivity come ACTION_STATUS.
     */
    static void install(Context context, Release release, Progress progress) throws Exception {
        String expected = expectedHash(release);
        PackageInstaller installer = context.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(context.getPackageName());
        params.setSize(release.size);
        int id = installer.createSession(params);
        PackageInstaller.Session session = installer.openSession(id);
        boolean committed = false;
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            HttpURLConnection c = open(release.apkUrl);
            try (InputStream in = c.getInputStream(); OutputStream out = session.openWrite("base.apk", 0, release.size)) {
                byte[] buf = new byte[64 * 1024];
                long done = 0;
                int last = -1, n;
                while ((n = in.read(buf)) > 0) {
                    if (Thread.interrupted()) throw new InterruptedException();
                    out.write(buf, 0, n);
                    sha.update(buf, 0, n);
                    done += n;
                    int percent = (int) (done * 100 / Math.max(1, release.size));
                    if (percent != last) { progress.onProgress(Math.min(percent, 100)); last = percent; }
                }
                session.fsync(out);
            } finally {
                c.disconnect();
            }
            if (!hex(sha.digest()).equals(expected)) throw new CorruptException();

            Intent status = new Intent(context, MainActivity.class).setAction(ACTION_STATUS);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            session.commit(PendingIntent.getActivity(context, id, status, flags).getIntentSender());
            committed = true;
        } finally {
            if (!committed) session.abandon();
            session.close();
        }
    }

    /** La riga di SHA256SUMS.txt per questo APK: "hash  nome". */
    private static String expectedHash(Release release) throws IOException {
        String sums = new String(get(release.sumsUrl), StandardCharsets.UTF_8);
        for (String line : sums.split("\n")) {
            String[] parts = line.trim().split("\\s+\\*?");
            if (parts.length == 2 && parts[1].equals(release.apkName)) return parts[0].toLowerCase(Locale.ROOT);
        }
        throw new IOException(release.apkName + " non è in SHA256SUMS.txt");
    }

    private static byte[] get(String url) throws IOException {
        HttpURLConnection c = open(url);
        try (InputStream in = c.getInputStream()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toByteArray();
        } finally {
            c.disconnect();
        }
    }

    /** GitHub manda i file con un redirect https → https, che HttpURLConnection segue da sé. */
    private static HttpURLConnection open(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(CONNECT_TIMEOUT_MS);
        c.setReadTimeout(READ_TIMEOUT_MS);
        c.setRequestProperty("User-Agent", "giochi-da-salotto-android/" + BuildConfig.VERSION_NAME);
        if (url.startsWith("https://api.github.com/")) c.setRequestProperty("Accept", "application/vnd.github+json");
        int code = c.getResponseCode();
        if (code != 200) {
            c.disconnect();
            throw new IOException("HTTP " + code + " da " + url);
        }
        return c;
    }

    private static String hex(byte[] bytes) {
        StringBuilder s = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) s.append(String.format(Locale.ROOT, "%02x", b));
        return s.toString();
    }
}
