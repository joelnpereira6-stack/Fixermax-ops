package expo.modules.fixermaxnative

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

class FixermaxNativeModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  /** Content link for a file in the app's cache or files folder (shared through expo-file-system's provider). */
  private fun contentUri(fileUrl: String): Uri {
    val path = Uri.parse(fileUrl).path ?: throw IllegalArgumentException("Bad file path")
    val file = File(path)
    if (!file.exists()) throw IllegalArgumentException("File not found")
    return FileProvider.getUriForFile(context, context.packageName + ".FileSystemFileProvider", file)
  }

  private fun installed(pkg: String): Boolean = try {
    if (Build.VERSION.SDK_INT >= 33) context.packageManager.getPackageInfo(pkg, PackageManager.PackageInfoFlags.of(0))
    else @Suppress("DEPRECATION") context.packageManager.getPackageInfo(pkg, 0)
    true
  } catch (e: PackageManager.NameNotFoundException) {
    false
  }

  override fun definition() = ModuleDefinition {
    Name("FixermaxNative")

    /**
     * Opens WhatsApp straight in the customer's chat with the PDF attached and the message typed.
     * phone: digits with country code, e.g. 919847012345. Returns "ok", or "no_whatsapp" if neither app is installed.
     */
    Function("sendFileToWhatsApp") { fileUrl: String, phone: String, text: String, mimeType: String ->
      val pkg = listOf("com.whatsapp", "com.whatsapp.w4b").firstOrNull { installed(it) } ?: return@Function "no_whatsapp"
      val uri = contentUri(fileUrl)
      val intent = Intent(Intent.ACTION_SEND).apply {
        setPackage(pkg)
        type = mimeType
        putExtra(Intent.EXTRA_STREAM, uri)
        putExtra(Intent.EXTRA_TEXT, text)
        putExtra("jid", phone.filter { it.isDigit() } + "@s.whatsapp.net")
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.grantUriPermission(pkg, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
      context.startActivity(intent)
      "ok"
    }

    /** Which WhatsApp apps are on this phone: "com.whatsapp" and/or "com.whatsapp.w4b" (Business). */
    Function("whatsAppApps") {
      listOf("com.whatsapp", "com.whatsapp.w4b").filter { installed(it) }
    }

    /**
     * Opens the customer's chat in the chosen WhatsApp with an optional picture and the message typed. The user presses Send.
     * fileUrl: "" for a message without a picture. phone: digits with country code. Returns "ok" or "no_whatsapp".
     */
    Function("openWhatsAppChat") { pkg: String, fileUrl: String, phone: String, text: String ->
      if (pkg !in listOf("com.whatsapp", "com.whatsapp.w4b") || !installed(pkg)) return@Function "no_whatsapp"
      val digits = phone.filter { it.isDigit() }
      val intent = if (fileUrl.isEmpty()) {
        Intent(Intent.ACTION_VIEW, Uri.parse("https://api.whatsapp.com/send?phone=" + digits + "&text=" + Uri.encode(text)))
      } else {
        val uri = contentUri(fileUrl)
        context.grantUriPermission(pkg, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        Intent(Intent.ACTION_SEND).apply {
          type = "image/jpeg"
          putExtra(Intent.EXTRA_STREAM, uri)
          if (text.isNotEmpty()) putExtra(Intent.EXTRA_TEXT, text)
          putExtra("jid", digits + "@s.whatsapp.net")
          addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
      }
      intent.setPackage(pkg)
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
      "ok"
    }

    /**
     * Opens Android's installer for a downloaded APK. Returns "ok", or "needs_permission" after opening the
     * "Install unknown apps" setting for this app (the user turns it on once, then taps Update again).
     */
    Function("installApk") { fileUrl: String ->
      if (Build.VERSION.SDK_INT >= 26 && !context.packageManager.canRequestPackageInstalls()) {
        val settings = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + context.packageName))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(settings)
        return@Function "needs_permission"
      }
      val uri = contentUri(fileUrl)
      val intent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(uri, "application/vnd.android.package-archive")
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
      }
      context.startActivity(intent)
      "ok"
    }
  }
}
