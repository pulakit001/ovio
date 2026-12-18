package com.ovio.transcribe.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.ovio.transcribe.R
import com.ovio.transcribe.ui.theme.LocalOvio
import com.ovio.transcribe.ui.theme.OvioPalette
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlin.math.sin

private const val INK_ON_PASTEL = 0xFF111214

@Composable
fun IntroScreen(
    startAtWelcome: Boolean,
    firstRun: Boolean,
    qwenEnabled: Boolean,
    onQwenToggle: (Boolean) -> Unit,
    onDone: () -> Unit,
) {
    val pal = LocalOvio.current
    var phase by remember { mutableStateOf(if (startAtWelcome) "welcome" else "splash") }

    AnimatedContent(
        targetState = phase,
        transitionSpec = { fadeIn(tween(450)) togetherWith fadeOut(tween(350)) },
        label = "introPhase",
        modifier = Modifier
            .fillMaxSize()
            .ovioBg(pal),
    ) { p ->
        when (p) {
            "splash" -> SplashScene(pal) {
                if (firstRun) phase = "welcome" else onDone()
            }
            "welcome" -> WelcomeScene(
                pal = pal,
                qwenEnabled = qwenEnabled,
                onQwenToggle = onQwenToggle,
                onStart = { phase = "slides" },
                onSkip = onDone,
            )
            else -> SlidesScene(pal = pal, onDone = onDone)
        }
    }
}

// ---------------------------------------------------------------------- //
// Splash
// ---------------------------------------------------------------------- //

@Composable
private fun SplashScene(pal: OvioPalette, onEnd: () -> Unit) {
    var run by remember { mutableStateOf(false) }
    val ring = remember { Animatable(0f) }
    val dot = remember { Animatable(0f) }
    val tag = remember { Animatable(0f) }
    val ripple = rememberInfiniteTransition(label = "ripple")
    val ripplePhase by ripple.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(2400, easing = LinearEasing)),
        label = "ripplePhase",
    )

    LaunchedEffect(Unit) {
        run = true
        launch {
            delay(200)
            ring.animateTo(1f, tween(1100, easing = FastOutSlowInEasing))
        }
        launch {
            delay(1000)
            dot.animateTo(1f, spring(dampingRatio = 0.45f, stiffness = 260f))
        }
        launch {
            delay(1900)
            tag.animateTo(1f, tween(600))
        }
        delay(2900)
        onEnd()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .statusBarsPadding()
            .navigationBarsPadding(),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Box(
            modifier = Modifier.size(132.dp),
            contentAlignment = Alignment.Center,
        ) {
            // Expanding ripple behind the logo
            Canvas(modifier = Modifier.fillMaxSize()) {
                val s = size.minDimension
                val center = Offset(s / 2f, s / 2f)
                drawCircle(
                    color = pal.ink.copy(alpha = (1f - ripplePhase) * 0.22f),
                    radius = s * (0.44f + ripplePhase * 0.2f),
                    center = center,
                    style = Stroke(width = s * 1.5f / 120f),
                )
            }
            // The Ovio logo
            Image(
                painter = painterResource(R.drawable.ovio_logo),
                contentDescription = "Ovio logo",
                modifier = Modifier
                    .size(112.dp)
                    .graphicsLayer {
                        val v = dot.value
                        alpha = v
                        scaleX = 0.82f + 0.18f * v
                        scaleY = 0.82f + 0.18f * v
                    }
                    .clip(RoundedCornerShape(26.dp)),
            )
        }
        Spacer(Modifier.height(22.dp))
        RisingWord(
            text = "ovio",
            style = TextStyle(
                fontSize = 60.sp,
                fontWeight = FontWeight.Medium,
                letterSpacing = (-3.6).sp,
                color = pal.ink,
                lineHeight = 68.sp,
            ),
            baseDelay = 1100L,
        )
        Spacer(Modifier.height(6.dp))
        Text(
            text = "Voice to notes",
            fontSize = 16.sp,
            color = pal.mute,
            modifier = Modifier.graphicsLayer {
                alpha = tag.value
                translationY = (1f - tag.value) * 14f
            },
        )
    }
}

