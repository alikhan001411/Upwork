package com.example.util

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import androidx.core.content.FileProvider
import com.example.model.DigitalProduct
import java.io.File
import java.io.FileOutputStream

object PdfExporter {
    private const val PAGE_WIDTH = 595
    private const val PAGE_HEIGHT = 842
    private const val MARGIN = 44f

    fun exportAndShareProductPdf(context: Context, product: DigitalProduct): Result<Unit> = runCatching {
        val exportDir = File(context.cacheDir, "exports").apply { mkdirs() }
        val safeName = product.title
            .replace(Regex("[^a-zA-Z0-9_\\-]"), "_")
            .take(48)
            .ifBlank { "GigForge_Deliverable" }
        val outFile = File(exportDir, "$safeName.pdf")

        val document = PdfDocument()
        try {
            val titlePaint = Paint().apply {
                color = Color.parseColor("#0B3B2B")
                textSize = 19f
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            }
            val metaPaint = Paint().apply {
                color = Color.parseColor("#4B5563")
                textSize = 10.5f
            }
            val bodyPaint = Paint().apply {
                color = Color.parseColor("#111827")
                textSize = 11.5f
            }
            val dividerPaint = Paint().apply {
                color = Color.parseColor("#10B981")
                strokeWidth = 2f
            }

            var pageNum = 1
            var page = document.startPage(PdfDocument.PageInfo.Builder(PAGE_WIDTH, PAGE_HEIGHT, pageNum).create())
            var canvas = page.canvas
            var y = 52f

            fun newPageIfNeeded(nextHeight: Float) {
                if (y + nextHeight > PAGE_HEIGHT - MARGIN) {
                    document.finishPage(page)
                    pageNum += 1
                    page = document.startPage(PdfDocument.PageInfo.Builder(PAGE_WIDTH, PAGE_HEIGHT, pageNum).create())
                    canvas = page.canvas
                    y = 52f
                }
            }

            fun drawWrappedText(text: String, paint: Paint, lineHeight: Float) {
                val maxWidth = PAGE_WIDTH - (MARGIN * 2)
                for (paragraph in text.split("\n")) {
                    if (paragraph.isBlank()) {
                        y += lineHeight * 0.6f
                        continue
                    }
                    val words = paragraph.split(" ")
                    val line = StringBuilder()
                    for (word in words) {
                        val candidate = if (line.isEmpty()) word else "$line $word"
                        if (paint.measureText(candidate) > maxWidth) {
                            newPageIfNeeded(lineHeight)
                            canvas.drawText(line.toString(), MARGIN, y, paint)
                            y += lineHeight
                            line.clear()
                            line.append(word)
                        } else {
                            line.clear()
                            line.append(candidate)
                        }
                    }
                    if (line.isNotEmpty()) {
                        newPageIfNeeded(lineHeight)
                        canvas.drawText(line.toString(), MARGIN, y, paint)
                        y += lineHeight
                    }
                }
            }

            drawWrappedText(product.title, titlePaint, 24f)
            y += 4f
            val metaLine = buildString {
                append("Type: ${product.productType}")
                if (product.targetClient.isNotBlank()) append("  |  Client: ${product.targetClient}")
                append("  |  Suggested Value: $${product.suggestedPriceUsd}")
            }
            drawWrappedText(metaLine, metaPaint, 15f)
            y += 6f
            canvas.drawLine(MARGIN, y, PAGE_WIDTH - MARGIN, y, dividerPaint)
            y += 18f

            if (product.summary.isNotBlank()) {
                drawWrappedText(product.summary, metaPaint, 16f)
                y += 10f
            }

            if (product.highlights.isNotEmpty()) {
                drawWrappedText("Key Highlights:", titlePaint.apply { textSize = 13f }, 18f)
                product.highlights.forEach { hl ->
                    drawWrappedText("• $hl", bodyPaint, 16f)
                }
                y += 10f
            }

            drawWrappedText(product.fullContent, bodyPaint, 16.5f)
            document.finishPage(page)

            FileOutputStream(outFile).use { fos ->
                document.writeTo(fos)
            }
        } finally {
            document.close()
        }

        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            outFile
        )
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "application/pdf"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, product.title)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(shareIntent, "Share Deliverable PDF"))
    }

    fun shareBitmap(context: Context, bitmap: Bitmap, title: String): Result<Unit> = runCatching {
        val exportDir = File(context.cacheDir, "exports").apply { mkdirs() }
        val safeName = title.replace(Regex("[^a-zA-Z0-9_\\-]"), "_").take(40).ifBlank { "GigCover" }
        val outFile = File(exportDir, "$safeName.png")
        FileOutputStream(outFile).use { fos ->
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, fos)
        }
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", outFile)
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "image/png"
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(shareIntent, "Share Gig Thumbnail"))
    }
}
