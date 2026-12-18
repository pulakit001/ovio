package com.ovio.transcribe.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.max

fun folderColor(hex: String): Color = runCatching {
    Color(android.graphics.Color.parseColor(hex))
}.getOrDefault(Color(0xFFD9B8F5))

fun inkOn(hex: String): Color =
    if (hex == "#3d4fd0" || hex == "#ee5a2c") Color.White else Color(0xFF111214)

fun fmtDur(sec: Long): String {
    val s = max(0L, sec)
    val h = s / 3600
    val m = (s % 3600) / 60
    val x = s % 60
    return if (h > 0) String.format(Locale.US, "%d:%02d:%02d", h, m, x)
    else String.format(Locale.US, "%d:%02d", m, x)
}

fun agoText(time: Long): String {
    val days = max(0L, (System.currentTimeMillis() - time) / 86_400_000L)
    return when {
        days < 1 -> "Today"
        days == 1L -> "Yesterday"
        else -> "$days days ago"
    }
}

fun noteFontFamily(name: String): FontFamily = when (name) {
    "Georgia", "Iowan" -> FontFamily.Serif
    "Mono" -> FontFamily.Monospace
    else -> FontFamily.SansSerif
}

/** Solid or gradient background from the active theme. */
fun Modifier.ovioBg(pal: com.ovio.transcribe.ui.theme.OvioPalette): Modifier =
    if (pal.bg2 != null) {
        this.background(
            androidx.compose.ui.graphics.Brush.verticalGradient(listOf(pal.bg, pal.bg2))
        )
    } else {
        this.background(pal.bg)
    }

/** Fades and lifts content into place with a small stagger. */
@Composable
fun Modifier.riseIn(
    key: Any? = Unit,
    index: Int = 0,
    enabled: Boolean = true,
    distance: Float = 36f,
): Modifier {
    val a = remember(key) { Animatable(if (enabled) 0f else 1f) }
    LaunchedEffect(key) {
        if (enabled) {
            delay(index * 70L + 30L)
            a.animateTo(1f, tween(durationMillis = 620, easing = FastOutSlowInEasing))
        } else {
            a.snapTo(1f)
        }
    }
    return this.graphicsLayer {
        alpha = a.value.coerceIn(0f, 1f)
        translationY = (1f - a.value) * distance
    }
}

@Composable
fun CircleButton(
    icon: ImageVector,
    bg: Color,
    fg: Color,
    contentDescription: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    size: Dp = 44.dp,
) {
    Box(
        modifier = modifier
            .size(size)
            .clip(CircleShape)
            .background(bg)
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(
            imageVector = icon,
            contentDescription = contentDescription,
            tint = fg,
            modifier = Modifier.size(size * 0.45f),
        )
    }
}

/** Small deterministic bar strip used on recording rows. */
@Composable
fun MiniBars(
    seed: String,
    color: Color,
    modifier: Modifier = Modifier,
    count: Int = 30,
) {
    Canvas(modifier = modifier) {
        val w = size.width
        val h = size.height
        if (w <= 0f || h <= 0f) return@Canvas
        val gap = w / count
        val rnd = java.util.Random(seed.sumOf { it.code * 7 }.toLong() + 9301L)
        val barW = 2.dp.toPx().coerceAtMost(gap * 0.7f)
        for (i in 0 until count) {
            val lvl = 0.18f + rnd.nextFloat() * 0.82f
            val bh = h * lvl
            drawRoundRect(
                color = color.copy(alpha = 0.4f),
                topLeft = Offset(i * gap, (h - bh) / 2f),
                size = Size(barW, bh),
                cornerRadius = CornerRadius(1.dp.toPx()),
            )
        }
    }
}

/** Ovio ring-and-dot logo mark. */
@Composable
fun OvioMark(modifier: Modifier = Modifier, color: Color = Color.Unspecified, dot: Color = Color(0xFFFF3B30)) {
    val ink = if (color == Color.Unspecified) Color(0xFF111214) else color
    Canvas(modifier = modifier) {
        val s = size.minDimension
        val stroke = s * 9f / 120f
        drawArc(
            color = ink,
            startAngle = 0f,
            sweepAngle = 360f,
            useCenter = false,
            topLeft = Offset(stroke / 2f, stroke / 2f),
            size = Size(s - stroke, s - stroke),
            style = Stroke(width = stroke, cap = StrokeCap.Round),
        )
        drawCircle(color = dot, radius = s * 18f / 120f, center = Offset(s / 2f, s / 2f))
    }
}

fun timeStampLabel(time: Long): String =
    SimpleDateFormat("MMM d, HH:mm", Locale.US).format(Date(time))