@Composable
private fun RisingWord(
    text: String,
    style: TextStyle,
    baseDelay: Long,
    step: Long = 90L,
) {
    val anims = remember { List(text.length) { Animatable(0f) } }
    LaunchedEffect(Unit) {
        anims.forEachIndexed { i, a ->
            launch {
                delay(baseDelay + i * step)
                a.animateTo(1f, tween(650, easing = FastOutSlowInEasing))
            }
        }
    }
    Row(modifier = Modifier.clipToBounds()) {
        text.forEachIndexed { i, ch ->
            Text(
                text = ch.toString(),
                style = style,
                modifier = Modifier.graphicsLayer {
                    alpha = anims[i].value
                    translationY = (1f - anims[i].value) * 44f
                },
            )
        }
    }
}

// ---------------------------------------------------------------------- //
// Welcome
// ---------------------------------------------------------------------- //

@Composable
private fun WelcomeScene(
    pal: OvioPalette,
    qwenEnabled: Boolean,
    onQwenToggle: (Boolean) -> Unit,
    onStart: () -> Unit,
    onSkip: () -> Unit,
) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 24.dp)
            .padding(top = 20.dp, bottom = 24.dp),
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            modifier = Modifier.riseIn(index = -3),
        ) {
            OvioMark(modifier = Modifier.size(28.dp), color = pal.ink)
            Spacer(Modifier.width(8.dp))
            Text(
                text = "ovio",
                fontSize = 24.sp,
                fontWeight = FontWeight.Medium,
                letterSpacing = (-1.2).sp,
                color = pal.ink,
            )
        }

        BoxWithConstraints(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            contentAlignment = Alignment.Center,
        ) {
            val cardW = maxWidth * 0.62f
            val cardH = cardW * 1.15f
            Box(
                modifier = Modifier.fillMaxWidth(),
                contentAlignment = Alignment.Center,
            ) {
                FanCard(
                    name = "Lectures", count = "12 recordings", colorHex = "#d9b8f5",
                    rot = -9f, dx = -0.16f, dy = -0.08f, k = 0, w = cardW, h = cardH,
                )
                FanCard(
                    name = "Meetings", count = "8 recordings", colorHex = "#dff26b",
                    rot = 7f, dx = 0.14f, dy = 0f, k = 1, w = cardW, h = cardH,
                )
                FanCard(
                    name = "Ideas", count = "5 recordings", colorHex = "#3d4fd0",
                    rot = -1f, dx = 0f, dy = 0.08f, k = 2, w = cardW, h = cardH,
                )
            }
        }

        Text(
            text = "Your voice,\nturned into notes.",
            fontSize = 44.sp,
            lineHeight = 45.sp,
            letterSpacing = (-2.2).sp,
            color = pal.ink,
            modifier = Modifier.riseIn(index = 11),
        )
        Text(
            text = "Record, transcribe and summarize. Everything lives in folders you can search.",
            fontSize = 17.sp,
            lineHeight = 23.sp,
            color = pal.mute,
            modifier = Modifier
                .padding(top = 14.dp, bottom = 14.dp)
                .riseIn(index = 12),
        )

        // What is on the phone, in simple words.
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(bottom = 14.dp)
                .clip(RoundedCornerShape(20.dp))
                .background(pal.panel)
                .padding(horizontal = 14.dp, vertical = 12.dp)
                .riseIn(index = 12),
        ) {
            Text(
                text = "MODELS ON THIS PHONE",
                fontSize = 11.sp,
                letterSpacing = 0.8.sp,
                color = pal.mute,
            )
            Text(
                text = "Parakeet TDT 0.6B v3  ·  default",
                fontSize = 14.sp,
                fontWeight = FontWeight.Medium,
                color = pal.ink,
                modifier = Modifier.padding(top = 6.dp),
            )
            Text(
                text = "English + 24 European languages",
                fontSize = 12.sp,
                color = pal.mute,
            )
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 10.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .clickable { onQwenToggle(!qwenEnabled) },
                verticalAlignment = Alignment.Top,
            ) {
                Box(
                    modifier = Modifier
                        .padding(top = 2.dp)
                        .size(18.dp)
                        .clip(RoundedCornerShape(5.dp))
                        .background(if (qwenEnabled) pal.ink else Color.Transparent)
                        .border(1.5.dp, pal.ink, RoundedCornerShape(5.dp)),
                    contentAlignment = Alignment.Center,
                ) {
                    if (qwenEnabled) {
                        Text(
                            text = "✓",
                            fontSize = 12.sp,
                            color = pal.bg,
                            lineHeight = 12.sp,
                        )
                    }
                }
                Spacer(Modifier.width(9.dp))
                Column {
                    Text(
                        text = "Also set up Qwen3-ASR 0.6B  ·  ≈898 MB",
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Medium,
                        color = pal.ink,
                    )
                    Text(
                        text = "Hindi, Hinglish, Kannada + 30 languages",
                        fontSize = 12.sp,
                        color = pal.mute,
                    )
                }
            }
            Text(
                text = "Stored offline at files › models on this phone",
                fontSize = 11.5.sp,
                color = pal.mute,
                modifier = Modifier.padding(top = 8.dp),
            )
        }
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(58.dp)
                .riseIn(index = 13)
                .clip(RoundedCornerShape(99.dp))
                .background(pal.ink)
                .clickable(onClick = onStart),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = "Get started",
                fontSize = 17.sp,
                fontWeight = FontWeight.Medium,
                color = pal.bg,
            )
        }
        Text(
            text = "Skip intro",
            fontSize = 15.sp,
            color = pal.mute,
            textAlign = TextAlign.Center,
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 4.dp)
                .clip(RoundedCornerShape(99.dp))
                .clickable(onClick = onSkip)
                .padding(vertical = 14.dp),
        )
    }
}

