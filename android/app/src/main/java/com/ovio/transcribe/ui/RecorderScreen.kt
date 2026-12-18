package com.ovio.transcribe.ui

import android.Manifest
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.outlined.Mic
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.ovio.transcribe.EngineState
import com.ovio.transcribe.MainViewModel
import com.ovio.transcribe.ui.theme.LocalOvio
import kotlinx.coroutines.delay
import kotlin.math.max

@Composable
fun RecorderScreen(
    vm: MainViewModel,
    initialFolderId: String?,
    onClose: () -> Unit,
    onSaved: (String) -> Unit,
    onOpenSettings: () -> Unit,
) {
    val pal = LocalOvio.current
    val context = LocalContext.current

    val folders by vm.folders.collectAsState()
    val recording by vm.recording.collectAsState()
    val transcript by vm.transcript.collectAsState()
    val amplitudes by vm.amplitudes.collectAsState()
    val engineState by vm.engineState.collectAsState()
    val elapsed by vm.elapsedSeconds.collectAsState()
    val selectedModel by vm.selectedModelId.collectAsState()
    val bundled by vm.bundled.collectAsState()
    val cfg by vm.cfg.collectAsState()

    var micGranted by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
                android.content.pm.PackageManager.PERMISSION_GRANTED
        )
    }
    var pickedFolder by remember {
        mutableStateOf(initialFolderId ?: folders.firstOrNull()?.id ?: "")
    }
    var recordingName by remember { mutableStateOf("") }
    var hidden by remember { mutableStateOf(false) }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        micGranted = granted
        if (granted) vm.toggleRecording(true)
    }

    LaunchedEffect(Unit) {
        vm.clearTranscript()
    }

    val canSave = transcript.confirmedSegments.isNotEmpty() || transcript.pendingText.isNotBlank()
    val transcriptScroll = rememberScrollState()

    LaunchedEffect(transcript.confirmedSegments.size, transcript.pendingText) {
        transcriptScroll.animateScrollTo(transcriptScroll.maxValue)
    }

    // Hidden mode: the whole recorder UI is hidden. Only a tiny red dot is
    // shown at the bottom. Tap the dot to show the recorder again.
    BackHandler(enabled = hidden) { hidden = false }
    if (hidden) {
        HiddenRecorder(onShow = { hidden = false })
        return
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .ovioBg(pal),
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(horizontal = 20.dp)
                .padding(top = 12.dp, bottom = 28.dp),
        ) {
            // ---------------------------------------------------------- //
            // Top bar: close, status, save
            // ---------------------------------------------------------- //
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(44.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                CircleButton(
                    icon = Icons.Filled.Close,
                    bg = pal.panel,
                    fg = pal.ink,
                    contentDescription = "Close recorder",
                    onClick = {
                        if (recording) vm.toggleRecording(true)
                        onClose()
                    },
                    size = 44.dp,
                )
                StatusPill(
                    recording = recording,
                    paused = !recording && (elapsed > 0 || canSave),
                )
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(99.dp))
                            .border(1.dp, pal.ink.copy(alpha = 0.5f), RoundedCornerShape(99.dp))
                            .clickable { hidden = true }
                            .padding(horizontal = 12.dp, vertical = 7.dp),
                    ) {
                        Text(
                            text = "Hide",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Medium,
                            color = pal.ink,
                        )
                    }
                    Spacer(Modifier.width(4.dp))
                    Text(
                        text = "Save",
                        fontSize = 15.sp,
                        color = if (canSave) pal.ink else pal.mute,
                        modifier = Modifier
                            .clip(RoundedCornerShape(99.dp))
                            .clickable(enabled = canSave) {
                                if (recording) vm.toggleRecording(true)
                                val id = vm.saveRecording(pickedFolder, elapsed, recordingName)
                                if (id != null) onSaved(id)
                            }
                            .padding(horizontal = 6.dp, vertical = 10.dp),
                    )
                }
            }

            // ---------------------------------------------------------- //
            // Folder chips
            // ---------------------------------------------------------- //
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(top = 14.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                folders.forEach { folder ->
                    val sel = folder.id == pickedFolder
                    Box(
                        modifier = Modifier
                            .graphicsLayer {
                                alpha = if (sel) 1f else 0.55f
                                scaleX = if (sel) 1.04f else 1f
                                scaleY = if (sel) 1.04f else 1f
                            }
                            .clip(RoundedCornerShape(99.dp))
                            .background(folderColor(folder.color))
                            .then(
                                if (sel) Modifier.border(2.dp, pal.ink, RoundedCornerShape(99.dp))
                                else Modifier
                            )
                            .clickable { pickedFolder = folder.id }
                            .padding(horizontal = 15.dp, vertical = 8.dp),
                    ) {
                        Text(text = folder.name, fontSize = 14.sp, color = inkOn(folder.color))
                    }
                }
            }

            // ---------------------------------------------------------- //
            // Recording name
            // ---------------------------------------------------------- //
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 12.dp)
                    .height(46.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(pal.panel)
                    .padding(horizontal = 14.dp),
                contentAlignment = Alignment.CenterStart,
            ) {
                if (recordingName.isEmpty()) {
                    Text(
                        text = "Name this recording (optional)",
                        fontSize = 15.sp,
                        color = pal.mute,
                        maxLines = 1,
                    )
                }
                BasicTextField(
                    value = recordingName,
                    onValueChange = { recordingName = it.take(60) },
                    singleLine = true,
                    textStyle = TextStyle(color = pal.ink, fontSize = 15.sp),
                    cursorBrush = SolidColor(pal.ink),
                    modifier = Modifier.fillMaxWidth(),
                )
            }

            // ---------------------------------------------------------- //
            // Live transcript
            // ---------------------------------------------------------- //
            val words = remember(transcript.confirmedSegments) {
                transcript.confirmedSegments
                    .joinToString(" ")
                    .trim()
                    .split(" ")
                    .filter { it.isNotEmpty() }
            }
            val pending = transcript.pendingText.trim()
            val screenH = LocalConfiguration.current.screenHeightDp
            val trSize = if (screenH < 640) 24.sp else 30.sp

            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .padding(top = 18.dp),
                contentAlignment = Alignment.BottomStart,
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .verticalScroll(transcriptScroll),
                ) {
                    if (words.isEmpty() && pending.isEmpty()) {
                        Text(
                            text = "Tap record and start speaking.",
                            fontSize = trSize,
                            lineHeight = trSize * 1.18f,
                            fontWeight = FontWeight.Light,
                            letterSpacing = (-0.9).sp,
                            color = pal.mute,
                        )
                    } else {
                        val oldestToShow = max(0, words.size - 10)
                        val text = buildAnnotatedString {
                            words.forEachIndexed { i, w ->
                                withStyle(
                                    SpanStyle(color = if (i < oldestToShow) pal.mute else pal.ink)
                                ) {
                                    append(w)
                                }
                                if (i < words.lastIndex || pending.isNotEmpty()) append(" ")
                            }
                            if (pending.isNotEmpty()) {
                                withStyle(SpanStyle(color = pal.mute.copy(alpha = 0.6f))) {
                                    append(pending)
                                }
                            }
                        }
                        Text(
                            text = text,
                            fontSize = trSize,
                            lineHeight = trSize * 1.18f,
                            fontWeight = FontWeight.Light,
                            letterSpacing = (-0.9).sp,
                        )
                    }
                }
            }

            // ---------------------------------------------------------- //
            // Waveform
            // ---------------------------------------------------------- //
            Canvas(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 20.dp, bottom = 14.dp)
                    .height(64.dp),
            ) {
                val n = MainViewModel.BAR_COUNT
                val gap = size.width / n
                val barW = 1.5.dp.toPx()
                for (i in 0 until n) {
                    val raw = amplitudes.getOrNull(i) ?: 0f
                    val lvl = (raw / 0.09f).coerceIn(0f, 1f)
                    val bh = max(1.5.dp.toPx(), lvl * size.height)
                    val alpha = if (recording) 0.25f + 0.65f * lvl else 0.18f
                    drawRoundRect(
                        color = pal.ink.copy(alpha = alpha),
                        topLeft = Offset(i * gap, (size.height - bh) / 2f),
                        size = Size(barW, bh),
                        cornerRadius = CornerRadius(1.dp.toPx()),
                    )
                }
            }

            // ---------------------------------------------------------- //
            // Time row
            // ---------------------------------------------------------- //
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = fmtDur(elapsed),
                    fontSize = 15.sp,
                    color = if (recording) pal.ink else pal.mute,
                )
                Text(
                    text = when (engineState) {
                        is EngineState.Loading -> "Loading model…"
                        is EngineState.Failed -> "Model failed to load"
                        else -> if (cfg.translateToEnglish) {
                            "Live transcription · English"
                        } else {
                            "Live transcription"
                        }
                    },
                    fontSize = 15.sp,
                    color = pal.mute,
                )
            }

            // No model yet: point to Settings.
            if (selectedModel == null) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 14.dp),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = if (bundled != null) {
                            "Preparing bundled models…"
                        } else {
                            "No speech model ready yet."
                        },
                        fontSize = 13.sp,
                        color = pal.mute,
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = "Open Settings",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        color = pal.ink,
                        modifier = Modifier
                            .clip(RoundedCornerShape(99.dp))
                            .border(1.dp, pal.ink, RoundedCornerShape(99.dp))
                            .clickable(onClick = onOpenSettings)
                            .padding(horizontal = 12.dp, vertical = 6.dp),
                    )
                }
            }

            // ---------------------------------------------------------- //
            // Record button
            // ---------------------------------------------------------- //
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 24.dp),
                contentAlignment = Alignment.Center,
            ) {
                val innerSize by animateDpAsState(
                    targetValue = if (recording) 22.dp else 52.dp,
                    animationSpec = tween(300),
                    label = "recordInnerSize",
                )
                val innerColor by animateColorAsState(
                    targetValue = if (recording) pal.ink else pal.rec,
                    animationSpec = tween(300),
                    label = "recordInnerColor",
                )
                Box(
                    modifier = Modifier
                        .size(76.dp)
                        .clip(CircleShape)
                        .border(1.5.dp, pal.ink, CircleShape)
                        .clickable {
                            if (!micGranted) {
                                permissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                            } else {
                                vm.toggleRecording(true)
                            }
                        },
                    contentAlignment = Alignment.Center,
                ) {
                    Box(
                        modifier = Modifier
                            .size(innerSize)
                            .clip(if (recording) RoundedCornerShape(6.dp) else CircleShape)
                            .background(innerColor),
                    )
                }
            }
        }

        // -------------------------------------------------------------- //
        // Microphone permission overlay
        // -------------------------------------------------------------- //
        if (!micGranted) {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(pal.bg.copy(alpha = 0.96f))
                    .statusBarsPadding()
                    .navigationBarsPadding(),
                contentAlignment = Alignment.Center,
            ) {
                Column(
                    horizontalAlignment = Alignment.CenterHorizontally,
                    modifier = Modifier.padding(32.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(72.dp)
                            .clip(CircleShape)
                            .background(pal.panel),
                        contentAlignment = Alignment.Center,
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Mic,
                            contentDescription = null,
                            tint = pal.ink,
                            modifier = Modifier.size(32.dp),
                        )
                    }
                    Spacer(Modifier.height(18.dp))
                    Text(
                        text = "Microphone access needed",
                        fontSize = 26.sp,
                        letterSpacing = (-1).sp,
                        color = pal.ink,
                        textAlign = TextAlign.Center,
                    )
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = "Ovio listens to your voice and writes the text on this phone. " +
                            "Record permission is needed for that.",
                        fontSize = 15.sp,
                        lineHeight = 21.sp,
                        color = pal.mute,
                        textAlign = TextAlign.Center,
                    )
                    Spacer(Modifier.height(22.dp))
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(99.dp))
                            .background(pal.ink)
                            .clickable {
                                permissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                            }
                            .padding(horizontal = 24.dp, vertical = 14.dp),
                    ) {
                        Text(
                            text = "Allow microphone",
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Medium,
                            color = pal.bg,
                        )
                    }
                    Spacer(Modifier.height(10.dp))
                    Text(
                        text = "Open app settings",
                        fontSize = 15.sp,
                        color = pal.mute,
                        modifier = Modifier
                            .clip(RoundedCornerShape(99.dp))
                            .clickable {
                                context.startActivity(
                                    Intent(
                                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                        Uri.fromParts("package", context.packageName, null),
                                    )
                                )
                            }
                            .padding(horizontal = 16.dp, vertical = 10.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun HiddenRecorder(onShow: () -> Unit) {
    val pal = LocalOvio.current
    val transition = rememberInfiniteTransition(label = "hiddenDot")
    val alpha by transition.animateFloat(
        initialValue = 0.45f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(900), RepeatMode.Reverse),
        label = "hiddenDotAlpha",
    )
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(pal.bg),
        contentAlignment = Alignment.BottomCenter,
    ) {
        Box(
            modifier = Modifier
                .navigationBarsPadding()
                .padding(bottom = 26.dp)
                .size(44.dp)
                .clip(CircleShape)
                .clickable(onClick = onShow),
            contentAlignment = Alignment.Center,
        ) {
            Box(
                modifier = Modifier
                    .size(14.dp)
                    .alpha(alpha)
                    .clip(CircleShape)
                    .background(Color(0xFFE53935)),
            )
        }
    }
}

@Composable
private fun StatusPill(recording: Boolean, paused: Boolean) {
    val pal = LocalOvio.current
    val transition = rememberInfiniteTransition(label = "statusDot")
    val dotAlpha by transition.animateFloat(
        initialValue = 1f,
        targetValue = 0.25f,
        animationSpec = infiniteRepeatable(tween(900), RepeatMode.Reverse),
        label = "dotAlpha",
    )
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier
                .size(7.dp)
                .clip(CircleShape)
                .background(if (recording) pal.rec else pal.mute)
                .alpha(if (recording) dotAlpha else 1f),
        )
        Spacer(Modifier.width(8.dp))
        Text(
            text = when {
                recording -> "Recording"
                paused -> "Paused"
                else -> "Ready"
            },
            fontSize = 15.sp,
            color = pal.mute,
        )
    }
}
