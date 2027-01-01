package com.myjournal.rust

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.webkit.MimeTypeMap
import androidx.core.content.FileProvider
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import java.io.File
import java.util.UUID

@InvokeArg
class ImportArgs {
  lateinit var uri: String
  lateinit var folder: String
}

@InvokeArg
class ExportArgs {
  lateinit var path: String
  lateinit var uri: String
}

@InvokeArg
class OpenFileArgs {
  lateinit var path: String
}

/** Copies chosen files into and out of the app, and opens its documents in other apps. */
@TauriPlugin
class FilesPlugin(private val activity: Activity) : Plugin(activity) {
  @Command
  fun importFile(invoke: Invoke) {
    try {
      val args = invoke.parseArgs(ImportArgs::class.java)
      val uri = Uri.parse(args.uri)
      // Documents are kept; pictures and backups are copied on from the cache.
      val root = if (args.folder == "documents") activity.filesDir else activity.cacheDir
      val folder = File(root, "${args.folder}/${UUID.randomUUID()}")
      folder.mkdirs()
      val target = File(folder, nameOf(uri))
      activity.contentResolver.openInputStream(uri)!!.use { input ->
        target.outputStream().use { input.copyTo(it) }
      }
      invoke.resolve(JSObject().put("path", target.absolutePath))
    } catch (ex: Exception) {
      invoke.reject(ex.message)
    }
  }

  @Command
  fun exportFile(invoke: Invoke) {
    try {
      val args = invoke.parseArgs(ExportArgs::class.java)
      activity.contentResolver.openOutputStream(Uri.parse(args.uri), "wt")!!.use { output ->
        File(args.path).inputStream().use { it.copyTo(output) }
      }
      invoke.resolve()
    } catch (ex: Exception) {
      invoke.reject(ex.message)
    }
  }

  @Command
  fun openFile(invoke: Invoke) {
    try {
      val file = File(invoke.parseArgs(OpenFileArgs::class.java).path)
      val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", file)
      val type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(file.extension.lowercase()) ?: "*/*"
      val view = Intent(Intent.ACTION_VIEW)
        .setDataAndType(uri, type)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      activity.startActivity(Intent.createChooser(view, file.name))
      invoke.resolve()
    } catch (ex: Exception) {
      invoke.reject(ex.message)
    }
  }

  private fun nameOf(uri: Uri): String {
    var name: String? = null
    activity.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
      if (it.moveToFirst()) name = it.getString(0)
    }
    var safe = (name ?: uri.lastPathSegment ?: "file").substringAfterLast('/')
    if (safe.isBlank() || safe == "." || safe == "..") safe = "file"
    if (!safe.contains('.')) {
      val extension = MimeTypeMap.getSingleton().getExtensionFromMimeType(activity.contentResolver.getType(uri))
      if (extension != null) safe = "$safe.$extension"
    }
    return safe
  }
}