@Composable
private fun BoxScope.FanCard(
    name: String,
    count: String,
    colorHex: String,
    rot: Float,
    dx: Float,
    dy: Float,
    k: Int,
    w: androidx.compose.ui.unit.Dp,
    h: androidx.compose.ui.unit.Dp,
) {
    val a = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        delay(200 + k * 130L)
        a.animateTo(1f, tween(900, easing = FastOutSlowInEasing))
    }
    val color = folderColor(colorHex)
    val ink = inkOn(colorHex)
    Column(
        modifier = Modifier
            .align(Alignment.Center)
            .size(width = w, height = h)
            .graphicsLayer {
                val v = a.value
                alpha = v
                translationX = w.toPx() * dx
                translationY = w.toPx() * dy + (1f - v) * 80f
                rotationZ = rot * v
                scaleX = 0.72f + 0.28f * v
                scaleY = 0.72f + 0.28f * v
            }
            .clip(RoundedCornerShape(32.dp))
            .background(color)
            .padding(20.dp),
    ) {
        Text(
            text = name,
            fontSize = 28.sp,
            letterSpacing = (-1.1).sp,
            color = ink,
        )
        Box(
            modifier = Modifier
                .padding(top = 10.dp)
                .clip(RoundedCornerShape(99.dp))
                .border(1.dp, ink, RoundedCornerShape(99.dp))
                .padding(horizontal = 10.dp, vertical = 3.dp),
        ) {
            Text(text = count, fontSize = 12.sp, color = ink)
        }
        Spacer(Modifier.weight(1f))
        MiniBars(
            seed = name,
            color = ink,
            modifier = Modifier
                .fillMaxWidth()
                .height(30.dp),
        )
    }
}

// ---------------------------------------------------------------------- //
// Slides
// ---------------------------------------------------------------------- //

