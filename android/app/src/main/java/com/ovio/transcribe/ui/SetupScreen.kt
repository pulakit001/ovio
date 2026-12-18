package com.ovio.transcribe.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.Language
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ovio.transcribe.DownloadUi
import com.ovio.transcribe.MainViewModel
import com.ovio.transcribe.ModelStatus
import com.ovio.transcribe.ui.theme.LocalOvio
import java.util.Locale

/** Bundled speech models (Qwen3-ASR + Parakeet) and Silero VAD, shown in Settings. */
@Composable
fun ModelSetupSection(vm: MainViewModel) {
    val pal = LocalOvio.current
    val statuses by vm.modelStatuses.collectAsState()
    val vadReady by vm.vadReady.collectAsState()
    val selected by vm.selectedModelId.collectAsState()
    val download by vm.download.collectAsState()
    val bundled by vm.bundled.collectAsState()
    val anyDownloading = download != null || bundled != null

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Text(
            text = "Qwen3-ASR (Hindi, Hinglish) and Parakeet (English, European languages) " +
                "come bundled inside the app. On first launch they are unpacked to phone " +
                "storage once, then transcription and notes work fully offline.",
            fontSize = 13.sp,
            lineHeight = 18.sp,
            color = pal.mute,
            modifier = Modifier.padding(horizontal = 4.dp, vertical = 2.dp),
        )

        val bundleUi = bundled
        if (bundleUi != null) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(24.dp))
                    .background(pal.panel)
                    .padding(16.dp),
            ) {
                Text(
                    text = "Preparing bundled models",
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Medium,
                    color = pal.ink,
                )
                Text(
                    text = bundleUi.label,
                    fontSize = 12.5.sp,
                    color = pal.mute,
                    modifier = Modifier.padding(top = 2.dp),
                )
                val fraction = bundleUi.fraction
                if (fraction != null) {
                    Spacer(Modifier.height(10.dp))
                    Box(
                        Modifier
                            .fillMaxWidth()
                            .height(4.dp)
                            .clip(RoundedCornerShape(4.dp))
                            .background(pal.ink.copy(alpha = 0.15f)),
                    ) {
                        Box(
                            Modifier
                                .fillMaxWidth(fraction.coerceIn(0f, 1f))
                                .height(4.dp)
                                .clip(RoundedCornerShape(4.dp))
                                .background(pal.ink),
                        )
                    }
                    Text(
                        text = "${(fraction * 100).toInt()}%",
                        fontSize = 12.5.sp,
                        color = pal.ink,
                        modifier = Modifier.padding(top = 6.dp),
                    )
                } else {
                    Row(
                        modifier = Modifier.padding(top = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            strokeWidth = 2.dp,
                            color = pal.ink,
                        )
                        Spacer(Modifier.width(10.dp))
                        Text("Copying from the app package…", fontSize = 12.5.sp, color = pal.mute)
                    }
                }
            }
        }

        statuses.forEach { status ->
            ModelRow(
                status = status,
                selected = selected == status.option.id,
                anyDownloading = anyDownloading,
                downloadUi = download?.takeIf { it.optionId == status.option.id },
                onSelect = { vm.selectModel(status.option.id) },
                onDownload = { vm.downloadModel(status.option) },
                onDelete = { vm.deleteModel(status.option) },
            )
        }
        VadRow(ready = vadReady, busy = bundled != null)
    }
}