@Composable
private fun SlidesScene(pal: OvioPalette, onDone: () -> Unit) {
    var page by remember { mutableStateOf(0) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .statusBarsPadding()
            .navigationBarsPadding()
            .padding(horizontal = 24.dp)
            .padding(top = 20.dp, bottom = 24.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            if (page > 0) {
                CircleButton(
                    icon = Icons.AutoMirrored.Filled.ArrowBack,
                    bg = pal.panel,
                    fg = pal.ink,
                    contentDescription = "Back",
                    onClick = { page-- },
                )
            } else {
                Spacer(Modifier.size(44.dp))
            }
            Text(
                text = "Skip",
                fontSize = 15.sp,
                color = pal.mute,
                modifier = Modifier
                    .clip(RoundedCornerShape(99.dp))
                    .clickable(onClick = onDone)
                    .padding(horizontal = 10.dp, vertical = 8.dp),
            )
        }

        AnimatedContent(
            targetState = page,
            transitionSpec = {
                val forward = targetState > initialState
                (slideInHorizontally(tween(450, easing = FastOutSlowInEasing)) {
                    if (forward) it / 3 else -it / 3
                } + fadeIn(tween(400))) togetherWith
                    (slideOutHorizontally(tween(400, easing = FastOutSlowInEasing)) {
                        if (forward) -it / 3 else it / 3
                    } + fadeOut(tween(250)))
            },
            label = "slidePage",
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
        ) { p ->
            when (p) {
                0 -> SlideSpeak()
                1 -> SlideNotes()
                else -> SlideFlow(onDone = onDone)
            }
        }

        if (page < 2) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 16.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    repeat(3) { i ->
                        Box(
                            Modifier
                                .height(8.dp)
                                .width(if (i == page) 28.dp else 8.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (i == page) pal.ink else pal.mute.copy(alpha = 0.35f)),
                        )
                    }
                }
                Row(
                    modifier = Modifier
                        .height(54.dp)
                        .clip(RoundedCornerShape(99.dp))
                        .background(pal.ink)
                        .clickable { page++ }
                        .padding(horizontal = 26.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = "Next",
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Medium,
                        color = pal.bg,
                    )
                    Spacer(Modifier.width(8.dp))
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                        contentDescription = null,
                        tint = pal.bg,
                        modifier = Modifier.size(18.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun SlideSpeak() {
    val pal = LocalOvio.current
    val ink = Color(INK_ON_PASTEL)
    Column(modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .height(300.dp)
                .clip(RoundedCornerShape(36.dp))
                .background(Color(0xFFD9B8F5))
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(8.dp).clip(CircleShape).background(Color(0xFFFF3B30)))
                Spacer(Modifier.width(8.dp))
                Text(
                    text = "Live transcription",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.Medium,
                    color = ink,
                )
            }
            LiveBars(
                color = ink,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(70.dp),
            )
            AnimatedWords(
                words = "Let's ship the recorder first, then book the review."
                    .split(" ")
                    .filter { it.isNotEmpty() },
                fontSize = 24.sp,
                color = ink,
                modifier = Modifier.fillMaxWidth(),
            )
            LanguageChips(ink)
        }
        Spacer(Modifier.height(26.dp))
        Text(
            text = "Speak, and watch it type.",
            fontSize = 36.sp,
            lineHeight = 38.sp,
            letterSpacing = (-1.8).sp,
            color = pal.ink,
        )
        Text(
            text = "Live transcription as you talk, in English, Hindi, Kannada and many more languages.",
            fontSize = 16.sp,
            lineHeight = 22.sp,
            color = pal.mute,
            modifier = Modifier.padding(top = 12.dp),
        )
    }
}

@Composable
private fun SlideNotes() {
    val pal = LocalOvio.current
    val ink = Color(INK_ON_PASTEL)
    Column(modifier = Modifier.fillMaxSize()) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .height(300.dp)
                .clip(RoundedCornerShape(36.dp))
                .background(Color(0xFFDFF26B))
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            NoteMockCard(
                bg = Color.White,
                ink = ink,
                lineColor = Color(0xFFDCDFE4),
                modifier = Modifier.fillMaxWidth(),
            )
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(99.dp))
                    .border(1.dp, ink, RoundedCornerShape(99.dp))
                    .padding(horizontal = 12.dp, vertical = 5.dp),
            ) {
                Text(text = "Private. Saved on this phone.", fontSize = 13.sp, color = ink)
            }
        }
        Spacer(Modifier.height(26.dp))
        Text(
            text = "Notes that stay with you.",
            fontSize = 36.sp,
            lineHeight = 38.sp,
            letterSpacing = (-1.8).sp,
            color = pal.ink,
        )
        Text(
            text = "One long note is written for every recording. On-device notes are quick and private; OpenRouter free writes even richer notes with your key.",
            fontSize = 16.sp,
            lineHeight = 22.sp,
            color = pal.mute,
            modifier = Modifier.padding(top = 12.dp),
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SlideFlow(onDone: () -> Unit) {
    val pal = LocalOvio.current
    var scene by remember { mutableStateOf(0) }
    LaunchedEffect(Unit) {
        while (true) {
            delay(2600)
            scene = (scene + 1) % 4
        }
    }
    val stepLabels = listOf("Record", "Transcribe", "Notes", "Save")

    Column(modifier = Modifier.fillMaxSize()) {
        Text(
            text = "How Ovio works",
            fontSize = 40.sp,
            lineHeight = 42.sp,
            letterSpacing = (-2).sp,
            color = pal.ink,
            modifier = Modifier.padding(top = 16.dp),
        )
        Text(
            text = "One tap in. Organized notes out.",
            fontSize = 16.sp,
            color = pal.mute,
            modifier = Modifier.padding(top = 8.dp),
        )
        Spacer(Modifier.height(18.dp))

        Box(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f)
                .clip(RoundedCornerShape(36.dp))
                .background(pal.card),
            contentAlignment = Alignment.Center,
        ) {
            AnimatedContent(
                targetState = scene,
                transitionSpec = { fadeIn(tween(400)) togetherWith fadeOut(tween(300)) },
                label = "flowScene",
            ) { s ->
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(24.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    when (s) {
                        0 -> FlowRecord(pal)
                        1 -> FlowTranscribe(pal)
                        2 -> FlowNotes(pal)
                        else -> FlowSave(pal)
                    }
                }
            }
        }

        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 18.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
        ) {
            val fill by androidx.compose.animation.core.animateFloatAsState(
                targetValue = if (scene < 4) 1f else 1f,
                animationSpec = tween(400),
                label = "stepFill",
            )
            stepLabels.forEachIndexed { i, label ->
                val active = i <= scene
                Column(modifier = Modifier.weight(1f)) {
                    Box(
                        Modifier
                            .fillMaxWidth()
                            .height(3.dp)
                            .clip(RoundedCornerShape(3.dp))
                            .background(pal.panel),
                    ) {
                        Box(
                            Modifier
                                .fillMaxWidth(if (active) fill else 0f)
                                .height(3.dp)
                                .clip(RoundedCornerShape(3.dp))
                                .background(pal.ink),
                        )
                    }
                    Text(
                        text = label,
                        fontSize = 12.sp,
                        color = if (i == scene) pal.ink else pal.mute,
                        modifier = Modifier.padding(top = 8.dp),
                    )
                }
            }
        }

        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 18.dp)
                .height(58.dp)
                .clip(RoundedCornerShape(99.dp))
                .background(pal.ink)
                .clickable(onClick = onDone),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = "Start using Ovio",
                fontSize = 17.sp,
                fontWeight = FontWeight.Medium,
                color = pal.bg,
            )
        }
    }
}