@Composable
private fun ModelRow(
    status: ModelStatus,
    selected: Boolean,
    anyDownloading: Boolean,
    downloadUi: DownloadUi?,
    onSelect: () -> Unit,
    onDownload: () -> Unit,
    onDelete: () -> Unit,
) {
    val pal = LocalOvio.current
    val option = status.option
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(24.dp))
            .background(pal.panel)
            .padding(16.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(
                imageVector = Icons.Outlined.Language,
                contentDescription = null,
                tint = if (selected) pal.ink else pal.mute,
                modifier = Modifier.size(20.dp),
            )
            Spacer(Modifier.width(8.dp))
            Text(
                text = option.displayName,
                fontSize = 16.sp,
                fontWeight = FontWeight.Medium,
                color = pal.ink,
                modifier = Modifier.weight(1f),
            )
            if (status.downloaded) {
                Icon(
                    imageVector = Icons.Outlined.CheckCircle,
                    contentDescription = "Ready",
                    tint = pal.ink,
                    modifier = Modifier.size(22.dp),
                )
            }
        }
        Spacer(Modifier.height(6.dp))
        Text(text = option.languages, fontSize = 14.sp, color = pal.ink.copy(alpha = 0.85f))
        Text(text = option.subtitle, fontSize = 12.5.sp, color = pal.mute)
        Spacer(Modifier.height(4.dp))
        if (status.downloaded) {
            Text(
                text = "In this app · ${formatBytes(status.sizeBytes)} · ready offline",
                fontSize = 12.5.sp,
                color = pal.mute,
            )
        } else {
            Text(
                text = "Bundled · not unpacked yet · ${formatBytes(option.approximateSizeBytes)}",
                fontSize = 12.5.sp,
                color = pal.mute,
            )
        }
        Spacer(Modifier.height(12.dp))

        when {
            downloadUi != null && downloadUi.error == null -> {
                val fraction = downloadUi.fraction
                if (fraction != null) {
                    Box(
                        Modifier
                            .fillMaxWidth()
                            .height(4.dp)
                            .clip(RoundedCornerShape(4.dp))
                            .background(pal.ink.copy(alpha = 0.15f)),
                    ) {
                        Box(
                            Modifier
                                .fillMaxWidth(fraction.coerceIn(0f, 1f))
                                .height(4.dp)
                                .clip(RoundedCornerShape(4.dp))
                                .background(pal.ink),
                        )
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = "${downloadUi.label} · ${(fraction * 100).toInt()}%",
                        fontSize = 12.5.sp,
                        color = pal.ink,
                    )
                } else {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            strokeWidth = 2.dp,
                            color = pal.ink,
                        )
                        Spacer(Modifier.width(10.dp))
                        Text(
                            text = downloadUi.label.ifBlank { "Downloading…" },
                            fontSize = 12.5.sp,
                            color = pal.ink,
                        )
                    }
                }
            }

            downloadUi != null && downloadUi.error != null -> {
                Text(text = downloadUi.error, fontSize = 12.5.sp, color = pal.rec)
                Text(
                    text = "Retry",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Medium,
                    color = pal.ink,
                    modifier = Modifier
                        .padding(top = 8.dp)
                        .clip(RoundedCornerShape(99.dp))
                        .border(1.dp, pal.ink, RoundedCornerShape(99.dp))
                        .clickable(onClick = onDownload)
                        .padding(horizontal = 16.dp, vertical = 8.dp),
                )
            }

            status.downloaded -> {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (selected) {
                        Text(
                            text = "Selected",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Medium,
                            color = pal.ink,
                        )
                    } else {
                        Text(
                            text = "Use this model",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Medium,
                            color = pal.ink,
                            modifier = Modifier
                                .clip(RoundedCornerShape(99.dp))
                                .border(1.dp, pal.ink, RoundedCornerShape(99.dp))
                                .clickable(onClick = onSelect)
                                .padding(horizontal = 16.dp, vertical = 8.dp),
                        )
                    }
                    Spacer(Modifier.weight(1f))
                    if (!option.bundled) {
                        Text(
                            text = "Remove",
                            fontSize = 14.sp,
                            color = pal.rec,
                            modifier = Modifier
                                .clip(RoundedCornerShape(99.dp))
                                .clickable(onClick = onDelete)
                                .padding(horizontal = 8.dp, vertical = 8.dp),
                        )
                    }
                }
            }

            else -> {
                val canRestore = !anyDownloading
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(99.dp))
                        .background(pal.ink.copy(alpha = if (canRestore) 1f else 0.35f))
                        .clickable(enabled = canRestore, onClick = onDownload)
                        .padding(horizontal = 20.dp, vertical = 12.dp),
                ) {
                    Text(
                        text = "Restore bundled model",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Medium,
                        color = pal.bg,
                    )
                }
                if (anyDownloading) {
                    Text(
                        text = "Preparing models first…",
                        fontSize = 12.sp,
                        color = pal.mute,
                        modifier = Modifier.padding(top = 6.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun VadRow(ready: Boolean, busy: Boolean) {
    val pal = LocalOvio.current
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(24.dp))
            .background(pal.panel.copy(alpha = 0.7f))
            .padding(14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(text = "Silero VAD", fontSize = 15.sp, fontWeight = FontWeight.Medium, color = pal.ink)
            Text(
                text = "644 KB voice-activity model that splits speech into clean segments. " +
                    "Bundled with the app.",
                fontSize = 12.sp,
                lineHeight = 16.sp,
                color = pal.mute,
            )
        }
        Spacer(Modifier.width(10.dp))
        when {
            ready -> Icon(
                imageVector = Icons.Outlined.CheckCircle,
                contentDescription = "Ready",
                tint = pal.ink,
                modifier = Modifier.size(22.dp),
            )
            busy -> CircularProgressIndicator(
                modifier = Modifier.size(18.dp),
                strokeWidth = 2.dp,
                color = pal.ink,
            )
            else -> Box(
                Modifier
                    .size(8.dp)
                    .clip(CircleShape)
                    .background(pal.mute),
            )
        }
    }
}

private fun formatBytes(bytes: Long): String =
    String.format(Locale.US, "%.0f MB", bytes / 1_048_576.0)