@Composable
private fun FlowRecord(pal: OvioPalette) {
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(18.dp),
    ) {
        val t = rememberInfiniteTransition(label = "flowRipple")
        val ripple by t.animateFloat(
            initialValue = 0f,
            targetValue = 1f,
            animationSpec = infiniteRepeatable(tween(1600, easing = LinearEasing)),
            label = "ripple",
        )
        Box(
            modifier = Modifier.size(96.dp),
            contentAlignment = Alignment.Center,
        ) {
            Box(
                Modifier
                    .size(96.dp)
                    .graphicsLayer {
                        scaleX = 0.85f + ripple * 0.55f
                        scaleY = 0.85f + ripple * 0.55f
                        alpha = (1f - ripple) * 0.6f
                    }
                    .clip(CircleShape)
                    .border(1.5.dp, pal.rec, CircleShape),
            )
            Box(
                Modifier
                    .size(96.dp)
                    .clip(CircleShape)
                    .border(1.5.dp, pal.ink, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    Modifier
                        .size(62.dp)
                        .clip(CircleShape)
                        .background(pal.rec),
                )
            }
        }
        LiveBars(
            color = pal.ink,
            modifier = Modifier
                .width(220.dp)
                .height(56.dp),
        )
        Text(
            text = "0:12",
            fontSize = 34.sp,
            fontWeight = FontWeight.Light,
            letterSpacing = (-1.4).sp,
            color = pal.ink,
        )
    }
}

@Composable
private fun FlowTranscribe(pal: OvioPalette) {
    Column(
        horizontalAlignment = Alignment.Start,
        verticalArrangement = Arrangement.spacedBy(14.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(8.dp).clip(CircleShape).background(pal.rec))
            Spacer(Modifier.width(8.dp))
            Text(
                text = "Live transcription",
                fontSize = 14.sp,
                fontWeight = FontWeight.Medium,
                color = pal.ink,
            )
        }
        AnimatedWords(
            words = "Let's ship the recorder first, then book the review for Friday."
                .split(" ")
                .filter { it.isNotEmpty() },
            fontSize = 26.sp,
            color = pal.ink,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

@Composable
private fun FlowNotes(pal: OvioPalette) {
    NoteMockCard(
        bg = pal.bg,
        ink = pal.ink,
        lineColor = pal.panel,
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 12.dp),
    )
}

@Composable
private fun FlowSave(pal: OvioPalette) {
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Box(
            modifier = Modifier
                .width(220.dp)
                .height(140.dp),
        ) {
            Box(
                Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 42.dp)
                    .fillMaxWidth()
                    .height(80.dp)
                    .graphicsLayer { rotationZ = -4f }
                    .clip(RoundedCornerShape(22.dp))
                    .background(Color(0xFFD9B8F5)),
            )
            Box(
                Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = 21.dp)
                    .fillMaxWidth()
                    .height(80.dp)
                    .graphicsLayer { rotationZ = 2f }
                    .clip(RoundedCornerShape(22.dp))
                    .background(Color(0xFFDFF26B)),
            )
            Box(
                Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .height(84.dp)
                    .clip(RoundedCornerShape(22.dp))
                    .background(Color(0xFF3D4FD0)),
            )
            Box(
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .fillMaxWidth(0.9f)
                    .height(54.dp)
                    .clip(RoundedCornerShape(18.dp))
                    .background(pal.bg)
                    .padding(horizontal = 16.dp),
                contentAlignment = Alignment.CenterStart,
            ) {
                Text(
                    text = "Design sync",
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Medium,
                    color = pal.ink,
                )
            }
        }
        Box(
            modifier = Modifier
                .clip(RoundedCornerShape(99.dp))
                .border(1.dp, pal.ink, RoundedCornerShape(99.dp))
                .padding(horizontal = 12.dp, vertical = 5.dp),
        ) {
            Text(text = "Saved to Meetings", fontSize = 13.sp, color = pal.ink)
        }
    }
}

// ---------------------------------------------------------------------- //
// Shared illustration pieces
// ---------------------------------------------------------------------- //

@Composable
private fun LiveBars(color: Color, modifier: Modifier = Modifier, bars: Int = 28) {
    val t = rememberInfiniteTransition(label = "liveBars")
    val phase by t.animateFloat(
        initialValue = 0f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(1000, easing = LinearEasing)),
        label = "phase",
    )
    Canvas(modifier = modifier) {
        if (size.width <= 0f || size.height <= 0f) return@Canvas
        val gap = size.width / bars
        val barW = 4.dp.toPx().coerceAtMost(gap * 0.8f)
        for (i in 0 until bars) {
            val v = (sin(i * 1.7 + phase * 6.2831853).toFloat() + 1f) / 2f
            val bh = (0.15f + v * 0.85f) * size.height
            drawRoundRect(
                color = color.copy(alpha = 0.85f),
                topLeft = Offset(i * gap, (size.height - bh) / 2f),
                size = Size(barW, bh),
                cornerRadius = CornerRadius(3.dp.toPx()),
            )
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AnimatedWords(
    words: List<String>,
    fontSize: androidx.compose.ui.unit.TextUnit,
    color: Color,
    modifier: Modifier = Modifier,
) {
    FlowRow(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp),
    ) {
        words.forEachIndexed { i, w ->
            Text(
                text = w,
                fontSize = fontSize,
                lineHeight = fontSize * 1.2f,
                fontWeight = FontWeight.Light,
                letterSpacing = (-0.8).sp,
                color = color,
                modifier = Modifier.riseIn(key = w + i, index = i, enabled = true, distance = 18f),
            )
        }
    }
}

@Composable
private fun LanguageChips(ink: Color) {
    val t = rememberInfiniteTransition(label = "langs")
    val phase by t.animateFloat(
        initialValue = 0f,
        targetValue = 4f,
        animationSpec = infiniteRepeatable(tween(4000, easing = LinearEasing)),
        label = "langPhase",
    )
    val active = (phase.toInt().coerceIn(0, 3))
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf("EN", "ES", "FR", "DE").forEachIndexed { i, label ->
            val on = i == active
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(99.dp))
                    .background(if (on) ink else Color.Transparent)
                    .border(1.dp, ink, RoundedCornerShape(99.dp))
                    .padding(horizontal = 12.dp, vertical = 4.dp),
            ) {
                Text(
                    text = label,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Medium,
                    color = if (on) Color.White else ink,
                )
            }
        }
    }
}

@Composable
private fun NoteMockCard(
    bg: Color,
    ink: Color,
    lineColor: Color,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(24.dp))
            .background(bg)
            .padding(18.dp),
        verticalArrangement = Arrangement.spacedBy(9.dp),
    ) {
        Row(verticalAlignment = Alignment.Bottom) {
            Text(
                text = "Design sync",
                fontSize = 19.sp,
                fontWeight = FontWeight.Medium,
                letterSpacing = (-0.6).sp,
                color = ink,
                modifier = Modifier.weight(1f),
            )
            Text(text = "Summary", fontSize = 12.sp, color = Color(0xFF8D9097))
        }
        MockLine(lineColor, 0.94f)
        MockLine(lineColor, 0.72f)
        Text(text = "Key points", fontSize = 12.sp, color = Color(0xFF8D9097))
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(6.dp).clip(CircleShape).background(ink.copy(alpha = 0.5f)))
            Spacer(Modifier.width(8.dp))
            MockLine(lineColor, 0.8f, Modifier.weight(1f))
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(6.dp).clip(CircleShape).background(ink.copy(alpha = 0.5f)))
            Spacer(Modifier.width(8.dp))
            MockLine(lineColor, 0.62f, Modifier.weight(1f))
        }
    }
}

@Composable
private fun MockLine(color: Color, fraction: Float, modifier: Modifier = Modifier) {
    Box(
        modifier = modifier
            .fillMaxWidth(fraction)
            .height(9.dp)
            .clip(RoundedCornerShape(5.dp))
            .background(color),
    )
}
